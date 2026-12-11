/**
 * ActiveNavigationScreen.tsx
 *
 * Full-screen navigation component for the active-ride phase.
 *
 * Data flow:
 *   expo-location watchPosition (LocationService)
 *     → GPS payload every ~2 s
 *       → Turf.js off-route check (NavigationService.isOffRoute)
 *         → Debounced OSRM reroute (NavigationService.scheduleReroute)
 *           → State update → MapLibre polyline re-render
 *
 * UI updates are batched inside a React.useTransition so the map never
 * stutters while a new polyline is applied from a reroute response.
 */

import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  useTransition,
} from 'react';
import {
  View,
  Text,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import MapLibreGL from '@maplibre/maplibre-react-native';
import type { Feature, LineString, Position } from 'geojson';

import { watchPosition, stopWatchingPosition } from '../services/LocationService';
import {
  isOffRoute,
  scheduleReroute,
  cancelPendingReroute,
  type LocationPayload,
  type RouteState,
} from '../services/NavigationService';
import { Logger } from '../services/LoggerService';

// ─── Types ────────────────────────────────────────────────────────────────────

/** Props passed from the navigation stack, e.g. a confirmed ride booking. */
interface ActiveNavigationScreenProps {
  /** Ride / booking identifier — forwarded to the backend for analytics. */
  rideId: string;
  /** Firebase user UID of the current rider. */
  userId: string;
  /** The destination the rider is navigating towards. */
  destination: { lat: number; lng: number; name: string };
  /** The initial route computed when navigation started. */
  initialRoute: RouteState;
}

// ─── Component ────────────────────────────────────────────────────────────────

const ActiveNavigationScreen: React.FC<ActiveNavigationScreenProps> = ({
  rideId,
  userId,
  destination,
  initialRoute,
}) => {
  // ── State ──────────────────────────────────────────────────────────────────

  /**
   * Holds the active GeoJSON route rendered on the map.
   * Updated:
   *   1. Once from `initialRoute` prop on mount.
   *   2. Every successful reroute via the OSRM backend.
   */
  const [route, setRoute] = useState<RouteState>(initialRoute);

  /**
   * Live rider position used to animate the car marker.
   * We keep lat/lng/heading as a plain object to avoid unnecessary renders
   * when other state changes.
   */
  const [riderPosition, setRiderPosition] = useState<LocationPayload | null>(null);

  /** True while an OSRM reroute network call is in progress. */
  const [isRerouting, setIsRerouting] = useState(false);

  /** Human-readable reroute error shown in a non-blocking banner. */
  const [rerouteError, setRerouteError] = useState<string | null>(null);

  /**
   * useTransition defers the heavy route state update so React can finish
   * painting the current frame before swapping in the new polyline geometry.
   * This eliminates the brief freeze that would otherwise occur when the
   * map re-renders a long route string.
   */
  const [, startTransition] = useTransition();

  // ── Refs ───────────────────────────────────────────────────────────────────

  /**
   * Ref to the latest route coordinates array.
   * Using a ref (rather than reading from state) inside the GPS callback
   * prevents stale closure issues — the callback always sees the most recent
   * coordinates without needing to be recreated on every route change.
   */
  const routeCoordsRef = useRef<Position[]>(initialRoute.coordinates);

  /**
   * The most recently known route ID.  Passed to the backend so it can
   * correlate the reroute request with the discarded route for logging.
   */
  const routeIdRef = useRef<string | null>(null);

  // ── Sync ref on route change ────────────────────────────────────────────────

  useEffect(() => {
    routeCoordsRef.current = route.coordinates;
  }, [route.coordinates]);

  // ── Reroute callbacks ──────────────────────────────────────────────────────

  /**
   * Called by NavigationService when a new route arrives from OSRM.
   *
   * We wrap the state update in startTransition so React treats it as a
   * low-priority "background" update — the map will continue showing the
   * OLD route until React is ready, instead of briefly showing nothing.
   */
  const handleRerouteSuccess = useCallback((newRoute: RouteState) => {
    startTransition(() => {
      setRoute(newRoute);
      setIsRerouting(false);
      setRerouteError(null);
    });
    Logger.info('[Nav] Route updated after reroute', {
      distance: newRoute.distanceMeters,
      duration: newRoute.durationSeconds,
    });
  }, []);

  const handleRerouteError = useCallback((err: Error) => {
    setIsRerouting(false);
    setRerouteError(err.message);
    Logger.error('[Nav] Reroute failed', err);
  }, []);

  // ── GPS listener ───────────────────────────────────────────────────────────

  useEffect(() => {
    let subscription: { remove: () => void } | null = null;

    (async () => {
      subscription = await watchPosition(
        (locationObj) => {
          const payload: LocationPayload = {
            latitude: locationObj.coords.latitude,
            longitude: locationObj.coords.longitude,
            // expo-location returns null heading when the device cannot
            // determine direction; default to 0 (north) as a safe fallback.
            heading: locationObj.coords.heading ?? 0,
          };

          // Update the marker — this is cheap and always runs immediately.
          setRiderPosition(payload);

          // ── Off-route detection ────────────────────────────────────────────
          //
          // pointToLineDistance compares payload against routeCoordsRef.current
          // (the ref, not state, to avoid stale closure).
          // If the perpendicular distance to the nearest route segment exceeds
          // OFF_ROUTE_THRESHOLD_METERS (35 m), we schedule a reroute.
          //
          // scheduleReroute is internally debounced: the network call is only
          // made once the rider has been consistently off-route for
          // REROUTE_DEBOUNCE_MS (4 000 ms) without returning to the polyline.
          const offRoute = isOffRoute(payload, routeCoordsRef.current);

          if (offRoute) {
            // Show the loading indicator as soon as we detect off-route so the
            // rider knows the system has responded — even before the debounce
            // timer fires and the network call starts.
            setIsRerouting(true);
            setRerouteError(null);

            scheduleReroute(
              payload,
              destination,
              routeIdRef.current,
              handleRerouteSuccess,
              handleRerouteError
            );
          } else {
            // Rider is back on route — cancel any pending debounce timer so we
            // don't fire a reroute request for a transient GPS blip.
            cancelPendingReroute();
            setIsRerouting(false);
          }
        },
        { rideId, userId }
      );
    })();

    return () => {
      subscription?.remove();
      stopWatchingPosition();
      cancelPendingReroute();
    };
  }, [rideId, userId, destination, handleRerouteSuccess, handleRerouteError]);

  // ── Map source/layer data ──────────────────────────────────────────────────

  /**
   * Build the GeoJSON FeatureCollection that MapLibre renders as a polyline.
   * We memoize on route.geometry to avoid object recreation on every render.
   */
  const routeGeoJSON = React.useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: [route.geometry],
    }),
    [route.geometry]
  );

  const riderGeoJSON = React.useMemo<GeoJSON.FeatureCollection | null>(() => {
    if (!riderPosition) return null;
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: {
            type: 'Point',
            coordinates: [riderPosition.longitude, riderPosition.latitude],
          },
          properties: { heading: riderPosition.heading },
        },
      ],
    };
  }, [riderPosition]);

  // ── Render ─────────────────────────────────────────────────────────────────

  const distanceKm = (route.distanceMeters / 1000).toFixed(1);
  const durationMin = Math.ceil(route.durationSeconds / 60);

  return (
    <View style={styles.container}>
      {/* ── Map ── */}
      <MapLibreGL.MapView style={styles.map}>
        <MapLibreGL.Camera
          followUserLocation
          followUserMode={MapLibreGL.UserTrackingMode.FollowWithHeading}
          animationMode="flyTo"
          animationDuration={800}
        />

        {/* Active route polyline */}
        <MapLibreGL.ShapeSource id="routeSource" shape={routeGeoJSON}>
          {/* Wide outer glow for readability against satellite imagery */}
          <MapLibreGL.LineLayer
            id="routeOutline"
            style={{
              lineColor: '#FFFFFF',
              lineWidth: 8,
              lineOpacity: 0.4,
              lineCap: 'round',
              lineJoin: 'round',
            }}
          />
          {/* Primary route line — bright lime matches the app design system */}
          <MapLibreGL.LineLayer
            id="routeFill"
            style={{
              lineColor: '#CCFF00',
              lineWidth: 5,
              lineOpacity: 0.95,
              lineCap: 'round',
              lineJoin: 'round',
            }}
          />
        </MapLibreGL.ShapeSource>

        {/* Rider position marker */}
        {riderGeoJSON && (
          <MapLibreGL.ShapeSource id="riderSource" shape={riderGeoJSON}>
            <MapLibreGL.CircleLayer
              id="riderDot"
              style={{
                circleRadius: 9,
                circleColor: '#CCFF00',
                circleStrokeWidth: 3,
                circleStrokeColor: '#FFFFFF',
              }}
            />
          </MapLibreGL.ShapeSource>
        )}
      </MapLibreGL.MapView>

      {/* ── HUD overlay ── */}
      <View style={styles.hud}>
        <View style={styles.hudRow}>
          <Text style={styles.hudLabel}>Distance</Text>
          <Text style={styles.hudValue}>{distanceKm} km</Text>
        </View>
        <View style={styles.hudDivider} />
        <View style={styles.hudRow}>
          <Text style={styles.hudLabel}>ETA</Text>
          <Text style={styles.hudValue}>{durationMin} min</Text>
        </View>
        <View style={styles.hudDivider} />
        <View style={styles.hudRow}>
          <Text style={styles.hudLabel}>Destination</Text>
          <Text style={styles.hudValue} numberOfLines={1}>{destination.name}</Text>
        </View>
      </View>

      {/* ── Rerouting banner ── */}
      {isRerouting && (
        <View style={styles.reroutingBanner}>
          <ActivityIndicator size="small" color="#000000" />
          <Text style={styles.reroutingText}>Recalculating route…</Text>
        </View>
      )}

      {/* ── Error banner (non-blocking, auto-dismissed after next GPS tick) ── */}
      {rerouteError && !isRerouting && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>⚠ {rerouteError}</Text>
        </View>
      )}
    </View>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#111111',
  },
  map: {
    flex: 1,
  },

  // ── HUD ──
  hud: {
    position: 'absolute',
    bottom: 36,
    left: 16,
    right: 16,
    backgroundColor: 'rgba(17, 17, 17, 0.9)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(204, 255, 0, 0.25)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 20,
  },
  hudRow: {
    flex: 1,
    alignItems: 'center',
  },
  hudLabel: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  hudValue: {
    color: '#CCFF00',
    fontSize: 17,
    fontWeight: '700',
  },
  hudDivider: {
    width: 1,
    height: 36,
    backgroundColor: 'rgba(255,255,255,0.1)',
    marginHorizontal: 8,
  },

  // ── Banners ──
  reroutingBanner: {
    position: 'absolute',
    top: 60,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#CCFF00',
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingVertical: 8,
    gap: 8,
    shadowColor: '#CCFF00',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 8,
  },
  reroutingText: {
    color: '#111111',
    fontWeight: '700',
    fontSize: 14,
  },
  errorBanner: {
    position: 'absolute',
    top: 60,
    alignSelf: 'center',
    backgroundColor: 'rgba(255, 69, 58, 0.92)',
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  errorText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 13,
  },
});

export default ActiveNavigationScreen;
