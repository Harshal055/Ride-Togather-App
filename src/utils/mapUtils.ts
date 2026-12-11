import axios from 'axios';
import * as polyline from '@mapbox/polyline';

// In-memory cache
// In-memory cache
const routeCache: Record<string, { data: any; timestamp: number }> = {};
const CACHE_TTL = 30 * 60 * 1000; // 30 minutes (Cost Friendly)

export const fetchRoute = async (
    startLoc: { latitude: number; longitude: number },
    destLoc: { latitude: number; longitude: number },
    travelMode: 'CAR' | 'MOTO' | 'BIKE' | 'TRANSIT' = 'CAR'
) => {
    try {
        const cacheKey = `${startLoc.latitude},${startLoc.longitude}-${destLoc.latitude},${destLoc.longitude}-${travelMode}`;
        const now = Date.now();

        // Check Cache
        if (routeCache[cacheKey] && (now - routeCache[cacheKey].timestamp < CACHE_TTL)) {
            console.log(`[CACHE HIT] Route: ${cacheKey}`);
            return routeCache[cacheKey].data;
        }

        // Map generic travel modes to OSRM profiles
        const profileMap: Record<string, string> = {
            CAR: 'driving',
            MOTO: 'driving', // OSRM doesn't have motorcycle, avoidances added later if needed
            BIKE: 'driving', // We'll map bikes to driving for motorcycle convoys as standard
            TRANSIT: 'driving' // Not supported by OSRM demo, fallback to driving
        };
        // Update BIKE to use cycling if it means a bicycle, but in RideToGather BIKE often implies motorcycle
        // User requested BIKE: 'cycling', let's use cycling.
        profileMap.BIKE = 'cycling';

        const profile = profileMap[travelMode] || 'driving';
        const coordinates = `${startLoc.longitude},${startLoc.latitude};${destLoc.longitude},${destLoc.latitude}`;

        // Primary OSRM URL
        const primaryUrl = `https://router.project-osrm.org/route/v1/${profile}/${coordinates}?overview=full&geometries=polyline&steps=true&alternatives=3`;
        // Fallback OSRM URL (German server, often more reliable)
        const fallbackUrl = `https://routing.openstreetmap.de/routed-car/route/v1/${profile}/${coordinates}?overview=full&geometries=polyline&steps=true&alternatives=3`;

        let response;
        try {
            console.log(`[OSRM] Fetching route: ${primaryUrl}`);
            response = await axios.get(primaryUrl, { timeout: 5000 }); // Increased timeout
        } catch (e) {
            console.warn("[OSRM] Primary failed, trying fallback...", e);
            response = await axios.get(fallbackUrl, { timeout: 8000 });
        }

        if (response.data.code === 'Ok' && response.data.routes.length > 0) {
            const alternatives = response.data.routes.map((rt: any) => {
                const points = polyline.decode(rt.geometry, 5); // OSRM uses precision 5
                const coords = points.map((point: number[]) => ({ latitude: point[0], longitude: point[1] }));

                // steps mapping (optional, simplified for now)
                const steps = rt.legs[0].steps.map((s: any) => ({
                    html_instructions: s.maneuver.type + (s.maneuver.modifier ? ` ${s.maneuver.modifier}` : ''),
                    name: s.name || '',
                    distance: { text: s.distance + ' m', value: s.distance },
                    duration: { text: s.duration + ' s', value: s.duration },
                    end_location: { lat: s.maneuver.location[1], lng: s.maneuver.location[0] }
                }));

                return {
                    polyline: rt.geometry,
                    coordinates: coords,
                    distance: rt.distance, // meters
                    duration: rt.duration, // seconds
                    durationInTraffic: rt.duration,
                    steps: steps
                };
            });

            const result = {
                ...alternatives[0], // primary route
                alternatives: alternatives
            };

            // Save to Cache
            routeCache[cacheKey] = { data: result, timestamp: now };
            return result;
        }

        return { error: "No route found", status: "ZERO_RESULTS" };

    } catch (error: any) {
        console.error("OSRM Error:", error);
        return { error: "Connection Error", status: "UNKNOWN" };
    }
};

export const decodePolyline = (encoded: string) => {
    if (!encoded) return [];
    const points = polyline.decode(encoded);
    return points.map((point: number[]) => ({ latitude: point[0], longitude: point[1] }));
};

export const searchNearbyPlaces = async (
    latitude: number,
    longitude: number,
    query: string,
    radius: number = 5000 // 5km default
) => {
    try {
        // Photon Geometry Search (Limit to nearby)
        // Photon doesn't strictly support "radius" in param but favors nearby if lat/lon provided

        let url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&lat=${latitude}&lon=${longitude}&limit=30`;

        const response = await axios.get(url);

        if (response.data.features) {
            return response.data.features.map((f: any) => {
                const props = f.properties;
                const addressParts = [props.street, props.housenumber, props.city, props.state].filter(Boolean);

                return {
                    id: String(props.osm_id),
                    name: props.name || "Unknown",
                    address: addressParts.join(', '),
                    rating: 0, // Not available
                    user_ratings_total: 0,
                    isOpen: true, // Not available
                    latitude: f.geometry.coordinates[1],
                    longitude: f.geometry.coordinates[0],
                    types: [props.osm_value] // e.g. 'fuel'
                };
            });
        }
        return [];
    } catch (error) {
        console.error("Error searching places:", error);
        return [];
    }
};
export const getPlacePredictions = async (query: string, latitude?: number, longitude?: number, sessionToken?: string) => {
    try {
        // PHOTON API (OpenStreetMap)
        // Docs: https://photon.komoot.io/
        let url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=50`;

        if (latitude && longitude) {
            // Bias results to location (Photon prioritizes nearby but includes global matches)
            url += `&lat=${latitude}&lon=${longitude}`;
        }

        const response = await axios.get(url);

        if (response.data.features) {
            return response.data.features.map((f: any) => {
                const props = f.properties;
                // Construct address
                const addressParts = [props.street, props.housenumber, props.city, props.state, props.country].filter(Boolean);

                return {
                    id: String(props.osm_id), // Photon uses OSM IDs
                    name: props.name || addressParts[0] || "Unknown Place",
                    address: addressParts.join(', '),
                    full_text: props.name ? `${props.name}, ${addressParts.join(', ')}` : addressParts.join(', '),
                    // Add geometry directly here since Photon gives it
                    latitude: f.geometry.coordinates[1],
                    longitude: f.geometry.coordinates[0]
                };
            });
        }
        return [];
    } catch (error) {
        console.error("Photon Error:", error);
        return [];
    }
};


