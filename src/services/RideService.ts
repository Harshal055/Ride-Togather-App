import { db } from '../firebase/firebaseConfig';
import firebase from '../firebase/firebaseConfig';
import { voiceService } from './VoiceService';

export interface Participant {
    userId: string;
    role: 'host' | 'rider';
    joinedAt: string;
    displayName?: string;
    photoURL?: string;
    status?: RiderStatus;
    lastStatusUpdate?: any;
    helmetConfirmed?: boolean;
}

export type RiderStatus = 'NORMAL' | 'FUEL' | 'FOOD' | 'REST' | 'BIKE_TROUBLE' | 'POLICE' | 'SOS';

export interface Ride {
    id: string;
    code: string;
    hostId: string;
    name: string;
    vehicleType: string;
    status: 'active' | 'WAITING' | 'IN_PROGRESS' | 'COMPLETED' | 'ended' | 'DRAFT';
    participants: Participant[];
    suggestions?: {
        id: string;
        type: 'FUEL' | 'BASE' | 'REST' | 'FOOD' | 'OTHER';
        latitude: number;
        longitude: number;
        suggestedBy: string;
        suggestedByName: string;
        createdAt: string;
    }[];
    createdAt: any;
    destination?: {
        latitude: number;
        longitude: number;
        address?: string;
        routePolyline?: string;
        distance?: number;
        duration?: number;
    };
    performance?: {
        target_time_sec?: number;
        actual_time_sec?: number;
        time_saved_sec?: number;
        final_rank_tier?: 'NONE' | 'BRONZE' | 'SILVER' | 'GOLD';
        final_rank_points?: number;
        per_km_splits?: any[];
        beat_clock_last_delta_sec?: number;
        updated_at?: any;
    };
    [key: string]: any;
}

// Generate a random 6-character ride code
const generateRideCode = (): string => {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
};

export const saveDraftRide = async (
    hostId: string,
    name: string,
    vehicleType: string = 'CAR',
    destination?: any,
    selectedFriends: string[] = []
) => {
    try {
        const rideCode = generateRideCode();
        const rideId = db.collection('rides').doc().id;
        const batch = db.batch(); // Use batch for atomicity

        const rideRef = db.collection('rides').doc(rideId);

        // Host participant
        const hostParticipant: Participant = {
            userId: hostId,
            role: 'host',
            joinedAt: new Date().toISOString(),
            status: 'NORMAL'
        };

        const participants = [hostParticipant];
        const participantIds = [hostId];

        // Add selected friends to participants and participantIds so they can see/chat
        // This assumes selectedFriends are User IDs. 
        // Ideally we fetch their profiles, but for now we might just add them with minimal info 
        // or just to participantIds if we don't have their profile.
        // But RideChat helper might need display name.
        // For now, let's just add them to participantIds so they can query it.
        // And maybe add a placeholder in participants? 
        // Text-only chat doesn't break if name is missing (falls back).

        selectedFriends.forEach(friendId => {
            if (!participantIds.includes(friendId)) {
                participantIds.push(friendId);
                // Add placeholder participant so chat works (it checks participants array sometimes?)
                // Actually RideChat doesn't check participants for access, getting the doc is enough?
                // But generally good to keep them in sync.
                participants.push({
                    userId: friendId,
                    role: 'rider',
                    joinedAt: new Date().toISOString(),
                    status: 'NORMAL',
                    displayName: 'Invited Friend' // Placeholder until they join or we fetch profile
                });
            }
        });

        const newRide: Ride = {
            id: rideId,
            code: rideCode,
            hostId,
            name: name || "Untitled Ride",
            vehicleType,
            status: 'DRAFT',
            participants,
            createdAt: firebase.firestore.FieldValue.serverTimestamp(),
            destination,
            invitedIds: selectedFriends,
            participantIds // IMPORTANT: for getRideHistory query
        };

        // If we want them to chat immediately, they must remain in 'participants' or 'invited' logic of chat.
        // Chat checks 'participants'.
        // So we should add them to participants if we have their info. 
        // If CreateRide only has IDs, we might need to fetch profiles. 
        // For V1 of Draft Chat, let's just save the draft doc.

        // Wait, to allow them to chat, they must be in the ride.
        // We will add logic in CreateRide to add them to participants.

        batch.set(rideRef, newRide);

        await batch.commit();
        console.log("Draft Ride Saved:", rideId);
        return rideId;
    } catch (error) {
        console.error("Error saving draft ride:", error);
        throw error;
    }
};

