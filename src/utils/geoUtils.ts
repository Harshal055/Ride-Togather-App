import mbPolyline from '@mapbox/polyline';

// Haversine formula to calculate distance between two points in meters
export const getDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371e3; // metres
    const φ1 = lat1 * Math.PI / 180; // φ, λ in radians
    const φ2 = lat2 * Math.PI / 180;
    const Δφ = (lat2 - lat1) * Math.PI / 180;
    const Δλ = (lon2 - lon1) * Math.PI / 180;

    const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
        Math.cos(φ1) * Math.cos(φ2) *
        Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c; // in meters
}

export const mpsToKmh = (mps: number | null) => {
    if (!mps || mps < 0) return 0;
    return Math.round(mps * 3.6);
}

export const kmToMph = (km: number) => {
    return Math.round(km * 0.621371);
}

// Helper to calculate perpendicular distance to a line segment
export const distanceToSegment = (
    p: { latitude: number; longitude: number },
    a: { latitude: number; longitude: number },
    b: { latitude: number; longitude: number }
): number => {
    const dy = b.latitude - a.latitude;
    const dx = b.longitude - a.longitude;
    const len2 = dy * dy + dx * dx;
    if (len2 === 0) {
        return getDistance(p.latitude, p.longitude, a.latitude, a.longitude);
    }
    
    let t = ((p.latitude - a.latitude) * dy + (p.longitude - a.longitude) * dx) / len2;
    t = Math.max(0, Math.min(1, t));
    
    const closestLat = a.latitude + t * dy;
    const closestLng = a.longitude + t * dx;
    return getDistance(p.latitude, p.longitude, closestLat, closestLng);
};

// Proper cross-track distance to find if user is near the polyline
export const isOffRoute = (
    userLoc: { latitude: number, longitude: number },
    polylineCoords: { latitude: number, longitude: number }[],
    thresholdMeters: number = 80
) => {
    if (!polylineCoords || polylineCoords.length < 2) return false;

    let minDistance = Infinity;
    for (let i = 0; i < polylineCoords.length - 1; i++) {
        const dist = distanceToSegment(userLoc, polylineCoords[i], polylineCoords[i + 1]);
        if (dist < minDistance) minDistance = dist;
        if (minDistance < thresholdMeters) return false; // fast exit
    }
    return minDistance > thresholdMeters;
};

/**
 * Truncates the polyline to start from the coordinate closest to the user's current location.
 * This dynamically visually shortens the route line as the rider progresses.
 */
export const getRemainingPolyline = (
    userLoc: { latitude: number; longitude: number },
    polylineCoords: { latitude: number; longitude: number }[],
    lastClosestIndex?: number
): { remaining: { latitude: number; longitude: number }[]; closestIndex: number } => {
    if (!polylineCoords || polylineCoords.length < 2) {
        return { remaining: polylineCoords || [], closestIndex: 0 };
    }

    let minDistance = Infinity;
    let closestIndex = 0;

    let start = 0;
    let end = polylineCoords.length;

    // Search window optimization: search ±200 points around last closest index
    if (lastClosestIndex !== undefined && lastClosestIndex >= 0 && lastClosestIndex < polylineCoords.length) {
        start = Math.max(0, lastClosestIndex - 200);
        end = Math.min(polylineCoords.length, lastClosestIndex + 200);
    }

    for (let i = start; i < end; i++) {
        const dist = getDistance(userLoc.latitude, userLoc.longitude, polylineCoords[i].latitude, polylineCoords[i].longitude);
        if (dist < minDistance) {
            minDistance = dist;
            closestIndex = i;
        }
    }

    // Fallback: search whole polyline if closest index is near window boundaries
    if (lastClosestIndex !== undefined && (closestIndex === start || closestIndex === end - 1)) {
        minDistance = Infinity;
        for (let i = 0; i < polylineCoords.length; i++) {
            const dist = getDistance(userLoc.latitude, userLoc.longitude, polylineCoords[i].latitude, polylineCoords[i].longitude);
            if (dist < minDistance) {
                minDistance = dist;
                closestIndex = i;
            }
        }
    }

    // Only slice if the user is reasonably close to the nearest point (e.g. within 2km).
    if (minDistance > 2000) {
        return { remaining: polylineCoords, closestIndex };
    }

    const remaining = polylineCoords.slice(closestIndex);

    // Filter out points that are extremely close to userLoc to prevent 0-distance polyline rendering bugs 
    const filteredRemaining = remaining.filter(pt => getDistance(userLoc.latitude, userLoc.longitude, pt.latitude, pt.longitude) > 2);

    if (filteredRemaining.length === 0) {
        return { remaining: [], closestIndex };
    }

    // Connect the route line to the user's exact current location so there are no visual gaps
    return { remaining: [userLoc, ...filteredRemaining], closestIndex };
};

/**
 * Format distance for display
 * @param meters Distance in meters
 * @returns Formatted string (e.g., "1.2 km" or "450 m")
 */
