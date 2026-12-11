/**
 * NavigationService.ts
 *
 * Handles active turn-by-turn navigation state for the rider.
 * Responsibilities:
 *   1. Receives live GPS payloads from LocationService's watchPosition hook.
 *   2. Uses @turf/point-to-line-distance to detect if the rider has drifted
 *      more than OFF_ROUTE_THRESHOLD_METERS off the active polyline path.
 *   3. Applies a debounce gate (REROUTE_DEBOUNCE_MS) so the OSRM reroute API
 *      is called EXACTLY ONCE per off-route event — not on every noisy GPS tick.
 *   4. Calls the self-hosted OSRM reroute backend and normalises the response
 *      into a clean RouteState object consumed by the UI layer.
 */

import pointToLineDistance from '@turf/point-to-line-distance';
import { point, lineString } from '@turf/helpers';
import type { Feature, LineString, Position } from 'geojson';
import { Logger } from './LoggerService';

// ─── Constants ─────────────────────────────────────────────────────────────────

/**
 * Maximum allowed perpendicular distance (in metres) between the rider's
 * current GPS position and the nearest segment of the active route polyline.
 * Beyond this threshold we consider the rider "off-route".
 *
 * 35 m is chosen because:
 *   - OSRM snaps routes to OSM road centre-lines, which sit ~5-12 m from the kerb.
 *   - Typical consumer GPS hardware has ±10–15 m accuracy (1-sigma CEP).
 *   - A 35 m buffer absorbs normal GPS jitter and wide road offsets without
 *     triggering false positives on dual-carriageways or slip roads.
 */
const OFF_ROUTE_THRESHOLD_METERS = 35;

/**
 * Minimum quiet time (ms) after the LAST off-route detection before we fire
 * the reroute API request.  This debounce prevents calling the server on every
 * consecutive GPS tick while the rider is still navigating off-road.
 *
 * 4 000 ms == 2 consecutive 2-second GPS ticks must all show off-route
 * before the network call is made.
 */
const REROUTE_DEBOUNCE_MS = 4_000;

/** Base URL of the self-hosted OSRM reroute backend (Node/Express wrapper). */
const REROUTE_API_BASE = 'https://rg-ride-together-c8frbee3g4dbd0eu.eastus-01.azurewebsites.net';

// ─── Types ────────────────────────────────────────────────────────────────────

/** Payload delivered by the GPS background listener every ~2 seconds. */
export interface LocationPayload {
  latitude: number;
  longitude: number;
  /** Vehicle heading in degrees (0–360, true north = 0). */
  heading: number;
}

/** Normalised route state stored in the UI component's state. */
export interface RouteState {
  /** GeoJSON LineString representing the full polyline path. */
  geometry: Feature<LineString>;
  /** Remaining distance to destination in metres. */
  distanceMeters: number;
  /** Estimated travel time in seconds. */
  durationSeconds: number;
  /** Ordered array of [lng, lat] tuples for fast Turf distance checks. */
  coordinates: Position[];
}

/** Shape of the JSON body sent to the backend reroute endpoint. */
interface RerouteRequestBody {
  userCurrentLocation: { lat: number; lng: number; heading: number };
  destinationLocation: { lat: number; lng: number };
  lastKnownRouteId: string | null;
}

/** Shape of the successful JSON response from the backend. */
interface RerouteResponse {
  status: 'ok';
  routeId: string;
  distanceMeters: number;
  durationSeconds: number;
  geometry: Feature<LineString>;
  coordinates: Position[];
}

// ─── Internal state ───────────────────────────────────────────────────────────

/** Handle returned by setTimeout for the pending reroute debounce timer. */
let rerouteDebounceTimer: ReturnType<typeof setTimeout> | null = null;

/** Timestamp (ms) when the last successful reroute response was received.
 *  Used to suppress duplicate in-flight requests. */
let lastRerouteAt = 0;

/** Flag: true while an OSRM reroute request is currently in flight. */
let isReroutePending = false;

// ─── Core Logic ───────────────────────────────────────────────────────────────

/**
 * isOffRoute
 *
 * Uses Turf.js `pointToLineDistance` to compute the shortest perpendicular
 * distance (in metres) from `payload` to every segment of the `routeCoords`
 * polyline, then compares that distance to OFF_ROUTE_THRESHOLD_METERS.
 *
 * Turf internally converts coordinates to a sphere, so the result accounts
 * for the Earth's curvature — important for distances > a few hundred metres.
 *
 * @param payload    Current GPS location from the background listener.
 * @param routeCoords  Ordered [lng, lat] array of the active route polyline.
 * @returns true if the rider has drifted past the threshold.
 */