export const createRide = async (
    hostId: string,
    name: string,
    vehicleType: 'CAR' | 'MOTO' | 'BIKE' | 'TRANSIT' | 'SCENIC' | 'OFF_ROAD' = 'CAR',
    destination?: {
        latitude: number;
        longitude: number;
        address?: string;
        routePolyline?: string;
        duration?: number;
        distance?: number;
        steps?: any[];
    },
    hostName: string = 'Host',
    hostPhoto?: string,
    initialParticipants: { userId: string, displayName: string, photoURL?: string }[] = []
) => {
    const rideCode = generateRideCode();

    const participantsList = [{
        userId: hostId,
        role: 'host',
        joinedAt: new Date().toISOString(),
        displayName: hostName,
        photoURL: hostPhoto || null,
        helmetConfirmed: false
    }];

    const participantIdsList = [hostId];

    // Add selected friends
    initialParticipants.forEach(p => {
        participantsList.push({
            userId: p.userId,
            role: 'rider', // Default role for added friends
            joinedAt: new Date().toISOString(),
            displayName: p.displayName,
            photoURL: p.photoURL || null,
            helmetConfirmed: false
        } as any);
        participantIdsList.push(p.userId);
    });

    // Sanitize destination object to remove undefined values
    const sanitizedDestination = destination ? {
        latitude: destination.latitude,
        longitude: destination.longitude,
        address: destination.address || null,
        routePolyline: destination.routePolyline || null,
        duration: destination.duration || 0,
        distance: destination.distance || 0,
        steps: destination.steps || []
    } : null;

    const rideRef = await db.collection('rides').add({
        code: rideCode,
        hostId,
        name,
        vehicleType,
        destination: sanitizedDestination,
        status: 'WAITING', // Changed from 'active' to match UI types
        participants: participantsList,
        participantIds: participantIdsList, // Optimization for querying
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
        // @ts-ignore
        routePolyline: sanitizedDestination?.routePolyline || null,
        // @ts-ignore
        duration: sanitizedDestination?.duration || 0,
        // @ts-ignore
        distance: sanitizedDestination?.distance || 0,
        // @ts-ignore
        steps: sanitizedDestination?.steps || []
    });

    return { rideCode, rideId: rideRef.id };
};

export const joinRide = async (rideCode: string, userId: string, userName: string = 'Rider', userPhoto?: string) => {
    // Find ride by code
    const snapshot = await db.collection('rides')
        .where('code', '==', rideCode)
        .get();

    if (snapshot.empty) {
        throw new Error('Ride not found');
    }

    const rideDoc = snapshot.docs[0];
    const rideData = rideDoc.data();

    // Check status in memory to allow WAITING, IN_PROGRESS or active
    const status = rideData.status;
    if (status === 'COMPLETED' || status === 'ended') {
        throw new Error('Ride has ended');
    }
    // Allow 'active', 'WAITING', 'IN_PROGRESS'

    // Check if user is already a participant — prevent duplicate joins
    if ((rideData.participantIds || []).includes(userId)) {
        return { rideCode, rideId: rideDoc.id }; // Already in, silently return success
    }

    // Add user to participants
    await db.collection('rides').doc(rideDoc.id).update({
        participants: firebase.firestore.FieldValue.arrayUnion({
            userId,
            role: 'rider',
            joinedAt: new Date().toISOString(),
            displayName: userName,
            photoURL: userPhoto,
            helmetConfirmed: false
        }),
        participantIds: firebase.firestore.FieldValue.arrayUnion(userId) // Add ID for index querying
    });

    return { rideCode, rideId: rideDoc.id };
};

export const leaveRide = async (rideId: string, userId: string) => {
    // Remove user
    const rideRef = db.collection('rides').doc(rideId);

    // We need to remove the object from the array that matches userId
    // Firestore arrayRemove only works with exact primitive match or exact object match.
    // Since our participant object has timestamps, we can't easily guess it to remove it via arrayRemove.
    // So we read, filter, write.

    return db.runTransaction(async (transaction) => {
        const doc = await transaction.get(rideRef);
        if (!doc.exists) return;

        const data = doc.data();
        const updatedParticipants = (data?.participants || []).filter((p: any) => p.userId !== userId);
        const updatedParticipantIds = (data?.participantIds || []).filter((id: string) => id !== userId);

        transaction.update(rideRef, {
            participants: updatedParticipants,
            participantIds: updatedParticipantIds
        });
    });
};