export function formatDistance(meters: number): string {
    if (meters < 1000) {
        return `${Math.round(meters)} m`;
    }
    return `${(meters / 1000).toFixed(1)} km`;
}

/**
 * Sort riders by distance from a reference point (leader)
 * @param riders Array of rider objects with latitude/longitude
 * @param leaderLat Leader's latitude
 * @param leaderLon Leader's longitude
 * @returns Sorted array with distance property added
 */
export function sortRidersByDistance(
    riders: any[],
    leaderLat: number,
    leaderLon: number
): any[] {
    return riders
        .map((rider) => ({
            ...rider,
            distanceFromLeader: getDistance(
                leaderLat,
                leaderLon,
                rider.latitude,
                rider.longitude
            ),
        }))
        .sort((a, b) => a.distanceFromLeader - b.distanceFromLeader);
}

/**
 * Find the leader (host or furthest ahead rider)
 * @param riders Array of riders
 * @param hostId ID of the host
 * @returns Leader rider object
 */
export function findLeader(riders: any[], hostId?: string): any | null {
    if (!riders || riders.length === 0) return null;

    // If host is specified, find them
    if (hostId) {
        const host = riders.find(r => r.userId === hostId);
        if (host) return host;
    }

    // Otherwise return first rider (could be enhanced with route progress)
    return riders[0];
}

/**
 * Calculate bearing between two points
 * @param lat1 Start latitude
 * @param lon1 Start longitude
 * @param lat2 End latitude
 * @param lon2 End longitude
 * @returns Bearing in degrees (0-360)
 */
export function calculateBearing(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
): number {
    const φ1 = (lat1 * Math.PI) / 180;
    const φ2 = (lat2 * Math.PI) / 180;
    const Δλ = ((lon2 - lon1) * Math.PI) / 180;

    const y = Math.sin(Δλ) * Math.cos(φ2);
    const x =
        Math.cos(φ1) * Math.sin(φ2) -
        Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
    const θ = Math.atan2(y, x);

    return ((θ * 180) / Math.PI + 360) % 360; // Normalize to 0-360
}

export const decodePolyline = (encoded: string) => {
    if (!encoded) return [];
    const points = mbPolyline.decode(encoded);
    return points.map(p => ({ latitude: p[0], longitude: p[1] }));
};

/**
 * Calculates where an "ideal" rider should be along the given polyline
 * based on elapsed time and expected total duration.
 * @param polylineCoords Array of coordinates making up the route
 * @param elapsedSeconds How many seconds have passed since the ride started
 * @param totalDurationSeconds The expected total duration of the route
 * @returns { latitude, longitude } of the "Ghost Rider" or null
 */
export const calculateGhostPosition = (
    polylineCoords: { latitude: number; longitude: number }[],
    elapsedSeconds: number,
    totalDurationSeconds: number
): { latitude: number; longitude: number; heading: number } | null => {
    if (!polylineCoords || polylineCoords.length < 2) return null;
    if (elapsedSeconds <= 0) return { ...polylineCoords[0], heading: 0 };
    if (elapsedSeconds >= totalDurationSeconds) {
        return { ...polylineCoords[polylineCoords.length - 1], heading: 0 };
    }

    // Determine the percentage of the trip completed by time (assuming constant speed for simplicity)
    const progressRation = elapsedSeconds / totalDurationSeconds;

    // Calculate total distance of the polyline
    let totalDist = 0;
    const segmentDistances: number[] = [];
    for (let i = 0; i < polylineCoords.length - 1; i++) {
        const d = getDistance(
            polylineCoords[i].latitude, polylineCoords[i].longitude,
            polylineCoords[i + 1].latitude, polylineCoords[i + 1].longitude
        );
        segmentDistances.push(d);
        totalDist += d;
    }

    // The target distance the ghost should have covered by now
    const targetDist = totalDist * progressRation;

    // Find which segment the ghost is currently on
    let currentDist = 0;
    for (let i = 0; i < segmentDistances.length; i++) {
        const segDist = segmentDistances[i];
        if (currentDist + segDist >= targetDist) {
            // Ghost is on this segment
            const overflowDist = targetDist - currentDist;
            const segmentRatio = segDist === 0 ? 0 : overflowDist / segDist;

            const startPt = polylineCoords[i];
            const endPt = polylineCoords[i + 1];

            // Linear interpolation between the two points
            const lat = startPt.latitude + (endPt.latitude - startPt.latitude) * segmentRatio;
            const lng = startPt.longitude + (endPt.longitude - startPt.longitude) * segmentRatio;
            const heading = calculateBearing(startPt.latitude, startPt.longitude, endPt.latitude, endPt.longitude);

            return { latitude: lat, longitude: lng, heading };
        }
        currentDist += segDist;
    }

    return { ...polylineCoords[polylineCoords.length - 1], heading: 0 };
};