export function isOffRoute(payload: LocationPayload, routeCoords: Position[]): boolean {
  if (routeCoords.length < 2) {
    // Cannot form a line with fewer than 2 points — treat as on-route.
    return false;
  }

  // Turf expects GeoJSON coordinate order [longitude, latitude].
  const userPoint = point([payload.longitude, payload.latitude]);
  const routeLine = lineString(routeCoords);

  // `units: 'metres'` ensures the result is in SI without a conversion factor.
  const distanceMeters = pointToLineDistance(userPoint, routeLine, { units: 'meters' });

  Logger.info(
    `[Nav] Distance to route: ${distanceMeters.toFixed(1)} m` +
    ` (threshold: ${OFF_ROUTE_THRESHOLD_METERS} m)`
  );

  return distanceMeters > OFF_ROUTE_THRESHOLD_METERS;
}

/**
 * scheduleReroute
 *
 * Debouncing gate — ensures only ONE reroute network call is triggered per
 * off-route event, regardless of how many consecutive GPS ticks arrive.
 *
 * Pattern:
 *   - Every call clears the previous pending timer.
 *   - A new timer fires REROUTE_DEBOUNCE_MS later.
 *   - If the rider re-joins the route before the timer fires, the call is
 *     cancelled (timer is cleared by the next `isOffRoute == false` path in
 *     the component).
 *
 * @param payload   Current GPS payload used as the reroute origin.
 * @param destination  Destination lat/lng.
 * @param lastRouteId  ID of the route currently on-screen (for server analytics).
 * @param onRerouteSuccess  Callback invoked with the new RouteState.
 * @param onRerouteError    Callback invoked if the API call fails.
 */
export function scheduleReroute(
  payload: LocationPayload,
  destination: { lat: number; lng: number },
  lastRouteId: string | null,
  onRerouteSuccess: (newRoute: RouteState) => void,
  onRerouteError: (err: Error) => void
): void {
  // Clear any previously scheduled (but not yet fired) reroute timer.
  if (rerouteDebounceTimer !== null) {
    clearTimeout(rerouteDebounceTimer);
  }

  // Guard: skip if another request is already in-flight to avoid race conditions.
  if (isReroutePending) {
    Logger.info('[Nav] Reroute already in-flight — skipping duplicate schedule');
    return;
  }

  rerouteDebounceTimer = setTimeout(async () => {
    rerouteDebounceTimer = null;

    // Secondary guard after the debounce period elapses.
    if (isReroutePending) return;

    isReroutePending = true;
    Logger.info('[Nav] Debounce elapsed — firing reroute request');

    try {
      const newRoute = await fetchReroute(payload, destination, lastRouteId);
      lastRerouteAt = Date.now();
      onRerouteSuccess(newRoute);
    } catch (err) {
      onRerouteError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      isReroutePending = false;
    }
  }, REROUTE_DEBOUNCE_MS);
}

/**
 * cancelPendingReroute
 *
 * Call when the rider manually closes navigation or re-joins the route
 * to prevent a stale debounce timer from firing.
 */
export function cancelPendingReroute(): void {
  if (rerouteDebounceTimer !== null) {
    clearTimeout(rerouteDebounceTimer);
    rerouteDebounceTimer = null;
  }
  isReroutePending = false;
  Logger.info('[Nav] Pending reroute cancelled');
}

// ─── OSRM API call ────────────────────────────────────────────────────────────

/**
 * fetchReroute
 *
 * POSTs to our self-hosted Node/Express reroute endpoint.
 * The backend handles:
 *   - Snapping GPS coords to the nearest OSM road via OSRM /nearest
 *   - Building the bearing-aware OSRM /route query
 *   - Returning the decoded GeoJSON geometry
 *
 * Throws a descriptive Error on:
 *   - Network failures
 *   - HTTP error status codes
 *   - Empty or malformed OSRM responses (no routes returned)
 *
 * @returns A normalised RouteState ready to be stored in component state.
 */
async function fetchReroute(
  payload: LocationPayload,
  destination: { lat: number; lng: number },
  lastRouteId: string | null
): Promise<RouteState> {
  const body: RerouteRequestBody = {
    userCurrentLocation: {
      lat: payload.latitude,
      lng: payload.longitude,
      heading: payload.heading,
    },
    destinationLocation: destination,
    lastKnownRouteId: lastRouteId,
  };

  let response: Response;
  try {
    response = await fetch(`${REROUTE_API_BASE}/api/v1/navigation/reroute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      // Aggressive timeout: if OSRM takes > 8 s something is wrong.
      signal: AbortSignal.timeout(8_000),
    });
  } catch (networkErr) {
    throw new Error(`[Nav] Network error during reroute: ${(networkErr as Error).message}`);
  }

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`[Nav] Reroute API returned HTTP ${response.status}: ${text}`);
  }

  let data: RerouteResponse;
  try {
    data = await response.json();
  } catch {
    throw new Error('[Nav] Reroute API returned invalid JSON');
  }

  // Guard: backend must return a non-empty coordinate array.
  if (!data.coordinates || data.coordinates.length < 2) {
    throw new Error('[Nav] Reroute response contains an empty geometry — cannot display route');
  }

  return {
    geometry: data.geometry,
    distanceMeters: data.distanceMeters,
    durationSeconds: data.durationSeconds,
    coordinates: data.coordinates,
  };
}