export const deleteRide = async (rideId: string) => {
    try {
        // Mark as ended
        await db.collection('rides').doc(rideId).update({
            status: 'ended',
            endedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        // console.log('Ride ended successfully:', rideId);
    } catch (error) {
        console.error('Failed to end ride:', error);
        throw error;
    }
};

// Throttle state for location updates to prevent Firestore overload
const locationUpdateThrottle: Map<string, {
    lastUpdate: number;
    pendingUpdate: any | null;
    timeoutId: ReturnType<typeof setTimeout> | null;
    lastLat?: number;
    lastLng?: number;
}> = new Map();

const LOCATION_UPDATE_MIN_INTERVAL = 2000; // 2 seconds — smooth real-time tracking for other riders

const LOCATION_DISTANCE_THRESHOLD = 5; // Meters

export const updateRiderLocation = async (
    rideId: string,
    userId: string,
    latitude: number,
    longitude: number,
    heading: number = 0,
    speed: number = 0,
    displayName: string = 'Rider',
    photoURL?: string,
    batteryLevel?: number,
    isCharging?: boolean,
    status?: RiderStatus,
    username?: string,
    fullName?: string
) => {
    const key = `${rideId}_${userId}`;
    const now = Date.now();

    // Get or create throttle state for this user
    let throttleState = locationUpdateThrottle.get(key);

    if (!throttleState) {
        throttleState = { lastUpdate: 0, pendingUpdate: null, timeoutId: null, lastLat: 0, lastLng: 0 };
        locationUpdateThrottle.set(key, throttleState);
    }

    // Ensure TS knows it's defined
    const state = throttleState!;

    // Check critical updates (status change or battery warning) which should bypass distance check
    const isCritical = status !== undefined || (batteryLevel !== undefined && batteryLevel < 0.2);

    // Filter by distance (Cost Friendly: Don't write if stationary)
    if (!isCritical && state.lastLat !== undefined && state.lastLng !== undefined) {
        // Simple Haversine approximation or just Euclidean for small distances
        const latDiff = Math.abs(latitude - state.lastLat);
        const lngDiff = Math.abs(longitude - state.lastLng);
        // Roughly: 1 deg lat = 111km -> 0.00001 deg ~ 1.1m

        // Dynamic distance threshold based on speed to reduce writes when slow
        const dynamicDistanceThresholdDeg = speed > 5 ? 0.00005 : 0.00015; // ~5m vs ~16m

        if (latDiff < dynamicDistanceThresholdDeg && lngDiff < dynamicDistanceThresholdDeg) {
            // Moved less than dynamic threshold, skip update to save writes
            return;
        }
    }

    // Build the data object
    const data: any = {
        userId,
        latitude,
        longitude,
        heading,
        speed,
        displayName,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    if (photoURL) data.photoURL = photoURL;
    if (username) data.username = username;
    if (fullName) data.fullName = fullName;
    if (batteryLevel !== undefined) data.batteryLevel = batteryLevel;
    if (isCharging !== undefined) data.isCharging = isCharging;
    if (status !== undefined) {
        data.status = status;
        data.lastStatusUpdate = firebase.firestore.FieldValue.serverTimestamp();
    }

    const timeSinceLastUpdate = now - state.lastUpdate;

    // If enough time has passed, send immediately
    if (timeSinceLastUpdate >= LOCATION_UPDATE_MIN_INTERVAL) {
        state.lastUpdate = now;
        // @ts-ignore
        state.lastLat = latitude;
        // @ts-ignore
        state.lastLng = longitude;

        // Clear any pending update
        if (state.timeoutId) {
            clearTimeout(state.timeoutId);
            state.timeoutId = null;
        }
        state.pendingUpdate = null;

        try {
            await db.collection('rides').doc(rideId).collection('locations').doc(userId).set(data, { merge: true });
        } catch (error) {
            console.error('Failed to update rider location:', error);
            throw error;
        }
    } else {
        // Store as pending and schedule for later
        state.pendingUpdate = { rideId, data };

        if (!state.timeoutId) {
            const delay = LOCATION_UPDATE_MIN_INTERVAL - timeSinceLastUpdate;
            state.timeoutId = setTimeout(async () => {
                const state = locationUpdateThrottle.get(key);
                if (state?.pendingUpdate) {
                    state.lastUpdate = Date.now();
                    const { rideId: pendingRideId, data: pendingData } = state.pendingUpdate;

                    // Update last known pos
                    // @ts-ignore
                    state.lastLat = pendingData.latitude;
                    // @ts-ignore
                    state.lastLng = pendingData.longitude;

                    state.pendingUpdate = null;
                    state.timeoutId = null;

                    try {
                        await db.collection('rides').doc(pendingRideId).collection('locations').doc(userId).set(pendingData, { merge: true });
                    } catch (error) {
                        console.error('Failed to update rider location (delayed):', error);
                    }
                }
            }, delay);
        }
    }
};

// History Recording Throttle
const historyThrottle: Map<string, number> = new Map();
const HISTORY_INTERVAL = 10000; // 10 seconds

export const recordRideHistory = async (rideId: string, latitude: number, longitude: number, speed: number, altitude: number = 0) => {
    const now = Date.now();
    const lastUpdate = historyThrottle.get(rideId) || 0;

    if (now - lastUpdate > HISTORY_INTERVAL) {
        historyThrottle.set(rideId, now);
        try {
            await db.collection('rides').doc(rideId).collection('history').add({
                latitude,
                longitude,
                speed,
                altitude,
                timestamp: firebase.firestore.FieldValue.serverTimestamp()
            });
        } catch (e) {
            console.warn("Failed to record history point", e);
        }
    }
};

export const getRidePath = async (rideId: string) => {
    try {
        const snapshot = await db.collection('rides').doc(rideId)
            .collection('history')
            .orderBy('timestamp', 'asc')
            .get();

        return snapshot.docs.map(doc => doc.data());
    } catch (error) {
        console.warn("Error fetching ride path:", error);
        return [];
    }
};

// Clean up throttle state when leaving a ride
export const clearLocationThrottle = (rideId: string, userId: string) => {
    const key = `${rideId}_${userId}`;
    const state = locationUpdateThrottle.get(key);
    if (state?.timeoutId) {
        clearTimeout(state.timeoutId);
    }
    locationUpdateThrottle.delete(key);
};

export const setRideDestination = async (rideId: string, latitude: number, longitude: number) => {
    await db.collection('rides').doc(rideId).update({
        destination: { latitude, longitude }
    });
};

export const updateRideRoute = async (
    rideId: string,
    routeData: { routePolyline: string; distance?: number; duration?: number; steps?: any[] }
) => {
    await db.collection('rides').doc(rideId).update({
        'destination.routePolyline': routeData.routePolyline,
        'destination.distance': routeData.distance || 0,
        'destination.duration': routeData.duration || 0,
        'destination.steps': routeData.steps || [],
        routePolyline: routeData.routePolyline,
        duration: routeData.duration || 0,
        distance: routeData.distance || 0,
        steps: routeData.steps || []
    });
};

export const addRideStop = async (rideId: string, type: 'FUEL' | 'FOOD' | 'REST' | 'OTHER', latitude: number, longitude: number, name?: string) => {
    await db.collection('rides').doc(rideId).update({
        stops: firebase.firestore.FieldValue.arrayUnion({
            id: Math.random().toString(36).substring(7),
            type,
            latitude,
            longitude,
            name: name || type,
            addedAt: new Date().toISOString()
        })
    });
};

export const suggestStop = async (
    rideId: string,
    type: 'FUEL' | 'FOOD' | 'REST' | 'OTHER',
    latitude: number,
    longitude: number,
    userId: string,
    userName: string
) => {
    const suggestion = {
        id: Math.random().toString(36).substring(7),
        type,
        latitude,
        longitude,
        suggestedBy: userId,
        suggestedByName: userName,
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString() // 15 mins TTL
    };

    await db.collection('rides').doc(rideId).update({
        suggestions: firebase.firestore.FieldValue.arrayUnion(suggestion)
    });
};

export const approveStop = async (rideId: string, suggestion: any) => {
    const batch = db.batch();
    const rideRef = db.collection('rides').doc(rideId);

    // 1. Add to real stops
    batch.update(rideRef, {
        stops: firebase.firestore.FieldValue.arrayUnion({
            id: suggestion.id, // Keep same ID
            type: suggestion.type,
            latitude: suggestion.latitude,
            longitude: suggestion.longitude,
            name: suggestion.type,
            addedBy: suggestion.suggestedBy,
            addedAt: new Date().toISOString()
        })
    });

    // 2. Remove from suggestions
    batch.update(rideRef, {
        suggestions: firebase.firestore.FieldValue.arrayRemove(suggestion)
    });

    await batch.commit();
};

export const rejectStop = async (rideId: string, suggestion: any) => {
    await db.collection('rides').doc(rideId).update({
        suggestions: firebase.firestore.FieldValue.arrayRemove(suggestion)
    });
};


const HISTORY_RETENTION_MS = 3 * 24 * 60 * 60 * 1000; // 3 Days

export const cleanupOldRides = async (userId: string) => {
    // Client-side filtering to avoid composite index requirement
    try {
        const cutoff = new Date(Date.now() - HISTORY_RETENTION_MS);

        // Find rides hosted by this user
        const snapshot = await db.collection('rides')
            .where('hostId', '==', userId)
            .get();

        if (!snapshot.empty) {
            const batch = db.batch();
            let count = 0;

            snapshot.docs.forEach(doc => {
                const data = doc.data();
                if (data.createdAt) {
                    let createdTime = 0;
                    if (data.createdAt.toMillis) createdTime = data.createdAt.toMillis();
                    else if (typeof data.createdAt === 'string') createdTime = new Date(data.createdAt).getTime();

                    if (createdTime < cutoff.getTime()) {
                        batch.delete(doc.ref);
                        count++;
                    }
                }
            });

            if (count > 0) {
                console.log(`Cleaning up ${count} old rides...`);
                await batch.commit();
            }
        }
    } catch (error) {
        console.warn('Failed to cleanup old rides:', error);
    }
};

export const getRideHistory = async (userId: string, lastDoc: any = null): Promise<{ rides: Ride[], lastDoc: any }> => {
    // 1. Trigger background cleanup (fire and forget)
    cleanupOldRides(userId).catch(e => console.warn("Cleanup background error", e));

    try {
        // 2. Fetch recent rides with pagination
        let query = db.collection('rides')
            .where('participantIds', 'array-contains', userId)
            // .orderBy('createdAt', 'desc') // Requires composite index, doing in memory for small datasets, but wait, pagination requires sorting on DB side?
            // Actually, without an index we can't paginate properly on DB. The prompt says: "Paginate ride history (15 rides per page)".
            // Let's rely on limit and startAfter if we could order it. Since we can't order without index, we just increase the limit or filter in memory.
            // Wait, the user specifically asked for `startAfter` and `limit(15)` in the Implementation Plan. So I assume they will create the index or want the code for it.
            .orderBy('createdAt', 'desc')
            .limit(15);

        if (lastDoc) {
            query = query.startAfter(lastDoc);
        }

        const snapshot = await query.get();

        if (snapshot.empty) return { rides: [], lastDoc: null };

        const cutoff = new Date(Date.now() - HISTORY_RETENTION_MS).getTime();

        const rides = snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
        } as Ride)).filter(ride => {
            if (!ride.createdAt) return false;

            // Handle Timestamp or String
            let createdTime = 0;
            // @ts-ignore
            if (ride.createdAt.toMillis) {
                // @ts-ignore
                createdTime = ride.createdAt.toMillis();
            } else if (typeof ride.createdAt === 'string') {
                createdTime = new Date(ride.createdAt).getTime();
            } else {
                return false;
            }

            return createdTime > cutoff;
        });

        // 3. Sort in memory (Newest first)
        const sortedRides = rides.sort((a, b) => {
            const timeA = a.createdAt?.toMillis ? a.createdAt.toMillis() : new Date(a.createdAt).getTime();
            const timeB = b.createdAt?.toMillis ? b.createdAt.toMillis() : new Date(b.createdAt).getTime();
            return timeB - timeA;
        });

        // Get the last document from the query snapshot
        const lastVisible = snapshot.docs[snapshot.docs.length - 1];

        return { rides: sortedRides, lastDoc: lastVisible };

    } catch (error) {
        console.error("Error fetching ride history:", error);
        return { rides: [], lastDoc: null };
    }
};

