import React, { createContext, useState, useEffect, useContext, useMemo } from 'react';
import { auth, firestore } from '../firebase/firebaseConfig';
import { doc, onSnapshot } from 'firebase/firestore';
import { updateGlobalLocationConfig } from '../services/LocationService';
import { Logger } from '../services/LoggerService';
import { Telemetry } from '../services/TelemetryService';
import { Region } from '../services/RegionService';

interface Variant {
    name: string;
    weight: number;
    payload: string; // JSON string
}

interface Experiment {
    id: string;
    name: string;
    isActive: boolean;
    variants: Variant[];
}

interface RegionConfig {
    allowedCountries: string[];
    speedUnit: "kmh" | "mph";
    supportedLanguages: string[];
}

interface AnalyticsConfig {
    logLevel: "DEBUG" | "INFO" | "WARN" | "ERROR";
    enableCrashlytics: boolean;
    performanceMonitoring: boolean;
    debugUserIds: string[];
}

interface AppSettings {
    maintenanceMode: boolean;
    registrationsEnabled: boolean;
    gpsUpdateFrequency: number;
    highAccuracyMode: boolean;
    minSupportedVersion: string;
    latestVersion: string;
    updateUrl: string;
    experiments: Experiment[];
    activeVariants: Record<string, Variant>;
    region: RegionConfig;
    analytics: AnalyticsConfig;
}

const defaultSettings: AppSettings = {
    maintenanceMode: false,
    registrationsEnabled: true,
    gpsUpdateFrequency: 5000,
    highAccuracyMode: true,
    minSupportedVersion: "1.0.0",
    latestVersion: "1.0.0",
    updateUrl: "",
    experiments: [],
    activeVariants: {},
    region: {
        allowedCountries: [],
        speedUnit: "kmh",
        supportedLanguages: ["en"]
    },
    analytics: {
        logLevel: "INFO",
        enableCrashlytics: true,
        performanceMonitoring: true,
        debugUserIds: []
    }
};

const SettingsContext = createContext<AppSettings>(defaultSettings);

// Simple deterministic hash function for bucket assignment
const getBucketForUser = (userId: string, experimentId: string): number => {
    const str = userId + experimentId;
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        const char = str.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash; // Convert to 32bit integer
    }
    return Math.abs(hash) % 100; // 0-99
};

