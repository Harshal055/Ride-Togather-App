import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import * as Battery from 'expo-battery';
import { Platform, Linking } from 'react-native';
import { offlineService, BufferedLocation } from './OfflineService';
import { updateRiderLocation } from './RideService';
import { Logger } from './LoggerService';
import { Telemetry } from './TelemetryService';

const LOCATION_TASK_NAME = 'background-location-task';

// Adaptive tracking intervals (milliseconds)
export const TRACKING_INTERVALS = {
    MOVING_FAST: 1000,      // >40 km/h
    MOVING_NORMAL: 2000,    // 10-40 km/h
    MOVING_SLOW: 5000,      // <10 km/h
    STATIONARY: 30000,      // 0 km/h
    TURN_APPROACHING: 1000  // Near navigation turn
};

// Speed thresholds (m/s)
const SPEED_THRESHOLDS = {
    STATIONARY: 0.5,        // ~1.8 km/h
    SLOW: 2.78,             // ~10 km/h
    NORMAL: 11.11,          // ~40 km/h
};

let currentWatchSubscription: Location.LocationSubscription | null = null;
let currentInterval = TRACKING_INTERVALS.MOVING_NORMAL;
let currentAccuracy = Location.Accuracy.High;
let lastSpeed = 0;

// Battery cache — avoid calling native API every GPS tick
let cachedBatteryLevel: number = 1.0;
let cachedBatteryIsCharging: boolean = false;
let lastBatteryFetchMs: number = 0;
const BATTERY_CACHE_TTL_MS = 60000; // refresh every 60 seconds

const getCachedBatteryInfo = async (): Promise<{ level: number; isCharging: boolean }> => {
    const now = Date.now();
    if (now - lastBatteryFetchMs > BATTERY_CACHE_TTL_MS) {
        try {
            const level = await Battery.getBatteryLevelAsync();
            const state = await Battery.getBatteryStateAsync();
            cachedBatteryLevel = level;
            cachedBatteryIsCharging = state === Battery.BatteryState.CHARGING || state === Battery.BatteryState.FULL;
            lastBatteryFetchMs = now;
        } catch {
            // Keep previous cached value on error
        }
    }
    return { level: cachedBatteryLevel, isCharging: cachedBatteryIsCharging };
};

/**
 * Request foreground location permissions
 */
export const requestLocationPermissions = async () => {
    try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
            Logger.warn('Location permission denied');
            return false;
        }
        return true;
    } catch (error) {
        Logger.error('Foreground location permission request failed', error);
        return false;
    }
};

/**
 * Request background location permissions
 */
export const requestBackgroundPermissions = async () => {
    try {
        const foreground = await Location.getForegroundPermissionsAsync();
        if (foreground.status !== 'granted') {
            const { status: foregroundStatus } = await Location.requestForegroundPermissionsAsync();
            if (foregroundStatus !== 'granted') {
                Logger.warn('Foreground location permission denied before requesting background access');
                return false;
            }
        }

        if (Platform.OS === 'android') {
            const servicesEnabled = await Location.hasServicesEnabledAsync();
            if (!servicesEnabled) {
                Logger.warn('Location services are disabled on device');
                return false;
            }
        }

        const { status } = await Location.requestBackgroundPermissionsAsync();
        if (status !== 'granted') {
            Logger.warn('Background location permission denied');
            return false;
        }

        return true;
    } catch (error) {
        Logger.error('Background location permission request failed', error);
        return false;
    }
};

/**
 * Get current position once
 */
export const getCurrentPosition = async () => {
    return await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
    });
};


let globalMinInterval = 0;
let globalForceHighAccuracy = true;

/**
 * Update global tracking configuration
 */
export const updateGlobalLocationConfig = (config: { interval: number, highAccuracy: boolean }) => {
    globalMinInterval = config.interval;
    globalForceHighAccuracy = config.highAccuracy;
    Logger.info('Global location config updated', {
        interval: globalMinInterval,
        highAccuracy: globalForceHighAccuracy,
    });

    // If we have an active subscription, we might want to restart it to apply changes immediately 
    // but for simplicity, we'll let the adaptive logic pick it up on next cycle or speed change.
};

/**
 * Calculate appropriate tracking interval based on speed
 */