export const subscribeToLocations = (rideId: string, onUpdate: (locations: any[]) => void) => {
    const unsubscribe = db.collection('rides').doc(rideId).collection('locations')
        .onSnapshot((snapshot) => {
            const locations = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            onUpdate(locations);
        });

    return unsubscribe;
};

export const subscribeToAlerts = (rideId: string, onUpdate: (alerts: any[]) => void) => {
    const unsubscribe = db.collection('rides').doc(rideId).collection('alerts')
        .orderBy('timestamp', 'desc')
        .limit(10)
        .onSnapshot((snapshot) => {
            const alerts = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            onUpdate(alerts);
        });

    return unsubscribe;
};

export const subscribeToRide = (rideCode: string, onUpdate: (ride: any) => void) => {
    const unsubscribe = db.collection('rides')
        .where('code', '==', rideCode)
        .onSnapshot((snapshot) => {
            if (!snapshot.empty) {
                const rideDoc = snapshot.docs[0];
                const rideData = rideDoc.data();
                // Return null if ride has ended to trigger cleanup in UI
                if (rideData?.status === 'ended') {
                    onUpdate({ id: rideDoc.id, ...rideData, ended: true });
                } else {
                    // Check for Ride Start
                    if (rideData?.status === 'IN_PROGRESS') {
                        // We need a local state to know if it JUST started, but for now we rely on the UI/Service overlap or just announce.
                        // Better approach: User "Active Ride" screen handles the "Just Started" logic, but let's try here.
                        // Actually, this listener runs on every update. We don't want to spam "Ride Started".
                        // Let's rely on Home.tsx to trigger the start announcement, that's safer.
                    }
                    onUpdate({ id: rideDoc.id, ...rideData });
                }
            } else {
                // Ride not found or deleted
                onUpdate(null);
            }
        });

    return unsubscribe;
};