export const SettingsProvider = ({ children }: { children: React.ReactNode }) => {
    const [settings, setSettings] = useState<AppSettings>(defaultSettings);
    const [userId, setUserId] = useState(auth.currentUser?.uid || 'anonymous');

    useEffect(() => {
        // Init country detection
        Region.detectCountry();

        // Listen to auth state to re-trigger bucket assignment on login/logout
        const unsubAuth = auth.onAuthStateChanged((user) => {
            setUserId(user?.uid || 'anonymous');
        });

        const handleSnapshotError = (err: any, context: string) => {
            // Permission denied is expected if user is not logged in / rules are strict
            if (err.code === 'permission-denied') {
                Logger.info(`[SettingsContext] Permission denied for ${context} (Expected if not logged in)`);
                return;
            }
            Logger.warn(`[SettingsContext] Error listening to ${context}`, { context }, err);
        };

        // Listen to core config
        const unsubConfig = onSnapshot(
            doc(firestore, 'settings', 'appConfig'), 
            (docSnapshot) => {
                const data = docSnapshot.data();
                if (data) updateSettings({ config: data });
            },
            (err) => handleSnapshotError(err, 'appConfig')
        );

        // Listen to experiments
        const unsubExps = onSnapshot(
            doc(firestore, 'settings', 'experiments'),
            (docSnapshot) => {
                const data = docSnapshot.data();
                if (data) updateSettings({ experiments: data.list || [] });
            },
            (err) => handleSnapshotError(err, 'experiments')
        );

        // Listen to region config
        const unsubRegion = onSnapshot(
            doc(firestore, 'settings', 'regionConfig'),
            (docSnapshot) => {
                const data = docSnapshot.data();
                if (data) updateSettings({ region: data });
            },
            (err) => handleSnapshotError(err, 'regionConfig')
        );

        // Listen to analytics config
        const unsubAnalytics = onSnapshot(
            doc(firestore, 'settings', 'analyticsConfig'),
            (docSnapshot) => {
                const data = docSnapshot.data();
                if (data) updateSettings({ analytics: data });
            },
            (err) => handleSnapshotError(err, 'analyticsConfig')
        );

        return () => {
            unsubAuth();
            unsubConfig();
            unsubExps();
            unsubRegion();
            unsubAnalytics();
        };
    }, [userId]);

    const updateSettings = (updates: { 
        config?: any, 
        experiments?: Experiment[], 
        region?: any, 
        analytics?: any 
    }) => {
        setSettings(prev => {
            const newBase = updates.config ? {
                maintenanceMode: updates.config.maintenanceMode ?? prev.maintenanceMode,
                registrationsEnabled: updates.config.registrationsEnabled ?? prev.registrationsEnabled,
                gpsUpdateFrequency: updates.config.gpsUpdateFrequency ?? prev.gpsUpdateFrequency,
                highAccuracyMode: updates.config.highAccuracyMode ?? prev.highAccuracyMode,
                minSupportedVersion: updates.config.minSupportedVersion ?? prev.minSupportedVersion,
                latestVersion: updates.config.latestVersion ?? prev.latestVersion,
                updateUrl: updates.config.updateUrl ?? prev.updateUrl,
            } : {
                maintenanceMode: prev.maintenanceMode,
                registrationsEnabled: prev.registrationsEnabled,
                gpsUpdateFrequency: prev.gpsUpdateFrequency,
                highAccuracyMode: prev.highAccuracyMode,
                minSupportedVersion: prev.minSupportedVersion,
                latestVersion: prev.latestVersion,
                updateUrl: prev.updateUrl,
            };

            const experiments = updates.experiments || prev.experiments;
            const region = updates.region || prev.region;
            const analytics = updates.analytics || prev.analytics;

            // Sync with services
            if (updates.analytics) {
                Logger.updateConfig({
                    logLevel: updates.analytics.logLevel,
                    debugUserIds: updates.analytics.debugUserIds
                });
                Telemetry.setEnabled(Boolean(updates.analytics.performanceMonitoring));
            }

            if (updates.region) {
                Region.updateConfig({
                    allowedCountries: updates.region.allowedCountries
                });
            }
            
            const activeVariants: Record<string, Variant> = {};

            // Calculate active variants and apply payloads
            experiments.forEach(exp => {
                if (!exp.isActive) return;

                const bucket = getBucketForUser(userId, exp.id);
                let cumulativeWeight = 0;
                for (const variant of exp.variants) {
                    cumulativeWeight += variant.weight;
                    if (bucket < cumulativeWeight) {
                        activeVariants[exp.id] = variant;
                        
                        // Apply payload overrides if any
                        try {
                            const payload = JSON.parse(variant.payload);
                            if (payload.gpsUpdateFrequency) newBase.gpsUpdateFrequency = payload.gpsUpdateFrequency;
                            if (payload.highAccuracyMode !== undefined) newBase.highAccuracyMode = payload.highAccuracyMode;
                        } catch (e) {
                            Logger.warn(`Failed to parse payload for experiment ${exp.id}`, { experimentId: exp.id }, e);
                        }
                        break;
                    }
                }
            });

            // Update Location Service with resolved values
            updateGlobalLocationConfig({
                interval: newBase.gpsUpdateFrequency,
                highAccuracy: newBase.highAccuracyMode
            });

            return {
                ...newBase,
                experiments,
                activeVariants,
                region,
                analytics
            };
        });
    };

    const settingsValue = useMemo(() => settings, [settings]);

    return (
        <SettingsContext.Provider value={settingsValue}>
            {children}
        </SettingsContext.Provider>
    );
};

export const useSettings = () => useContext(SettingsContext);
export const getExperimentVariant = (settings: AppSettings, id: string) => settings.activeVariants[id];