function getIntervalForSpeed(speed: number | null | undefined): number {
    const speedMs = speed || 0;
    // FIX: Initialize with current interval to maintain state, rather than defaulting to FAST
    // This prevents the bug where STATIONARY state (speed=0) would default to FAST because the if-condition failed
    let baseInterval = currentInterval;

    // Implement Hysteresis to prevent frequent switching
    // If we are currently in a faster mode, we need to drop significantly below the threshold to switch down
    // If we are in a slower mode, we switch up immediately when threshold crossed

    if (currentInterval === TRACKING_INTERVALS.STATIONARY) {
        if (speedMs > SPEED_THRESHOLDS.STATIONARY) baseInterval = TRACKING_INTERVALS.MOVING_SLOW;
    } else if (currentInterval === TRACKING_INTERVALS.MOVING_SLOW) {
        if (speedMs < SPEED_THRESHOLDS.STATIONARY * 0.8) baseInterval = TRACKING_INTERVALS.STATIONARY;
        else if (speedMs > SPEED_THRESHOLDS.SLOW) baseInterval = TRACKING_INTERVALS.MOVING_NORMAL;
        else baseInterval = TRACKING_INTERVALS.MOVING_SLOW; // Maintain
    } else if (currentInterval === TRACKING_INTERVALS.MOVING_NORMAL) {
        if (speedMs < SPEED_THRESHOLDS.SLOW * 0.8) baseInterval = TRACKING_INTERVALS.MOVING_SLOW;
        else if (speedMs > SPEED_THRESHOLDS.NORMAL) baseInterval = TRACKING_INTERVALS.MOVING_FAST;
        else baseInterval = TRACKING_INTERVALS.MOVING_NORMAL; // Maintain
    } else {
        // FAST
        if (speedMs < SPEED_THRESHOLDS.NORMAL * 0.8) baseInterval = TRACKING_INTERVALS.MOVING_NORMAL;
    }

    // Safety Fallback for initial state
    if (!currentInterval) {
        if (speedMs < SPEED_THRESHOLDS.STATIONARY) baseInterval = TRACKING_INTERVALS.STATIONARY;
        else if (speedMs < SPEED_THRESHOLDS.SLOW) baseInterval = TRACKING_INTERVALS.MOVING_SLOW;
        else if (speedMs < SPEED_THRESHOLDS.NORMAL) baseInterval = TRACKING_INTERVALS.MOVING_NORMAL;
        else baseInterval = TRACKING_INTERVALS.MOVING_FAST;
    }

    // Respect global minimum interval (e.g. if admin sets 5000ms, we never go faster than that)
    return Math.max(baseInterval, globalMinInterval);
}

/**
 * Watch position with adaptive intervals
 */
// Extended callback to include battery info
type LocationCallback = (location: Location.LocationObject, batteryInfo?: { level: number, isCharging: boolean }) => void;

export const watchPosition = async (
    callback: LocationCallback,
    options?: {
        rideId?: string;
        userId?: string;
        displayName?: string;
        photoURL?: string;
        batteryLevel?: number;
    }
) => {
    // Stop any existing watch
    if (currentWatchSubscription) {
        currentWatchSubscription.remove();
    }

    const startWatch = async (interval: number, accuracy: Location.Accuracy) => {
        return await Location.watchPositionAsync(
            {
                accuracy: accuracy,
                timeInterval: interval,
                distanceInterval: interval === TRACKING_INTERVALS.STATIONARY ? 50 : 0,
            },
            async (location) => {
                // Ignore wildly inaccurate points (>30m) or impossible speeds (>150m/s or ~540km/h) unless it's our first point
                if (lastSpeed > 0 && (location.coords.accuracy && location.coords.accuracy > 40)) {
                    // console.warn('Ignored inaccurate location bump:', location.coords.accuracy);
                    return;
                }
                if (location.coords.speed && location.coords.speed > 150) {
                    return;
                }

                // Fetch Battery — cached, refreshes every 60s to avoid native call per GPS tick
                const { level, isCharging } = await getCachedBatteryInfo();

                // Safety Check (Low Battery) - Async, don't await blocking
                if (options?.rideId && options?.userId) {
                    import('./SafetyService').then(({ checkBatteryStatus }) => {
                        checkBatteryStatus(options.rideId!, options.userId!, level);
                    });
                }

                // Call the callback with extended info
                callback(location, { level, isCharging });

                // Handle offline buffering if options provided
                if (options?.rideId && options?.userId) {
                    const bufferedLocation: BufferedLocation = {
                        rideId: options.rideId,
                        userId: options.userId,
                        latitude: location.coords.latitude,
                        longitude: location.coords.longitude,
                        heading: location.coords.heading || 0,
                        speed: location.coords.speed || 0,
                        timestamp: location.timestamp,
                        displayName: options.displayName,
                        photoURL: options.photoURL,
                        batteryLevel: level,
                        // @ts-ignore
                        isCharging: isCharging
                    };

                    await offlineService.addLocation(bufferedLocation);
                }

                // Adaptive interval adjustment
                const newInterval = getIntervalForSpeed(location.coords.speed);
                if (newInterval !== currentInterval) {
                    // console.log(`Adjusting tracking interval: ${currentInterval}ms -> ${newInterval}ms`);
                    console.log(`Adjusting tracking interval: ${currentInterval}ms -> ${newInterval}ms`);
                    currentInterval = newInterval;


                    // Smart GPS: Lower accuracy when stationary to save battery
                    // BUT obey global high accuracy override
                    const newAccuracy = (globalForceHighAccuracy || newInterval !== TRACKING_INTERVALS.STATIONARY)
                        ? Location.Accuracy.High
                        : Location.Accuracy.Balanced;

                    if (newAccuracy !== currentAccuracy) {
                        console.log(`Smart GPS: Switching accuracy to ${newAccuracy === Location.Accuracy.High ? 'HIGH' : 'BALANCED'} (ForceHigh=${globalForceHighAccuracy})`);
                        currentAccuracy = newAccuracy;
                    }

                    // Restart watch with new interval and accuracy
                    if (currentWatchSubscription) {
                        currentWatchSubscription.remove();
                    }
                    currentWatchSubscription = await startWatch(newInterval, newAccuracy);
                }

                lastSpeed = location.coords.speed || 0;
            }
        );
    };

    currentWatchSubscription = await startWatch(currentInterval, currentAccuracy);
    return currentWatchSubscription;
};