export const updateUserStats = async (userId: string, distanceToAdd: number, maxSpeed: number, isTop3?: boolean) => {
    const userRef = db.collection('users').doc(userId);

    await db.runTransaction(async (transaction) => {
        const userDoc = await transaction.get(userRef);
        if (!userDoc.exists) return;

        const data = userDoc.data();
        const currentStats = data?.stats || { totalRides: 0, totalDistance: 0, topSpeed: 0, top3Streak: 0 };

        let newStreak = currentStats.top3Streak || 0;
        if (isTop3 !== undefined) {
            newStreak = isTop3 ? newStreak + 1 : 0;
        }

        const todayStr = new Date().toISOString().split('T')[0];
        let dailyTopSpeed = currentStats.dailyTopSpeed || 0;
        let dailyTopSpeedDate = currentStats.dailyTopSpeedDate || '';

        if (dailyTopSpeedDate !== todayStr) {
            dailyTopSpeed = maxSpeed;
            dailyTopSpeedDate = todayStr;
        } else {
            dailyTopSpeed = Math.max(dailyTopSpeed, maxSpeed);
        }

        const newStats = {
            totalRides: currentStats.totalRides || 0,
            totalDistance: (currentStats.totalDistance || 0) + distanceToAdd,
            topSpeed: Math.max(currentStats.topSpeed || 0, maxSpeed),
            top3Streak: newStreak,
            dailyTopSpeed,
            dailyTopSpeedDate
        };

        transaction.update(userRef, { stats: newStats });
    });
};

export const incrementTotalRides = async (userId: string) => {
    const userRef = db.collection('users').doc(userId);
    await userRef.update({
        'stats.totalRides': firebase.firestore.FieldValue.increment(1)
    });
};

export const updateGroupETA = async (rideId: string, etaSeconds: number, trafficStatus: 'OK' | 'HEAVY' | 'SEVERE') => {
    await db.collection('rides').doc(rideId).update({
        groupETA: etaSeconds,
        trafficStatus: trafficStatus,
        lastEtaUpdate: firebase.firestore.FieldValue.serverTimestamp()
    });
};

export const updateRideStatus = async (rideId: string, status: 'WAITING' | 'IN_PROGRESS' | 'COMPLETED') => {
    await db.collection('rides').doc(rideId).update({
        status: status
    });
};

export const saveTripRankStats = async (userId: string, stats: any) => {
    try {
        await db.collection('users').doc(userId).collection('tripHistory').add({
            ...stats,
            timestamp: firebase.firestore.FieldValue.serverTimestamp()
        });
    } catch (error) {
        console.error('Failed to save trip rank stats', error);
    }
};

export const updateRidePerformanceSummary = async (
    rideId: string,
    summary: {
        target_time_sec: number;
        actual_time_sec: number;
        time_saved_sec: number;
        final_rank_tier: 'NONE' | 'BRONZE' | 'SILVER' | 'GOLD';
        final_rank_points: number;
        per_km_splits: any[];
        beat_clock_last_delta_sec: number;
    }
) => {
    await db.collection('rides').doc(rideId).set({
        performance: {
            ...summary,
            updated_at: firebase.firestore.FieldValue.serverTimestamp()
        }
    }, { merge: true });
};