/**
 * Stop watching position
 */
export const stopWatchingPosition = () => {
    if (currentWatchSubscription) {
        currentWatchSubscription.remove();
        currentWatchSubscription = null;
    }
};

/**
 * Start background location tracking
 */
export const startBackgroundLocationTracking = async () => {
    if (await TaskManager.isTaskRegisteredAsync(LOCATION_TASK_NAME)) {
        Logger.info('Background location tracking already active');
        return true;
    }

    const hasPermission = await requestBackgroundPermissions();
    if (!hasPermission) {
        Logger.warn('Cannot start background tracking without permission');
        return false;
    }

    await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
        accuracy: Location.Accuracy.High,
        timeInterval: TRACKING_INTERVALS.MOVING_NORMAL,
        distanceInterval: 0,
        showsBackgroundLocationIndicator: true,
        pausesUpdatesAutomatically: false,
        foregroundService: {
            notificationTitle: 'MotoRide Active',
            notificationBody: 'Tracking your ride in the background',
            notificationColor: '#CCFF00',
        },
    });

    Logger.info('Background location tracking started');
    Telemetry.trackEvent('background_tracking_started');
    return true;
};

export const openLocationSettings = async () => {
    try {
        await Linking.openSettings();
        return true;
    } catch (error) {
        Logger.error('Failed to open app settings', error);
        return false;
    }
};

/**
 * Stop background location tracking
 */
export const stopBackgroundLocationTracking = async () => {
    const isRegistered = await TaskManager.isTaskRegisteredAsync(LOCATION_TASK_NAME);
    if (isRegistered) {
        await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
        Logger.info('Background location tracking stopped');
        Telemetry.trackEvent('background_tracking_stopped');
    }
};

/**
 * Check whether background location tracking task is currently registered.
 */
export const isBackgroundLocationTrackingEnabled = async () => {
    return TaskManager.isTaskRegisteredAsync(LOCATION_TASK_NAME);
};

/**
 * Define background location task
 */
TaskManager.defineTask(LOCATION_TASK_NAME, async ({ data, error }: any) => {
    if (error) {
        Logger.error('Background location error', error);
        return;
    }

    if (data) {
        const { locations } = data;
        // Process background locations
        // console.log('Background location update:', locations);
        // You can add logic here to buffer or process background locations
    }
});

/**
 * Initialize offline service with upload callback
 */
export const initializeOfflineService = async () => {
    await offlineService.initialize(async (locations: BufferedLocation[]) => {
        // Upload buffered locations sequentially with error handling
        // Each batch is already throttled by OfflineService
        for (const loc of locations) {
            try {
                await updateRiderLocation(
                    loc.rideId,
                    loc.userId,
                    loc.latitude,
                    loc.longitude,
                    loc.heading,
                    loc.speed,
                    loc.displayName || 'Rider',
                    loc.photoURL,
                    loc.batteryLevel
                );
            } catch (error) {
                console.error('Failed to upload location:', error);
                throw error; // Rethrow to stop batch processing
            }
        }
    });
};

/**
 * Get current tracking interval
 */
export const getCurrentInterval = () => currentInterval;

/**
 * Get offline queue size
 */
export const getOfflineQueueSize = () => offlineService.getQueueSize();

/**
 * Check if network is online
 */
export const isNetworkOnline = () => offlineService.isNetworkOnline();