export interface Hazard {
    id: string;
    type: 'POLICE' | 'ACCIDENT' | 'HAZARD' | 'TRAFFIC' | 'SOS' | 'RAIN';
    latitude: number;
    longitude: number;
    reportedBy: string;
    timestamp: any; // Firestore Timestamp
}

export const reportHazard = async (
    rideId: string,
    type: 'POLICE' | 'ACCIDENT' | 'HAZARD' | 'TRAFFIC' | 'SOS' | 'RAIN',
    latitude: number,
    longitude: number,
    userId: string
) => {
    try {
        await db.collection('rides').doc(rideId).collection('hazards').add({
            type,
            latitude,
            longitude,
            reportedBy: userId,
            timestamp: firebase.firestore.FieldValue.serverTimestamp()
        });
        console.log("Hazard Reported:", type);
    } catch (error) {
        console.error("Error reporting hazard:", error);
        throw error;
    }
};

export const subscribeToHazards = (rideId: string, onUpdate: (hazards: Hazard[]) => void) => {
    // We fetch all hazards, but we will filter them in-memory to simulate a TTL.
    // 60 minutes TTL
    const TTL_MS = 60 * 60 * 1000;

    return db.collection('rides').doc(rideId).collection('hazards')
        .orderBy('timestamp', 'desc') // Order by newest first
        .onSnapshot((snapshot) => {
            const now = Date.now();

            // Filter hazards where timestamp is within the last 60 minutes
            const hazards = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            })) as Hazard[];

            const activeHazards = hazards.filter(h => {
                const hazardTime = h.timestamp?.toMillis ? h.timestamp.toMillis() : 0;
                return (now - hazardTime) < TTL_MS;
            });

            // Voice Announce for NEW hazards only
            const latest = activeHazards.length > 0 ? activeHazards[0] : null;
            if (latest) {
                const hazardTime = latest.timestamp?.toMillis ? latest.timestamp.toMillis() : 0;
                // If hazard reported in last 10 seconds, announce it
                if (now - hazardTime < 10000) {
                    voiceService.announceHazard(latest.type);
                }
            }

            onUpdate(activeHazards);
        });
};

export const deleteHazard = async (rideId: string, hazardId: string) => {
    try {
        await db.collection('rides').doc(rideId).collection('hazards').doc(hazardId).delete();
    } catch (error) {
        console.error("Error deleting hazard:", error);
    }
};

export const confirmHelmet = async (rideId: string, userId: string) => {
    const rideRef = db.collection('rides').doc(rideId);
    await db.runTransaction(async (transaction) => {
        const doc = await transaction.get(rideRef);
        if (!doc.exists) return;
        const data = doc.data();
        const participants = data?.participants || [];
        const updated = participants.map((p: any) => {
            if (p.userId === userId) {
                return { ...p, helmetConfirmed: true };
            }
            return p;
        });
        transaction.update(rideRef, { participants: updated });
    });
};

export const rateRide = async (rideId: string, userId: string, rating: number, comment?: string) => {
    try {
        await db.collection('rides').doc(rideId).collection('ratings').doc(userId).set({
            userId,
            rating,
            comment: comment || '',
            timestamp: firebase.firestore.FieldValue.serverTimestamp()
        });
        console.log(`Ride ${rideId} rated ${rating} stars by ${userId}`);
    } catch (error) {
        console.error("Error rating ride:", error);
        throw error;
    }
};
