import React, { useEffect, useState, useRef, useMemo, useCallback } from 'react';
import { View, Text, StyleSheet, Pressable, Vibration, TouchableOpacity, Image, Platform, Linking, Animated, ActivityIndicator } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert } from '../utils/Alert';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from '../utils/nativeMaps';
import { useSafeAreaInsets, SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { requestLocationPermissions, watchPosition, initializeOfflineService, getOfflineQueueSize, isNetworkOnline } from '../services/LocationService';
import { updateRiderLocation, subscribeToLocations, subscribeToRide, deleteRide, leaveRide, addRideStop, suggestStop, approveStop, rejectStop, updateUserStats, incrementTotalRides, updateGroupETA, updateRideStatus, clearLocationThrottle, subscribeToAlerts, reportHazard, subscribeToHazards, deleteHazard, RiderStatus, Hazard, recordRideHistory, updateRideRoute, confirmHelmet, updateRidePerformanceSummary } from '../services/RideService';
import { Bike, LogOut, MessageSquare, TriangleAlert, Navigation, MapPin, Locate, Trash2, Fuel, Coffee, Bed, Plus, Check, Users, User, Mic, Calendar } from 'lucide-react-native';
import * as Location from 'expo-location';
import { voiceDropService } from '../services/VoiceDropService';
import { msToKmh, getDistance, isOffRoute, calculateGhostPosition, getRemainingPolyline, formatDistance } from '../utils/geoUtils';
import { decodePolyline, fetchRoute } from '../utils/mapUtils';
import { updateAccelMonitoring, stopCrashDetection, checkBatteryStatus, stopSiren } from '../services/SafetyService';
import QRCode from 'react-native-qrcode-svg';
import { darkMapStyle } from '../utils/mapStyles';
import { Modal } from 'react-native';
import * as Battery from 'expo-battery';
import { LinearGradient } from 'expo-linear-gradient';
import MemberDrawer from '../components/MemberDrawer';
import RiderMarker from '../components/RiderMarker';
import AnimatedRiderMarker from '../components/AnimatedRiderMarker';
import QuickStatusPanel from '../components/QuickStatusPanel';
import NavigationBar from '../components/NavigationBar';
import HazardReportMenu from '../components/HazardReportMenu';
import OfflineBanner from '../components/OfflineBanner';
import { useTheme } from '../context/ThemeContext';
import { useSettings } from '../context/SettingsContext';
import { Logger } from '../services/LoggerService';
import { Telemetry } from '../services/TelemetryService';
import { db } from '../firebase/firebaseConfig';
import { initRollingSpeedState, updateRollingAverageSpeedMps, maybeCreateKmSplits, computeBeatClockDeltaSec, computeFinalTimeSavedSec, computeRank, formatSignedClock } from '../utils/performanceUtils';
import { TermsModal } from '../components/TermsModal';

const CRASH_DETECTION_PREF_KEY = '@safety_crash_detection_enabled';
const RIDE_TERMS_ACCEPTED_KEY = '@ride_terms_accepted_v1';

export default function MapScreen({ navigation, route }: any) {
    const insets = useSafeAreaInsets();
    const tabBarBottom = Math.max(12, insets.bottom + 8);
    const floatingBottomClearance = tabBarBottom + 70 + 12;
    const { user } = useAuth();
    const { theme, colors } = useTheme();
    const settings = useSettings();

    // Map Refs
    const mapRef = useRef<any>(null);

    const styles = useMemo(() => createStyles(colors), [colors]);
    const mapBackgroundColor = theme === 'dark' ? '#242f3e' : '#FFFFFF';
    const mapStyle = theme === 'dark' ? darkMapStyle : undefined;
    const mapThemeKey = theme === 'dark' ? 'dark' : 'light';

    const [location, setLocation] = useState<Location.LocationObject | null>(null);
    const [speed, setSpeed] = useState(0);

    // Session Stats Refs
    const sessionDistanceRef = useRef(0);
    const sessionMaxSpeedRef = useRef(0);
    const performanceRef = useRef({
        startMs: 0,
        targetSec: 0,
        totalDistanceM: 0,
        lastLat: null as number | null,
        lastLng: null as number | null,
        rolling: initRollingSpeedState(15000),
        splits: [] as any[],
        splitStartMs: 0,
        lastSplitKmIndex: 0,
        lastBeatDeltaSec: 0,
    });
    const [beatClockDeltaSec, setBeatClockDeltaSec] = useState(0);

    // Ride State
    const [rideCode, setRideCode] = useState<string | null>(null);
    const [rideId, setRideId] = useState<string | null>(null);
    const [riderLocations, setRiderLocations] = useState<any[]>([]);
    const [participants, setParticipants] = useState<any[]>([]);
    const [destination, setDestination] = useState<any>(null);
    const [routeCoordinates, setRouteCoordinates] = useState<any[]>([]); // {lat, lng} objects
    const [stops, setStops] = useState<any[]>([]);
    const [participantCount, setParticipantCount] = useState(1);
    const [isHost, setIsHost] = useState(false);
    const [rideStatus, setRideStatus] = useState<'WAITING' | 'IN_PROGRESS'>('WAITING');
    const [startingRide, setStartingRide] = useState(false);
    const [isUserOffRoute, setIsUserOffRoute] = useState(false);
    const [groupETA, setGroupETA] = useState<number | null>(null);
    const [trafficStatus, setTrafficStatus] = useState<'OK' | 'HEAVY' | 'SEVERE'>('OK');
    const [rideMode, setRideMode] = useState<string>('CAR');
    const [rideName, setRideName] = useState<string>('');

    // Pre-Ride Modals & State
    const [showScheduleModal, setShowScheduleModal] = useState(false);
    const [scheduledTime, setScheduledTime] = useState<string | null>(null);
    const [showWeatherModal, setShowWeatherModal] = useState(false);
    const [showRideTermsModal, setShowRideTermsModal] = useState(false);
    const [rideTermsAccepted, setRideTermsAccepted] = useState(false);
    const [selectedRouteIndex, setSelectedRouteIndex] = useState(0);
    const [memberRoutes, setMemberRoutes] = useState<{ [userId: string]: { coordinates: any[], distance: number, duration: number } }>({});

    // UI State
    const [safetyAlert, setSafetyAlert] = useState<{ type: string, user: string } | null>(null);
    const [activeAlerts, setActiveAlerts] = useState<any[]>([]);
    const [suggestions, setSuggestions] = useState<any[]>([]);
    const [pendingApproval, setPendingApproval] = useState<any>(null);
    const [followingUser, setFollowingUser] = useState(true);
    const [currentStatus, setCurrentStatus] = useState<RiderStatus>('NORMAL');
    const [currentStepIndex, setCurrentStepIndex] = useState(0);
    const [showQR, setShowQR] = useState(false);
    const [showMemberDrawer, setShowMemberDrawer] = useState(false);
    const [offlineQueueSize, setOfflineQueueSize] = useState(0);
    const [isOnline, setIsOnline] = useState(true);
    const [uiExpanded, setUiExpanded] = useState(false);
    // Hazard State
    const [hazards, setHazards] = useState<Hazard[]>([]);
    const [showReportMenu, setShowReportMenu] = useState(false);
    const [crashDetectionEnabled, setCrashDetectionEnabled] = useState(true);

    // Timer State
    const [rideDuration, setRideDuration] = useState(0);
    const routeStartTimeRef = useRef<number | null>(null);
    const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);


    const batteryLevelRef = useRef<number | undefined>(undefined);
    const lastCameraUpdateRef = useRef<number>(0);
    const lastLocationTelemetryRef = useRef<number>(0);
    const lastRouteCheckRef = useRef<number>(0);
    const lastHazardCheckRef = useRef<number>(0);
    const rerouteInFlightRef = useRef(false);
    const hasZoomedToDestinationRef = useRef<boolean>(false);
    const userInteractedRef = useRef<boolean>(false);

    const followingUserRef = useRef(followingUser);
    const destinationRef = useRef(destination);
    const riderLocationsRef = useRef(riderLocations);

    // Crash Detection Refs
    const speedRef = useRef(0);
    const locationRef = useRef<Location.LocationObject | null>(null);
    const lastCrashTimeRef = useRef(0);

    useEffect(() => { followingUserRef.current = followingUser; }, [followingUser]);
    // Voice Drop Ref
    const isRecordingVoiceRef = useRef(false);

    useEffect(() => { destinationRef.current = destination; }, [destination]);
    useEffect(() => { riderLocationsRef.current = riderLocations; }, [riderLocations]);

    useEffect(() => {
        let mounted = true;
        (async () => {
            try {
                const crashPref = await AsyncStorage.getItem(CRASH_DETECTION_PREF_KEY);
                if (mounted && crashPref !== null) {
                    setCrashDetectionEnabled(crashPref === 'true');
                }
                const termsPref = await AsyncStorage.getItem(RIDE_TERMS_ACCEPTED_KEY);
                if (mounted && termsPref === 'true') {
                    setRideTermsAccepted(true);
                }
            } catch {
                // Keep default enabled on read failure.
            }
        })();
        return () => { mounted = false; };
    }, []);

    // Initialize Voice Drop Listener
    useEffect(() => {
        if (rideId && user) {
            voiceDropService.subscribeToVoiceDrops(rideId, user.id, (drop) => {
                // Optional: show a small toast saying "Playing voice from {drop.senderName}"
            });
            return () => voiceDropService.cleanup();
        }
    }, [rideId, user]);

    const pulseAnim = useRef(new Animated.Value(1)).current;

    useEffect(() => {
        if (rideStatus === 'WAITING' && isHost) {
            Animated.loop(
                Animated.sequence([
                    Animated.timing(pulseAnim, { toValue: 1.05, duration: 800, useNativeDriver: true }),
                    Animated.timing(pulseAnim, { toValue: 1, duration: 800, useNativeDriver: true })
                ])
            ).start();
        } else {
            pulseAnim.setValue(1);
        }
    }, [rideStatus, isHost]);

    useEffect(() => {
        // Keep ride screen focused when ride starts.
        if (rideStatus === 'IN_PROGRESS') {
            setUiExpanded(false);
        }
    }, [rideStatus]);

    // Network Check
    useEffect(() => {
        fetch('https://google.com').then((res) => {
            if (res.ok) Logger.debug('Network reachability check passed');
        }).catch(e => {
            Logger.warn('Network reachability check failed', undefined, e);
            Alert.alert("Connectivity Error", "Your device appears to be OFFLINE. The map cannot load tiles.");
        });
    }, []);

    useEffect(() => {
        Telemetry.trackEvent('ride_status_changed', { rideStatus, rideId: rideId || undefined });
    }, [rideStatus, rideId]);

    // Derived GeoJSON for Route
    const routeGeoJSON = useMemo(() => {
        if (!routeCoordinates || routeCoordinates.length === 0) return null;
        return {
            type: 'Feature' as const,
            geometry: {
                type: 'LineString' as const,
                coordinates: routeCoordinates.map(c => [c.longitude, c.latitude])
            },
            properties: {}
        };
    }, [routeCoordinates]);


    // Initialize offline service
    useEffect(() => {
        initializeOfflineService();
        const interval = setInterval(() => {
            setOfflineQueueSize(getOfflineQueueSize());
            setIsOnline(isNetworkOnline());
        }, 5000);
        return () => clearInterval(interval);
    }, []);

    // Check for rideCode
    useEffect(() => {
        if (route.params?.rideCode) {
            setRideCode(route.params.rideCode);
            if (route.params?.rideId) setRideId(route.params.rideId);
            if (route.params?.isLeader) setIsHost(true);
            if (route.params?.autoShowQR) setShowQR(true);

            // INSTANT ROUTE RENDER (From Creation Data)
            if (route.params?.initialDestination) {
                Logger.info('Home loading initial destination from route params');
                const initDest = route.params.initialDestination;
                setDestination(initDest);
                if (initDest.routePolyline) {
                    const coords = decodePolyline(initDest.routePolyline);
                    setRouteCoordinates(coords);
                }
            }
        }
    }, [route.params?.rideCode, route.params?.isLeader]);

    // 1. Subscribe to Ride Meta
    useEffect(() => {
        if (!rideCode) return;

        const unsubRide = subscribeToRide(rideCode, (ride) => {
            if (!ride) {
                setRideCode(null); setRideId(null); setRiderLocations([]); setDestination(null); setRouteCoordinates([]); setIsHost(false); setParticipants([]);
                return;
            }
            if (ride.ended && ride.hostId !== user?.id) {
                // handle ended
                Alert.alert('Ride Ended', 'The host has ended this ride.', [
                    {
                        text: 'OK', onPress: () => {
                            setRideCode(null); setRideId(null); setRiderLocations([]); setDestination(null); setRouteCoordinates([]); setIsHost(false); setParticipants([]);
                            navigation.setParams({ rideCode: null });
                            navigation.navigate('MainTabs'); // Force exit to MainTabs
                        }
                    }
                ]);
                return;
                return;
            }

            setRideId(ride.id);
            setIsHost(Boolean(user?.id && ride.hostId === user.id));
            if (ride.status) {
                setRideStatus(ride.status);
                // Start timer if IN_PROGRESS
                if (ride.status === 'IN_PROGRESS' && !timerIntervalRef.current) {
                    routeStartTimeRef.current = Date.now();
                    timerIntervalRef.current = setInterval(() => {
                        setRideDuration(prev => prev + 1);
                    }, 1000);
                    const perfStart = Date.now();
                    performanceRef.current.startMs = perfStart;
                    performanceRef.current.splitStartMs = perfStart;
                    performanceRef.current.targetSec = ride?.destination?.duration || destination?.duration || 0;
                    performanceRef.current.totalDistanceM = 0;
                    performanceRef.current.lastLat = null;
                    performanceRef.current.lastLng = null;
                    performanceRef.current.rolling = initRollingSpeedState(15000);
                    performanceRef.current.splits = [];
                    performanceRef.current.lastSplitKmIndex = 0;
                    performanceRef.current.lastBeatDeltaSec = 0;
                    setBeatClockDeltaSec(0);

                    // Announce Start
                    import('../services/VoiceService').then(({ voiceService }) => {
                        voiceService.announceRideStart();
                    });
                } else if (ride.status !== 'IN_PROGRESS' && timerIntervalRef.current) {
                    clearInterval(timerIntervalRef.current);
                    timerIntervalRef.current = null;
                }
            }
            if (ride.vehicleType) setRideMode(ride.vehicleType);
            if (ride.name) setRideName(ride.name);
            if (ride.groupETA) setGroupETA(ride.groupETA);
            if (ride.trafficStatus) setTrafficStatus(ride.trafficStatus);
            if (ride.participants) {
                setParticipants(ride.participants);
                setParticipantCount(ride.participants.length);
            }
            if (ride.destination) setDestination(ride.destination);

            if (ride.suggestions) {
                if (ride.hostId === user?.id) {
                    const newSuggestions = ride.suggestions.filter((s: any) =>
                        !suggestions.some(existing => existing.id === s.id)
                    );
                    if (newSuggestions.length > 0) setPendingApproval(newSuggestions[0]);
                }
                setSuggestions(ride.suggestions);
            } else {
                setSuggestions([]);
            }

            if (ride.routePolyline) {
                const coords = decodePolyline(ride.routePolyline);
                setRouteCoordinates(coords);
                hasZoomedToDestinationRef.current = false;
            }
        });
        return () => unsubRide();
    }, [rideCode, user?.id]);

    // Zoom to route
    useEffect(() => {
        if (destination && routeCoordinates.length > 0 && location && !hasZoomedToDestinationRef.current && mapRef.current) {
            hasZoomedToDestinationRef.current = true;

            // Calculate bounds (simplified for RN Maps)
            // Just fit to route coordinates + current location
            const coords = [
                ...routeCoordinates,
                { latitude: location.coords.latitude, longitude: location.coords.longitude }
            ];

            mapRef.current.fitToCoordinates(coords, {
                edgePadding: { top: 50, right: 50, bottom: 50, left: 50 },
                animated: true
            });

            setFollowingUser(false);
            userInteractedRef.current = false;
        }
    }, [destination, routeCoordinates, location]);

    // Auto-fetch route from OSRM if destination exists but no polyline
    useEffect(() => {
        if (!destination || !location || routeCoordinates.length > 0) return;
        if (!destination.latitude || !destination.longitude) return;

        // MASTER ROUTE LOGIC: Participants wait for Host to provide the route via Firestore
        if (!isHost && rideId) {
            Logger.debug('[Route] Participant waiting for Host Master Route', { rideId });
            return;
        }

        const startLoc = { latitude: location.coords.latitude, longitude: location.coords.longitude };
        const destLoc = { latitude: destination.latitude, longitude: destination.longitude };

        Logger.info('[Route] Fetching OSRM route', { rideMode, rideId });
        Telemetry.startSpan('route_initial_fetch', { rideMode, rideId: rideId || undefined });
        fetchRoute(startLoc, destLoc, (rideMode as any) || 'CAR')
            .then((result: any) => {
                if (result && result.coordinates && result.coordinates.length > 0) {
                    Logger.info('[Route] Initial route fetched', { points: result.coordinates.length });
                    Telemetry.endSpan('route_initial_fetch', { status: 'success', points: result.coordinates.length });
                    setRouteCoordinates(result.coordinates);
                    // Also update destination with distance/duration/steps if available
                    if (result.distance || result.duration || result.steps) {
                        setDestination((prev: any) => ({
                            ...prev,
                            distance: result.distance,
                            duration: result.duration,
                            steps: result.steps,
                            routePolyline: result.polyline,
                        }));

                        // PUSH MASTER ROUTE TO FIRESTORE
                        if (isHost && rideId) {
                            updateRideRoute(rideId, {
                                routePolyline: result.polyline,
                                distance: result.distance,
                                duration: result.duration,
                                steps: result.steps
                            }).catch(e => Logger.error('[Route] Failed to push Master Route', e, { rideId }));
                        }
                    }
                } else {
                    Logger.warn('[Route] No route found from OSRM', { error: result?.error || 'unknown' });
                    Telemetry.endSpan('route_initial_fetch', { status: 'no_route' });
                }
            })
            .catch((err: any) => {
                Logger.warn('[Route] OSRM fetch error', undefined, err);
                Telemetry.endSpan('route_initial_fetch', { status: 'error' });
            });
    }, [destination, location, routeCoordinates.length, rideMode, isHost, rideId]);

    // 2. Subscribe to Rider Locations & Alerts
    useEffect(() => {
        if (!rideId) return;
        const unsubLocs = subscribeToLocations(rideId, (locs) => setRiderLocations(locs));

        // Subscribe to Safety Alerts
        const unsubAlerts = subscribeToAlerts(rideId, (alerts) => {
            // Filter for active alerts (e.g. last 5 mins)
            const active = alerts.filter(a => {
                const time = a.timestamp?.toMillis ? a.timestamp.toMillis() : (new Date(a.timestamp).getTime());
                return (Date.now() - time) < 5 * 60 * 1000; // 5 mins
            });

            // Keep only the latest alert per user
            const latestUserAlerts = new Map();
            active.forEach(a => {
                if (!latestUserAlerts.has(a.userId)) latestUserAlerts.set(a.userId, a);
            });
            const validActiveAlerts = Array.from(latestUserAlerts.values()).filter(a => a.type !== 'OK');

            setActiveAlerts(validActiveAlerts); // New State

            if (alerts.length > 0) {
                const latest = alerts[0];
                // Only show banner for VERY recent alerts (within last 30s)
                const now = Date.now();
                const alertTime = latest.timestamp?.toMillis ? latest.timestamp.toMillis() : (new Date(latest.timestamp).getTime());

                if (now - alertTime < 30000) {
                    if (latest.type === 'OK') {
                        setSafetyAlert(null);
                    } else {
                        const user = participants.find(p => p.userId === latest.userId);
                        const name = user?.displayName || 'A Rider';

                        let msg = '';
                        if (latest.type === 'CRITICALLY_LOW_BATTERY') msg = `${name} has CRITICAL BATTERY!`;
                        else if (latest.type === 'LOW_BATTERY') msg = `${name} has Low Battery.`;
                        else if (latest.type === 'SOS') msg = `${name} sent SOS!`;
                        else if (latest.type === 'CRASH') msg = `${name} CRASH DETECTED!`;

                        if (msg) {
                            // Deduplicate vibration
                            setSafetyAlert(prev => {
                                if (prev?.type !== latest.type) Vibration.vibrate([0, 500, 200, 500]);
                                return { type: latest.type, user: msg };
                            });
                        }
                    }
                }
            } else {
                setSafetyAlert(null);
            }
        });

        // Subscribe to Hazards
        const unsubHazards = subscribeToHazards(rideId, (data) => setHazards(data));

        return () => { unsubLocs(); unsubAlerts(); unsubHazards(); };
    }, [rideId, participants]);

    useEffect(() => { setParticipantCount(riderLocations.length + 1); }, [riderLocations]);

    // 3. My Location & Safety (Accidents)
    // Removed old startCrashDetection effect
    useEffect(() => {
        const updateBattery = async () => {
            const level = await Battery.getBatteryLevelAsync();
            batteryLevelRef.current = Math.round(level * 100);
            if (level < 0.20) checkBatteryStatus(rideId || rideCode || '', user?.id || 'unknown');
        };
        updateBattery();
        const batInterval = setInterval(updateBattery, 60000);
        return () => { stopCrashDetection(); clearInterval(batInterval); };
    }, [rideCode, rideId]);

    // Handle Speed changes and Pass to SafetyService
    useEffect(() => {
        if (!rideCode) return;
        if (!crashDetectionEnabled || settings.analytics.enableCrashlytics === false) {
            stopCrashDetection();
            return;
        }
        updateAccelMonitoring(speed, () => {
            const now = Date.now();
            // Debounce: 10 seconds
            if (now - lastCrashTimeRef.current < 10000) return;
            lastCrashTimeRef.current = now;
            navigation.navigate('SOS', { rideCode, rideId, location: locationRef.current?.coords, autoTrigger: true });
        });
    }, [speed, rideCode, rideId, crashDetectionEnabled, settings.analytics.enableCrashlytics]);

    // 4. Position Watching
    useEffect(() => {
        let isActive = true;
        let sub: any = null;

        (async () => {
            const hasPerm = await requestLocationPermissions();
            if (!isActive) return;
            if (!hasPerm) { Alert.alert("Permission Error", "Location permission required."); return; }


            sub = await watchPosition((loc) => {
                if (!isActive) return;
                setLocation(loc);
                locationRef.current = loc;
                const s = msToKmh(loc.coords.speed);
                setSpeed(s);
                speedRef.current = s;
                sessionMaxSpeedRef.current = Math.max(sessionMaxSpeedRef.current, s);

                if (rideStatus === 'IN_PROGRESS') {
                    const perf = performanceRef.current;
                    const nowMs = Date.now();
                    const rollingMps = updateRollingAverageSpeedMps(perf.rolling, nowMs, loc.coords.speed || 0);

                    if (perf.lastLat !== null && perf.lastLng !== null) {
                        const segmentMeters = getDistance(perf.lastLat, perf.lastLng, loc.coords.latitude, loc.coords.longitude);
                        perf.totalDistanceM += Math.max(0, segmentMeters);
                        sessionDistanceRef.current = perf.totalDistanceM / 1000;

                        const splitResult = maybeCreateKmSplits(
                            perf.totalDistanceM,
                            nowMs,
                            perf.splitStartMs,
                            perf.lastSplitKmIndex,
                            rollingMps
                        );
                        if (splitResult.created.length > 0) {
                            perf.splits.push(...splitResult.created);
                        }
                        perf.splitStartMs = splitResult.nextSplitStartMs;
                        perf.lastSplitKmIndex = splitResult.nextKmIndex;
                    }

                    perf.lastLat = loc.coords.latitude;
                    perf.lastLng = loc.coords.longitude;

                    const totalRouteDistance = destinationRef.current?.distance || 0;
                    if (perf.startMs > 0 && totalRouteDistance > 0) {
                        const elapsedSec = Math.max(0, (nowMs - perf.startMs) / 1000);
                        const remainingM = Math.max(0, totalRouteDistance - perf.totalDistanceM);
                        const targetSec = perf.targetSec || destinationRef.current?.duration || 0;
                        const deltaSec = computeBeatClockDeltaSec(targetSec, elapsedSec, remainingM, rollingMps);
                        perf.lastBeatDeltaSec = deltaSec;
                        setBeatClockDeltaSec(deltaSec);
                    }
                }

                if (rideId && user?.id) {
                    updateRiderLocation(
                        rideId, user.id, loc.coords.latitude, loc.coords.longitude, loc.coords.heading || 0, loc.coords.speed || 0,
                        user.fullName || user.displayName || user.username || 'Rider', user.photoURL, batteryLevelRef.current ?? undefined, undefined, currentStatus
                    );

                    const nowTs = Date.now();
                    if (nowTs - lastLocationTelemetryRef.current > 15000) {
                        lastLocationTelemetryRef.current = nowTs;
                        Telemetry.trackEvent('map_location_published', {
                            rideId,
                            speedKmh: Math.round(s),
                            followingUser: followingUserRef.current,
                        });
                    }
                }

                const now = Date.now();
                const timeSinceLastCamera = now - lastCameraUpdateRef.current;
                const speedKmh = msToKmh(loc.coords.speed || 0);

                if (followingUserRef.current && mapRef.current && timeSinceLastCamera >= (speedKmh > 30 ? 800 : 1000) && !userInteractedRef.current) {
                    lastCameraUpdateRef.current = now;

                    let targetZoom = 15;

                    if (destinationRef.current) {
                        // Dynamic Zoom logic based on speed (Simplified)
                        targetZoom = 18 - (Math.min(speedKmh / 100, 1) * 3);
                    }

                    mapRef.current.animateCamera({
                        center: { latitude: loc.coords.latitude, longitude: loc.coords.longitude },
                        heading: loc.coords.heading || 0,
                        pitch: destinationRef.current ? 45 : 0,
                        zoom: targetZoom,
                    }, { duration: 1000 });
                }

                // Turn Logic
                if (destination && destination.steps && destination.steps[currentStepIndex]) {
                    const step = destination.steps[currentStepIndex];
                    const distToEnd = getDistance(loc.coords.latitude, loc.coords.longitude, step.end_location.lat, step.end_location.lng);
                    if (distToEnd < 40 && currentStepIndex < destination.steps.length - 1) {
                        setCurrentStepIndex(prev => prev + 1);
                        Vibration.vibrate(200);
                    }
                }

            });
        })();
        return () => { isActive = false; if (sub) sub.remove(); };
    }, [rideId]);

    // Arrival & Alerts
    const [hasArrived, setHasArrived] = useState(false);
    useEffect(() => {
        if (!location || !rideCode) return;
        const userLoc = { latitude: location.coords.latitude, longitude: location.coords.longitude };
        const now = Date.now();

        if (now - lastRouteCheckRef.current < 5000) {
            return;
        }
        lastRouteCheckRef.current = now;

        if (destination) {
            const distToDest = getDistance(userLoc.latitude, userLoc.longitude, destination.latitude, destination.longitude);
            if (distToDest < 60 && !hasArrived) {
                setHasArrived(true);
                Vibration.vibrate([0, 500, 200, 500]);
            }

            if (routeCoordinates.length > 5 && !hasArrived && speedRef.current >= 8) {
                const isOff = isOffRoute(userLoc, routeCoordinates, 50);
                if (isOff) {
                    if (!isUserOffRoute) {
                        setIsUserOffRoute(true);
                        setSafetyAlert({ type: 'OFF_ROUTE', user: ' You are OFF ROUTE!' });
                        Vibration.vibrate([200, 200, 200]);
                    }
                } else if (isUserOffRoute) {
                    setIsUserOffRoute(false);
                    setSafetyAlert(null);
                }
            }

            // Hazard Proximity Check
            if (hazards.length > 0 && now - lastHazardCheckRef.current >= 5000) {
                lastHazardCheckRef.current = now;
                const nearestHazard = hazards.find(h => {
                    if (h.reportedBy === user?.id) return false;
                    return getDistance(userLoc.latitude, userLoc.longitude, h.latitude, h.longitude) < 800;
                });

                if (nearestHazard) {
                    const dist = getDistance(userLoc.latitude, userLoc.longitude, nearestHazard.latitude, nearestHazard.longitude);
                    // Only overwrite if no alert or different alert
                    if (safetyAlert?.type !== 'HAZARD_NEAR') {
                        setSafetyAlert({ type: 'HAZARD_NEAR', user: `⚠️ ${nearestHazard.type} AHEAD (${Math.round(dist)}m)` });
                        Vibration.vibrate(500);
                    }
                } else if (safetyAlert?.type === 'HAZARD_NEAR') {
                    setSafetyAlert(null);
                }
            }
        }
    }, [location, routeCoordinates, destination, hazards]);

    // Auto-reroute when off-route for 30 seconds
    const offRouteTimerRef = useRef<NodeJS.Timeout | null>(null);
    useEffect(() => {
        if (isUserOffRoute && destination && location && routeCoordinates.length > 0 && speedRef.current >= 8) {
            if (!offRouteTimerRef.current) {
                offRouteTimerRef.current = setTimeout(async () => {
                    if (rerouteInFlightRef.current) {
                        offRouteTimerRef.current = null;
                        return;
                    }

                    rerouteInFlightRef.current = true;
                    Logger.info('[Route] Off-route for 30s, re-routing');
                    Telemetry.startSpan('route_reroute', { rideId: rideId || undefined });

                    // ONLY HOST SHOULD RE-ROUTE (Or Solo Rider)
                    if (!isHost && rideId) {
                        Logger.debug('[Route] Participant off-route. Waiting to return to Master Route', { rideId });
                        setSafetyAlert({ type: 'OFF_ROUTE', user: 'You are off the group route!' });
                        Telemetry.endSpan('route_reroute', { status: 'participant_waiting' });
                        offRouteTimerRef.current = null;
                        return;
                    }

                    try {
                        const startLoc = { latitude: location.coords.latitude, longitude: location.coords.longitude };
                        const destLoc = { latitude: destination.latitude, longitude: destination.longitude };
                        const result = await fetchRoute(startLoc, destLoc, (rideMode as any) || 'CAR');
                        if (result && result.coordinates && result.coordinates.length > 0) {
                            setRouteCoordinates(result.coordinates);
                            setIsUserOffRoute(false);
                            setSafetyAlert(null);
                            Logger.info('[Route] Re-routed', { points: result.coordinates.length });
                            Telemetry.endSpan('route_reroute', { status: 'success', points: result.coordinates.length });

                            // PUSH MASTER ROUTE TO FIRESTORE
                            if (isHost && rideId) {
                                updateRideRoute(rideId, {
                                    routePolyline: result.polyline,
                                    distance: result.distance,
                                    duration: result.duration,
                                    steps: result.steps
                                }).catch(e => Logger.error('[Route] Failed to push Re-route', e, { rideId }));
                            }
                        }
                    } catch (err) {
                        Logger.warn('[Route] Re-route failed', undefined, err);
                        Telemetry.endSpan('route_reroute', { status: 'error' });
                    }
                    rerouteInFlightRef.current = false;
                    offRouteTimerRef.current = null;
                }, 30000);
            }
        } else {
            if (offRouteTimerRef.current) {
                clearTimeout(offRouteTimerRef.current);
                offRouteTimerRef.current = null;
            }
            rerouteInFlightRef.current = false;
        }
        return () => {
            if (offRouteTimerRef.current) {
                clearTimeout(offRouteTimerRef.current);
                offRouteTimerRef.current = null;
            }
            rerouteInFlightRef.current = false;
        };
    }, [isUserOffRoute, destination, location, rideMode, isHost, rideId]);

    // Actions
    const handleStatusUpdate = async (status: string) => {
        // @ts-ignore
        const newStatus = status as RiderStatus;
        setCurrentStatus(newStatus);
        if (rideId && user && location) {
            updateRiderLocation(rideId, user.id, location.coords.latitude, location.coords.longitude, location.coords.heading || 0, location.coords.speed || 0,
                user.displayName || 'Rider', user.photoURL, batteryLevelRef.current, undefined, newStatus);
        }
    };

    const handleLeaveRide = async () => {
        // Logic to leave/delete ride and nav back
        Alert.alert(isHost ? "End Group Ride?" : "Leave Ride?", isHost ? "Disband group?" : "Leave?", [
            { text: "Cancel", style: "cancel" },
            {
                text: isHost ? "End" : "Leave", style: 'destructive', onPress: async () => {
                    if (!rideId || !user) return;
                    try {
                        const perf = performanceRef.current;
                        const actualTimeSec = perf.startMs > 0 ? Math.max(0, Math.round((Date.now() - perf.startMs) / 1000)) : Math.round(rideDuration || 0);
                        const targetTimeSec = Math.max(0, Math.round(perf.targetSec || destinationRef.current?.duration || destination?.duration || 0));
                        const timeSavedSec = computeFinalTimeSavedSec(targetTimeSec, actualTimeSec);
                        const rank = computeRank(timeSavedSec);

                        await updateRidePerformanceSummary(rideId, {
                            target_time_sec: targetTimeSec,
                            actual_time_sec: actualTimeSec,
                            time_saved_sec: timeSavedSec,
                            final_rank_tier: rank.tier,
                            final_rank_points: rank.points,
                            per_km_splits: perf.splits,
                            beat_clock_last_delta_sec: Number.isFinite(perf.lastBeatDeltaSec) ? perf.lastBeatDeltaSec : 0
                        });

                        await updateUserStats(user.id, sessionDistanceRef.current, sessionMaxSpeedRef.current);
                        if (isHost) await deleteRide(rideId);
                        else await leaveRide(rideId, user.id);
                        clearLocationThrottle(rideId, user.id);
                        setRideCode(null); setRideId(null); navigation.setParams({ rideCode: null });
                        navigation.goBack();
                    } catch (e) { Logger.error('Failed to leave ride', e); }
                }
            }
        ]);
    };

    const handleRecenter = () => {
        setFollowingUser(true);
        userInteractedRef.current = false;
        if (location && mapRef.current) {
            mapRef.current.animateToRegion({
                latitude: location.coords.latitude,
                longitude: location.coords.longitude,
                latitudeDelta: 0.01,
                longitudeDelta: 0.01,
            }, 500);
        }
    };

    // Real-Time Route Tab Switching
    useEffect(() => {
        if (!destination) return;
        if (destination.alternatives && destination.alternatives.length > selectedRouteIndex) {
            const alt = destination.alternatives[selectedRouteIndex];
            if (alt && alt.polyline) {
                const coords = decodePolyline(alt.polyline);
                setRouteCoordinates(coords);
                hasZoomedToDestinationRef.current = false; // Trigger re-zoom slightly if needed
            }
        } else if (destination.routePolyline && selectedRouteIndex === 0) {
            // Fallback to original
            const coords = decodePolyline(destination.routePolyline);
            setRouteCoordinates(coords);
        }
    }, [selectedRouteIndex, destination]);

    // Fetch personalized join routes for each member in WAITING mode
    useEffect(() => {
        if (rideStatus !== 'WAITING' || !destination) return;

        riderLocations.forEach(async (rider) => {
            if (rider.userId === 'ME' || rider.userId === user?.id) return;

            // Skip if already fetched to avoid spamming OSRM for minor movements
            if (memberRoutes[rider.userId]) return;

            try {
                const startLoc = { latitude: rider.latitude, longitude: rider.longitude };
                const destLoc = { latitude: destination.latitude, longitude: destination.longitude };

                // Only fetch if they're far from destination (e.g., > 100 meters)
                const distToDest = getDistance(startLoc.latitude, startLoc.longitude, destLoc.latitude, destLoc.longitude);
                if (distToDest < 100) return;

                const route = await fetchRoute(startLoc, destLoc, 'CAR');
                if (route && !route.error && route.coordinates) {
                    setMemberRoutes(prev => ({
                        ...prev,
                        [rider.userId]: {
                            coordinates: route.coordinates,
                            distance: route.distance,
                            duration: route.duration
                        }
                    }));
                }
            } catch (e) {
                Logger.warn('Failed to fetch member route', undefined, e);
            }
        });
    }, [riderLocations, rideStatus, destination, user?.id]);

    // Handle Returned Location (from LocationPicker/Search)
    useEffect(() => {
        if (route.params?.selectedLocation && route.params?.action) {
            const { selectedLocation, action } = route.params;

            if (action === 'ADD_STOP') {
                if (isHost) {
                    addRideStop(rideId!, 'REST', selectedLocation.latitude, selectedLocation.longitude, selectedLocation.name || selectedLocation.address);
                    Alert.alert("Stop Added", `${selectedLocation.name || 'Location'} added to route.`);
                } else {
                    suggestStop(rideId!, 'REST', selectedLocation.latitude, selectedLocation.longitude, user!.id, user!.displayName || '');
                    Alert.alert("Suggestion Sent", "Host needs to approve your stop.");
                }
            }

            // Clear params to avoid duplicate actions
            navigation.setParams({ selectedLocation: undefined, action: undefined });
        }
    }, [route.params?.selectedLocation, route.params?.action]);

    const handleAddStop = () => {
        if (!rideId) return;
        Alert.alert("Action", "Add/Suggest Stop", [
            {
                text: "Search", onPress: () => navigation.navigate('LocationPicker', {
                    finalScreen: 'MapScreen',
                    action: 'ADD_STOP'
                })
            },
            { text: "Cancel", style: "cancel" }
        ]);
    };

    const handleReport = async (type: 'POLICE' | 'ACCIDENT' | 'HAZARD') => {
        if (!location || !rideId || !user) return;
        setShowReportMenu(false);
        try {
            await reportHazard(rideId, type, location.coords.latitude, location.coords.longitude, user.id);
            Vibration.vibrate(100);
            Alert.alert("Reported", `${type} reported at your location.`);
        } catch (e) {
            Alert.alert("Error", "Failed to report hazard.");
        }
    };



    const displayRoute = React.useMemo(() => {
        if (!location || !routeCoordinates || routeCoordinates.length === 0) return routeCoordinates;
        if (rideStatus !== 'IN_PROGRESS') return routeCoordinates;
        return getRemainingPolyline({ latitude: location.coords.latitude, longitude: location.coords.longitude }, routeCoordinates);
    }, [location, routeCoordinates, rideStatus]);

    const participantByUserId = useMemo(() => {
        const lookup = new Map<string, any>();
        participants.forEach((p: any) => lookup.set(p.userId, p));
        return lookup;
    }, [participants]);

    const ghostPosition = useMemo(() => {
        if (!isHost || rideStatus !== 'IN_PROGRESS' || routeCoordinates.length === 0 || !destination?.duration) return null;
        return calculateGhostPosition(routeCoordinates, rideDuration, destination.duration) || routeCoordinates[0];
    }, [isHost, rideStatus, routeCoordinates, destination?.duration, rideDuration]);

    const handleMapTouchStart = useCallback(() => {
        userInteractedRef.current = true;
        setFollowingUser(false);
        setUiExpanded(false);
        Telemetry.trackEvent('map_touch_start', { rideId: rideId || undefined });
    }, [rideId]);

    const handleShareRide = useCallback(() => {
        const message = `Join my RideToGather group! Our Ride Code is: ${rideCode}`;
        Linking.openURL(`whatsapp://send?text=${encodeURIComponent(message)}`);
    }, [rideCode]);

    const startRideCore = useCallback(async () => {
        if (startingRide) return;
        setStartingRide(true);
        try {
            let targetRideId = rideId;

            // Fallback: resolve ride document from code when route param timing delays rideId.
            if (!targetRideId && rideCode) {
                const snapshot = await db.collection('rides').where('code', '==', rideCode).limit(1).get();
                if (!snapshot.empty) {
                    targetRideId = snapshot.docs[0].id;
                    setRideId(targetRideId);
                }
            }

            if (!targetRideId) {
                Alert.alert('Please Wait', 'Ride is still loading. Try again in a moment.');
                return;
            }

            if (scheduledTime) {
                setScheduledTime(null);
            }

            await updateRideStatus(targetRideId, 'IN_PROGRESS');
            setRideStatus('IN_PROGRESS');
        } catch (e: any) {
            Logger.error('Start Ride failed', e, { rideId: rideId || undefined, rideCode: rideCode || undefined });
            Alert.alert('Start Failed', e?.message || 'Could not start ride. Please try again.');
        } finally {
            setStartingRide(false);
        }
    }, [startingRide, rideId, rideCode, scheduledTime]);

    const handleStartRide = useCallback(async () => {
        if (!rideTermsAccepted) {
            setShowRideTermsModal(true);
            return;
        }
        await startRideCore();
    }, [rideTermsAccepted, startRideCore]);

    const handleAcceptRideTerms = useCallback(async () => {
        try {
            await AsyncStorage.setItem(RIDE_TERMS_ACCEPTED_KEY, 'true');
            setRideTermsAccepted(true);
            setShowRideTermsModal(false);
            await startRideCore();
        } catch {
            Alert.alert('Terms Error', 'Could not save your consent. Please try again.');
        }
    }, [startRideCore]);

    const handleConfirmHelmetPress = useCallback(() => {
        if (!rideId || !user?.id) return;
        confirmHelmet(rideId, user.id).catch((e) => Logger.warn('Helmet confirmation failed', undefined, e));
    }, [rideId, user?.id]);

    const distanceLeft = useMemo(() => {
        if (!location || !destination) return undefined;
        return getDistance(location.coords.latitude, location.coords.longitude, destination.latitude, destination.longitude);
    }, [location, destination]);

    return (
        <View style={styles.container}>
            <MapView
                key={mapThemeKey}
                ref={mapRef}
                style={[styles.map, { backgroundColor: mapBackgroundColor }]}
                provider={PROVIDER_GOOGLE}
                showsUserLocation={true}
                showsMyLocationButton={false}
                showsCompass={false}
                showsScale={false}
                mapType="standard"
                loadingEnabled={true}
                loadingBackgroundColor={mapBackgroundColor}
                loadingIndicatorColor={colors.primary}
                customMapStyle={mapStyle as any}
                onTouchStart={handleMapTouchStart}
            >
                {/* Route Polyline (calculated by OSRM) */}
                {displayRoute.length > 1 ? (
                    <>
                        {/* Glow effect when active */}
                        {rideStatus === 'IN_PROGRESS' && (
                            <Polyline
                                coordinates={displayRoute}
                                strokeColor="rgba(52, 168, 83, 0.3)" // Bright green base glow with 0.3 opacity
                                strokeWidth={14}
                                zIndex={0}
                            />
                        )}
                        <Polyline
                            coordinates={displayRoute}
                            strokeColor={rideStatus === 'IN_PROGRESS' ? '#00FF00' : selectedRouteIndex === 0 ? '#34A853' : selectedRouteIndex === 1 ? '#9C27B0' : '#FF9800'}
                            strokeWidth={rideStatus === 'IN_PROGRESS' ? 6 : 5}
                            lineDashPattern={rideStatus === 'WAITING' && selectedRouteIndex > 0 ? [10, 10] : undefined}
                            zIndex={1}
                        />

                        {/* Member Personalized Join Routes */}
                        {rideStatus === 'WAITING' && Object.entries(memberRoutes).map(([userId, routeData]) => {
                            if (!routeData.coordinates || routeData.coordinates.length < 2) return null;
                            return (
                                <Polyline
                                    key={`route-${userId}`}
                                    coordinates={routeData.coordinates}
                                    strokeColor="#FF9F0A"
                                    strokeWidth={3}
                                    lineDashPattern={[10, 10]}
                                    zIndex={0}
                                />
                            );
                        })}
                    </>
                ) : (destination && location && getDistance(location.coords.latitude, location.coords.longitude, destination.latitude, destination.longitude) > 5) && (
                    // Fallback: Straight line if detailed route missing
                    <Polyline
                        coordinates={[
                            { latitude: location.coords.latitude, longitude: location.coords.longitude },
                            { latitude: destination.latitude, longitude: destination.longitude }
                        ]}
                        strokeColor={colors.primary}
                        strokeWidth={3}
                        lineDashPattern={[10, 10]}
                        zIndex={1}
                    />
                )}

                {/* Riders */}
                {riderLocations.map((rider) => {
                    // Calculate distance from ME for the marker badge
                    let distFromMe = 0;
                    if (location) {
                        distFromMe = getDistance(
                            location.coords.latitude,
                            location.coords.longitude,
                            rider.latitude,
                            rider.longitude
                        );
                    }

                    const participantInfo = participantByUserId.get(rider.userId);
                    const riderWithInfo = {
                        ...rider,
                        distanceFromMe: distFromMe,
                        role: participantInfo?.role,
                        helmetConfirmed: participantInfo?.helmetConfirmed
                    };

                    return rider.userId !== 'ME' && rider.userId !== user?.id && (
                        rideStatus === 'WAITING' ? (
                            <Marker
                                key={rider.userId}
                                coordinate={{ latitude: rider.latitude, longitude: rider.longitude }}
                                rotation={rider.heading}
                                anchor={{ x: 0.5, y: 0.5 }}
                                tracksViewChanges={false}
                            >
                                <View style={{ alignItems: 'center' }}>
                                    <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: riderWithInfo.role === 'host' ? '#34A853' : '#FF9F0A', borderWidth: 2, borderColor: '#FFF', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3, shadowRadius: 3, elevation: 4 }} />
                                    {memberRoutes[rider.userId] && (
                                        <View style={{ backgroundColor: 'rgba(0,0,0,0.7)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, marginTop: 4 }}>
                                            <Text style={{ color: '#FFF', fontSize: 8, fontWeight: 'bold' }}>
                                                {riderWithInfo.displayName?.split(' ')[0] || 'Rider'} • {Math.round(memberRoutes[rider.userId].distance / 1000)} km • {Math.round(memberRoutes[rider.userId].duration / 60)} min
                                            </Text>
                                        </View>
                                    )}
                                </View>
                            </Marker>
                        ) : (
                            <AnimatedRiderMarker
                                key={rider.userId}
                                rider={riderWithInfo}
                                colors={colors}
                            />
                        )
                    );
                })}

                {/* Ghost Rider (Ideal Pace) */}
                {ghostPosition && (
                    <Marker
                        coordinate={ghostPosition}
                        rotation={ghostPosition?.heading || 0}
                        anchor={{ x: 0.5, y: 0.5 }}
                        zIndex={10}
                    >
                        <View style={[styles.ghostRiderContainer, { opacity: 0.7 }]}>
                            <Image
                                source={require('../../assets/default_avatar_dark.png')}
                                style={[styles.riderAvatar, { tintColor: '#888', borderWidth: 2, borderColor: '#888' }]}
                            />
                            <View style={[styles.riderBadge, { backgroundColor: '#888' }]}>
                                <Text style={styles.riderInitials}>GHOST</Text>
                            </View>
                        </View>
                    </Marker>
                )}

                {/* Destination */}
                {destination && (
                    <Marker
                        key="dest"
                        coordinate={{ latitude: destination.latitude, longitude: destination.longitude }}
                    >
                        <View>
                            <MapPin size={30} color={colors.text} fill={colors.primary} />
                        </View>
                    </Marker>
                )}

                {/* Hazards */}
                {hazards.map((h) => (
                    <Marker
                        key={h.id}
                        coordinate={{ latitude: h.latitude, longitude: h.longitude }}
                        title={h.type}
                        tracksViewChanges={false}
                    >
                        <View style={[styles.hazardMarker, {
                            backgroundColor: h.type === 'POLICE' ? '#0047AB' : h.type === 'ACCIDENT' ? '#D32F2F' : '#FFA000'
                        }]}>
                            {h.type === 'POLICE' ? <TriangleAlert size={16} color="white" /> :
                                h.type === 'ACCIDENT' ? <TriangleAlert size={16} color="white" /> :
                                    <TriangleAlert size={16} color="black" />}
                        </View>
                    </Marker>
                ))}

                {/* Stops */}
                {stops.map((stop: any) => (
                    <Marker
                        key={stop.id}
                        coordinate={{ latitude: stop.latitude, longitude: stop.longitude }}
                        tracksViewChanges={false}
                    >
                        <View style={styles.stopMarker}><Coffee size={16} color="#fff" /></View>
                    </Marker>
                ))}

                {/* SOS/Crash Markers */}
                {activeAlerts.map((alert) => {
                    if ((alert.type === 'SOS' || alert.type === 'CRASH') && alert.location) {
                        return (
                            <Marker
                                key={alert.id}
                                coordinate={{ latitude: alert.location.latitude, longitude: alert.location.longitude }}
                                zIndex={100}
                            >
                                <View style={[styles.hazardMarker, { backgroundColor: '#FF0000', borderWidth: 2, borderColor: '#FFF', width: 40, height: 40, borderRadius: 20 }]}>
                                    <TriangleAlert size={20} color="white" />
                                </View>
                            </Marker>
                        );
                    }
                    return null;
                })}

            </MapView>

            {/* Offline Banner */}
            <OfflineBanner rideActive={!!rideCode} />

            {/* OVERLAYS */}
            <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
                <LinearGradient
                    pointerEvents="none"
                    colors={theme === 'dark' ? ['rgba(3, 8, 20, 0.72)', 'rgba(3, 8, 20, 0)'] : ['rgba(15, 23, 42, 0.25)', 'rgba(15, 23, 42, 0)']}
                    style={styles.mapAtmosphereTop}
                />
                <LinearGradient
                    pointerEvents="none"
                    colors={theme === 'dark' ? ['rgba(3, 8, 20, 0)', 'rgba(3, 8, 20, 0.82)'] : ['rgba(15, 23, 42, 0)', 'rgba(15, 23, 42, 0.30)']}
                    style={styles.mapAtmosphereBottom}
                />

                {/* Safety Alert */}
                {safetyAlert && (
                    <View style={styles.alertBanner}>
                        <TriangleAlert size={24} color="#fff" />
                        <Text style={styles.alertText}>{safetyAlert.user}</Text>
                        <TouchableOpacity onPress={() => setSafetyAlert(null)}><Text style={{ fontWeight: 'bold' }}>DISMISS</Text></TouchableOpacity>
                    </View>
                )}

                {/* Navigation Top Bar */}
                <NavigationBar
                    destination={destination}
                    hasArrived={hasArrived}
                    rideCode={rideCode}
                    colors={colors}
                    insets={insets}
                    isHost={isHost}
                    rideName={rideName}
                    distanceLeft={distanceLeft}
                    onShowQR={() => setShowQR(true)}
                    onLeaveRide={handleLeaveRide}
                />

                {/* --- Pre-Ride Indian Context Banners --- */}
                {uiExpanded && rideStatus === 'WAITING' && (
                    <View style={{ position: 'absolute', top: insets.top + (destination ? 120 : 60), left: 20, right: 20, zIndex: 90, gap: 10 }}>
                        {/* Weather Alert Banner */}
                        {destination && (
                            <TouchableOpacity
                                onPress={() => setShowWeatherModal(true)}
                                style={[styles.alertBanner, { backgroundColor: '#87CEEB', marginTop: 0, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.2, shadowRadius: 4 }]}
                            >
                                <Text style={{ fontSize: 20 }}>🌤️</Text>
                                <Text style={[styles.alertText, { color: '#000', fontWeight: '800' }]}>28°C • Good riding conditions ahead</Text>
                            </TouchableOpacity>
                        )}

                        {/* Helmet Reminder Banner */}
                        {(() => {
                            const unconfirmedMembers = participants.filter(p => !p.helmetConfirmed);
                            if (unconfirmedMembers.length === 0) return null;
                            const amIUnconfirmed = user && unconfirmedMembers.some(m => m.userId === user.id);

                            return (
                                <View style={[styles.alertBanner, { backgroundColor: '#FF4444', marginTop: 0, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.2, shadowRadius: 4 }]}>
                                    <Text style={{ fontSize: 20 }}>👷‍♂️</Text>
                                    <Text style={[styles.alertText, { color: '#FFF', fontWeight: '800', flexShrink: 1 }]}>
                                        {unconfirmedMembers.length} member{unconfirmedMembers.length > 1 ? 's' : ''} haven't confirmed helmet
                                    </Text>
                                    {amIUnconfirmed && rideId && (
                                        <TouchableOpacity
                                            onPress={handleConfirmHelmetPress}
                                            style={{ backgroundColor: '#FFF', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 }}
                                        >
                                            <Text style={{ fontWeight: '900', color: '#FF4444', fontSize: 12 }}>CONFIRM</Text>
                                        </TouchableOpacity>
                                    )}
                                </View>
                            );
                        })()}
                    </View>
                )}

                {/* QR Modal */}
                <Modal visible={showQR} transparent animationType="fade" onRequestClose={() => setShowQR(false)}>
                    <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', alignItems: 'center', justifyContent: 'center' }}>
                        <View style={{ backgroundColor: colors.surface, padding: 30, borderRadius: 24, alignItems: 'center', gap: 20 }}>
                            <Text style={{ color: colors.text, fontSize: 24, fontWeight: '900' }}>RIDE CODE</Text>
                            <View style={{ backgroundColor: '#fff', padding: 10, borderRadius: 10 }}>
                                <QRCode value={rideCode || "ERROR"} size={200} />
                            </View>
                            <Text style={{ color: colors.primary, fontSize: 40, fontWeight: '900', letterSpacing: 8 }}>{rideCode}</Text>

                            {/* WhatsApp Auto-Share */}
                            <Pressable
                                onPress={handleShareRide}
                                style={{ backgroundColor: '#25D366', paddingVertical: 12, paddingHorizontal: 24, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 }}
                            >
                                <MessageSquare size={20} color="#fff" />
                                <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 16 }}>Share via WhatsApp</Text>
                            </Pressable>

                            <Pressable onPress={() => setShowQR(false)} style={{ padding: 10, marginTop: 10 }}>
                                <Text style={{ color: colors.textSecondary, fontWeight: 'bold' }}>CLOSE</Text>
                            </Pressable>
                        </View>
                    </View>
                </Modal>

                {/* Speedometer Overlay */}
                <View style={[styles.speedContainer, { top: destination ? insets.top + 100 : insets.top + 20 }]}>
                    <Text style={styles.speedValue}>{speed}</Text>
                    <Text style={styles.speedLabel}>km/h</Text>
                    {rideStatus === 'IN_PROGRESS' && (
                        <>
                            <View style={styles.timerBadge}>
                                <Text style={styles.timerText}>
                                    {new Date(rideDuration * 1000).toISOString().substr(11, 8)}
                                </Text>
                            </View>
                            <View style={[styles.timerBadge, { marginTop: 6, backgroundColor: beatClockDeltaSec <= 0 ? '#1B5E20' : '#B71C1C' }]}>
                                <Text style={styles.timerText}>
                                    {formatSignedClock(beatClockDeltaSec)}
                                </Text>
                            </View>
                        </>
                    )}
                </View>

                {/* Unified FAB Stack */}
                <View style={[styles.fabStack, { top: destination ? insets.top + 150 : insets.top + 95 }]}>
                    {/* Minimal/Expanded toggle */}
                    <Pressable
                        style={[
                            styles.fab,
                            {
                                backgroundColor: colors.primary,
                                borderColor: colors.primary,
                                width: 64,
                                height: 64,
                                borderRadius: 32,
                            },
                        ]}
                        onPress={() => setUiExpanded(prev => !prev)}
                    >
                        <Text style={{ color: colors.background, fontWeight: '900', fontSize: 11 }}>
                            {uiExpanded ? 'LESS' : 'MORE'}
                        </Text>
                    </Pressable>

                    {uiExpanded && (
                        <Pressable
                            style={[styles.fab, { backgroundColor: colors.surface, borderColor: colors.primary }]}
                            onPress={() => navigation.navigate('Friends')}
                        >
                            <Users size={22} color={colors.primary} />
                        </Pressable>
                    )}

                    {rideCode && (
                        <>
                            <Pressable style={[styles.fab, styles.sosButton, { width: 64, height: 64, borderRadius: 32 }]} onPress={() => navigation.navigate('SOS', { rideCode, rideId, location: location?.coords })}>
                                <Text style={{ fontSize: 16, fontWeight: '900', color: '#fff' }}>SOS</Text>
                            </Pressable>

                            {uiExpanded && (
                                <>
                                    <Pressable style={styles.fab} onPress={() => navigation.navigate('RideChat', { rideCode, rideId })}>
                                        <MessageSquare size={22} color={colors.primary} />
                                    </Pressable>

                                    {/* Voice Report (Walkie-Talkie) Button */}
                                    <Pressable
                                        style={[styles.fab, isRecordingVoiceRef.current && { backgroundColor: '#FF4444', borderColor: '#FF4444' }]}
                                        onPressIn={async () => {
                                            isRecordingVoiceRef.current = true;
                                            Vibration.vibrate(50);
                                            await voiceDropService.startRecording();
                                        }}
                                        onPressOut={async () => {
                                            if (isRecordingVoiceRef.current && rideId && user) {
                                                isRecordingVoiceRef.current = false;
                                                await voiceDropService.stopRecordingAndSend(
                                                    rideId, user.id, user.displayName || user.username || 'Rider'
                                                );
                                                Vibration.vibrate([0, 50, 50, 50]); // Completion haptic
                                            }
                                        }}
                                    >
                                        <Mic size={22} color={isRecordingVoiceRef.current ? '#FFF' : colors.primary} />
                                    </Pressable>

                                    <Pressable style={styles.fab} onPress={() => setShowMemberDrawer(true)}>
                                        <User size={22} color={colors.primary} />
                                    </Pressable>

                                    <Pressable style={[styles.fab, { backgroundColor: '#FFA000', borderColor: '#FFA000' }]} onPress={() => setShowReportMenu(true)}>
                                        <TriangleAlert size={22} color="black" />
                                    </Pressable>
                                </>
                            )}
                        </>
                    )}
                </View>

                {/* Recenter Button */}
                {!followingUser && (
                    <TouchableOpacity
                        style={[styles.recenterBtn, { bottom: (isHost && rideStatus === 'WAITING') ? floatingBottomClearance + 70 : floatingBottomClearance }]}
                        onPress={handleRecenter}
                    >
                        <Text style={styles.recenterText}>RE-CENTER</Text>
                        <Locate size={16} color={colors.background} />
                    </TouchableOpacity>
                )}

                {/* Quick Invite Button */}
                {uiExpanded && isHost && rideStatus === 'WAITING' && (
                    <TouchableOpacity
                        style={[styles.quickInviteBtn, { bottom: (destination ? 240 : 100) + Math.max(0, insets.bottom) }]}
                        onPress={handleShareRide}
                    >
                        <MessageSquare size={16} color="#FFF" />
                        <Text style={styles.quickInviteText}>Invite via WhatsApp</Text>
                    </TouchableOpacity>
                )}

                {/* Pre-Ride Route Summary Card */}
                {uiExpanded && rideStatus === 'WAITING' && destination && (
                    <View style={[styles.routeSummaryCard, { bottom: (isHost ? 100 : 100) + Math.max(0, insets.bottom) }]}>
                        {(() => {
                            const activeDest = (destination.alternatives && destination.alternatives.length > selectedRouteIndex)
                                ? destination.alternatives[selectedRouteIndex]
                                : destination;

                            const distKm = (activeDest.distance || 0) / 1000;
                            const diff = distKm > 50 ? 'Hard' : distKm > 20 ? 'Medium' : 'Easy';
                            const diffColors = {
                                Easy: { bg: '#E8F5E9', text: '#2E7D32' },
                                Medium: { bg: '#FFF8E1', text: '#F57F17' },
                                Hard: { bg: '#FBE9E7', text: '#D84315' }
                            };

                            // Pseudo Safety Score (out of 100) based on complexity
                            const baseScore = 95;
                            const deduction = distKm > 100 ? 12 : distKm > 50 ? 8 : 2;
                            const safetyScore = baseScore - deduction;

                            // Mini Elevation Graph Data (Mocked)
                            const elevationData = Array(20).fill(0).map((_, i) => {
                                const factor = selectedRouteIndex === 1 ? 0.2 : selectedRouteIndex === 2 ? 0.8 : 0.5;
                                const height = Math.sin(i * factor) * 10 + Math.random() * 5 + 5;
                                return Math.min(20, Math.max(2, height));
                            });

                            return (
                                <View>
                                    {/* Route Tabs */}
                                    <View style={styles.routeTabsRow}>
                                        {['Fastest', 'Scenic', 'Ghat-Free'].map((label, idx) => (
                                            <TouchableOpacity
                                                key={label}
                                                style={[
                                                    styles.routeTabBtn,
                                                    selectedRouteIndex === idx ? styles.routeTabBtnActive : null
                                                ]}
                                                onPress={() => setSelectedRouteIndex(idx)}
                                            >
                                                <Text style={[styles.routeTabText, { color: selectedRouteIndex === idx ? colors.primary : colors.textSecondary }]}>{label}</Text>
                                            </TouchableOpacity>
                                        ))}
                                    </View>

                                    <View style={styles.summaryHeaderRow}>
                                        <Text style={styles.summaryTitle}>Route Context</Text>
                                        <View style={styles.summaryChipRow}>
                                            <View style={[styles.summaryChip, { backgroundColor: safetyScore > 85 ? '#E8F5E9' : '#FFF8E1' }]}>
                                                <Text style={{ color: safetyScore > 85 ? '#2E7D32' : '#F57F17', fontSize: 10, fontWeight: 'bold' }}>Safety Score: {safetyScore}/100</Text>
                                            </View>
                                            <View style={[styles.summaryChip, { backgroundColor: diffColors[diff].bg }]}>
                                                <Text style={{ color: diffColors[diff].text, fontSize: 10, fontWeight: 'bold' }}>{diff} Difficulty</Text>
                                            </View>
                                        </View>
                                    </View>

                                    <View style={styles.summaryGrid}>
                                        <View style={styles.summaryItem}>
                                            <Text style={styles.summaryValue}>{Math.round(activeDest.distance / 1000)} km</Text>
                                            <Text style={styles.summaryLabel}>Distance</Text>
                                        </View>
                                        <View style={styles.summaryItem}>
                                            <Text style={styles.summaryValue}>
                                                {new Date(Date.now() + activeDest.duration * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                            </Text>
                                            <Text style={styles.summaryLabel}>Est. Arrival</Text>
                                        </View>
                                    </View>

                                    {/* Elevation Mini-Graph */}
                                    <View style={{ marginTop: 15 }}>
                                        <Text style={{ fontSize: 10, color: colors.textSecondary, marginBottom: 4, fontWeight: 'bold' }}>ELEVATION PROFILE</Text>
                                        <View style={{ height: 25, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
                                            {elevationData.map((val, idx) => (
                                                <View key={idx} style={{ width: '4%', backgroundColor: colors.primary, height: val, opacity: 0.6 + (val / 40), borderRadius: 2 }} />
                                            ))}
                                        </View>
                                    </View>
                                </View>
                            );
                        })()}
                    </View>
                )}

                {/* Host Control: Start Ride */}
                {isHost && rideCode && rideStatus === 'WAITING' && (
                    <Animated.View style={[styles.hostActionRow, { bottom: Math.max(30, insets.bottom + 20), transform: [{ scale: pulseAnim }] }]}>
                        <TouchableOpacity
                            style={[styles.startBtn, styles.startBtnCompact, { flex: 1, backgroundColor: scheduledTime ? colors.surfaceVariant : colors.primary }]}
                            onPress={handleStartRide}
                            disabled={startingRide}
                        >
                            <Text style={[styles.startBtnText, { color: scheduledTime ? colors.text : colors.background, fontSize: 16 }]}>
                                {startingRide ? 'STARTING...' : (scheduledTime ? 'START NOW' : 'START RIDE')}
                            </Text>
                            {scheduledTime && (
                                <Text style={styles.startSubText}>
                                    Scheduled: {scheduledTime}
                                </Text>
                            )}
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.addStopBtn, styles.secondaryRoundBtn, { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }]}
                            onPress={() => setShowScheduleModal(true)}
                        >
                            <Calendar size={24} color={colors.text} />
                            <Text style={[styles.actionMiniText, { color: colors.text }]}>LATER</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.addStopBtn, styles.limeRoundBtn]}
                            onPress={handleAddStop}
                        >
                            <Plus size={24} color="#FFF" />
                            <Text style={styles.actionMiniText}>STOP</Text>
                        </TouchableOpacity>
                    </Animated.View>
                )}

                {/* Non-Host Waiting View */}
                {!isHost && rideCode && rideStatus === 'WAITING' && (
                    <View style={[styles.waitingBox, { bottom: Math.max(30, insets.bottom + 20) }]}>
                        <ActivityIndicator color={colors.primary} style={{ marginBottom: 12 }} size="small" />
                        <Text style={styles.waitingTitle}>Waiting for host to start...</Text>
                        <Text style={styles.waitingSubtitle}>The host will start the ride soon</Text>
                    </View>
                )}

                {/* Quick Status Panel */}
                {uiExpanded && rideCode && (
                    <View style={{ position: 'absolute', right: 10, bottom: 150 }}>
                        <QuickStatusPanel
                            onUpdateStatus={handleStatusUpdate}
                            currentStatus={currentStatus}
                        />
                    </View>
                )}

                {/* Schedule Modal */}
                <Modal visible={showScheduleModal} transparent animationType="slide" onRequestClose={() => setShowScheduleModal(false)}>
                    <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
                        <View style={{ backgroundColor: colors.surface, padding: 24, borderTopLeftRadius: 24, borderTopRightRadius: 24, alignItems: 'center' }}>
                            <Text style={{ color: colors.text, fontSize: 20, fontWeight: '900', marginBottom: 20 }}>Schedule Ride</Text>

                            <TouchableOpacity style={[styles.scheduleBtn, { backgroundColor: colors.surfaceVariant }]} onPress={() => { setScheduledTime('In 30 mins'); setShowScheduleModal(false); }}>
                                <Text style={{ color: colors.text, fontWeight: 'bold', fontSize: 16 }}>In 30 Mins</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={[styles.scheduleBtn, { backgroundColor: colors.surfaceVariant }]} onPress={() => { setScheduledTime('In 1 hour'); setShowScheduleModal(false); }}>
                                <Text style={{ color: colors.text, fontWeight: 'bold', fontSize: 16 }}>In 1 Hour</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={[styles.scheduleBtn, { backgroundColor: colors.surfaceVariant }]} onPress={() => { setScheduledTime('Tomorrow 6:30 AM'); setShowScheduleModal(false); }}>
                                <Text style={{ color: colors.text, fontWeight: 'bold', fontSize: 16 }}>Tomorrow 6:30 AM</Text>
                            </TouchableOpacity>

                            <TouchableOpacity style={{ marginTop: 20, padding: 10 }} onPress={() => setShowScheduleModal(false)}>
                                <Text style={{ color: colors.error, fontWeight: 'bold' }}>CANCEL</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </Modal>

                <TermsModal
                    visible={showRideTermsModal}
                    onClose={() => setShowRideTermsModal(false)}
                    onAccept={handleAcceptRideTerms}
                    acceptLabel="ACCEPT & START"
                />

                {/* Weather Forecast Modal */}
                <Modal visible={showWeatherModal} transparent animationType="slide" onRequestClose={() => setShowWeatherModal(false)}>
                    <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
                        <View style={{ backgroundColor: colors.surface, padding: 24, borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                                <Text style={{ color: colors.text, fontSize: 20, fontWeight: '900' }}>Route Forecast</Text>
                                <TouchableOpacity onPress={() => setShowWeatherModal(false)}>
                                    <Text style={{ color: colors.primary, fontWeight: 'bold' }}>CLOSE</Text>
                                </TouchableOpacity>
                            </View>

                            <View style={{ gap: 16, marginBottom: 20 }}>
                                <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                                    <Text style={{ fontSize: 24 }}>🌤️</Text>
                                    <View>
                                        <Text style={{ color: colors.text, fontWeight: 'bold', fontSize: 16 }}>Now • Pune</Text>
                                        <Text style={{ color: colors.textSecondary }}>28°C • Clear skies</Text>
                                    </View>
                                </View>
                                <View style={{ height: 20, width: 2, backgroundColor: colors.border, marginLeft: 16 }} />
                                <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                                    <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: '#E8F5E9', alignItems: 'center', justifyContent: 'center' }}>
                                        <Text style={{ fontSize: 16 }}>☁️</Text>
                                    </View>
                                    <View>
                                        <Text style={{ color: colors.text, fontWeight: 'bold', fontSize: 16 }}>In 2 hrs • Khandala</Text>
                                        <Text style={{ color: colors.textSecondary }}>25°C • Mostly Cloudy</Text>
                                    </View>
                                </View>
                                <View style={{ height: 20, width: 2, backgroundColor: colors.border, marginLeft: 16 }} />
                                <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                                    <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: '#FFF8E1', alignItems: 'center', justifyContent: 'center' }}>
                                        <Text style={{ fontSize: 16 }}>🌧️</Text>
                                    </View>
                                    <View>
                                        <Text style={{ color: colors.text, fontWeight: 'bold', fontSize: 16 }}>4:20 PM • Lonavala Ghat</Text>
                                        <Text style={{ color: '#D84315', fontWeight: 'bold' }}>Light rain expected (50% chance)</Text>
                                    </View>
                                </View>
                            </View>

                            <TouchableOpacity
                                style={{ backgroundColor: colors.primary, padding: 16, borderRadius: 12, alignItems: 'center' }}
                                onPress={() => setShowWeatherModal(false)}
                            >
                                <Text style={{ color: colors.background, fontWeight: 'bold', fontSize: 16 }}>GOT IT</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </Modal>

            </View>

            <MemberDrawer
                visible={showMemberDrawer}
                onClose={() => setShowMemberDrawer(false)}
                riders={riderLocations}
                participants={participants}
                currentUserId={user?.id || ''}
                hostId={isHost ? user?.id : undefined}
            />



            {/* Report Menu Overlay */}
            <HazardReportMenu
                visible={showReportMenu}
                onReport={handleReport}
                onClose={() => setShowReportMenu(false)}
            />
        </View>
    );
}

const createStyles = (colors: any) => StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    map: { flex: 1 },
    mapAtmosphereTop: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: 190,
        zIndex: 1,
    },
    mapAtmosphereBottom: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: 230,
        zIndex: 1,
    },
    navBar: { position: 'absolute', left: 20, right: 20, backgroundColor: colors.surface, borderRadius: 16, elevation: 5, borderWidth: 1, borderColor: colors.border, zIndex: 100 },
    navBarArrived: { backgroundColor: colors.surface },
    navBox: { flexDirection: 'row', alignItems: 'center', padding: 10, gap: 15 },
    navTitle: { color: colors.text, fontSize: 18, fontWeight: 'bold' },
    navSub: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
    exitNavBtn: { backgroundColor: colors.surfaceVariant, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: colors.border },
    exitNavText: { color: colors.error, fontWeight: 'bold', fontSize: 12 },
    fabStack: { position: 'absolute', right: 16, gap: 12, zIndex: 90, alignItems: 'center' },
    fab: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: colors.border,
        elevation: 6,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.22,
        shadowRadius: 8,
    },
    sosButton: { backgroundColor: colors.error, borderColor: colors.error, elevation: 8 },
    speedContainer: {
        position: 'absolute',
        right: 18,
        top: 168,
        alignItems: 'flex-end',
        zIndex: 80,
        backgroundColor: 'rgba(8, 14, 28, 0.58)',
        borderRadius: 16,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.12)',
    },
    speedValue: { color: colors.text, fontSize: 30, fontWeight: '900', textShadowColor: 'rgba(0,0,0,0.35)', textShadowOffset: { width: 1, height: 1 }, textShadowRadius: 2 },
    speedLabel: { color: colors.primary, fontSize: 10, fontWeight: '900', letterSpacing: 0.8, marginTop: -3 },
    recenterBtn: {
        position: 'absolute',
        bottom: 120,
        alignSelf: 'center',
        backgroundColor: colors.primary,
        paddingVertical: 11,
        paddingHorizontal: 22,
        borderRadius: 999,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        elevation: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.25,
        shadowRadius: 10,
    },
    recenterText: { fontWeight: 'bold', fontSize: 12, color: colors.background },
    stopMarker: { backgroundColor: colors.primary, padding: 8, borderRadius: 20, borderWidth: 2, borderColor: '#fff' },
    alertBanner: {
        position: 'absolute',
        top: 80,
        left: 16,
        right: 16,
        backgroundColor: colors.error,
        paddingHorizontal: 14,
        paddingVertical: 13,
        borderRadius: 14,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        zIndex: 100,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.16)',
    },
    alertText: { flex: 1, fontWeight: 'bold', color: '#fff', fontSize: 15 },
    timerBadge: { backgroundColor: 'rgba(0,0,0,0.58)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, marginTop: 4 },
    timerText: { color: '#fff', fontWeight: '700', fontSize: 14, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },
    ghostRiderContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        width: 46,
        height: 46,
    },
    riderAvatar: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: '#CCC'
    },
    riderBadge: {
        position: 'absolute',
        bottom: -5,
        backgroundColor: '#888',
        paddingHorizontal: 4,
        paddingVertical: 2,
        borderRadius: 4,
    },
    riderInitials: {
        color: '#FFF',
        fontSize: 8,
        fontWeight: 'bold',
    },
    lobbyContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
    lobbyHeader: { alignItems: 'center', marginBottom: 40 },
    lobbyTitle: { fontSize: 24, fontWeight: '900', color: colors.primary, letterSpacing: 2 },
    lobbyCode: { fontSize: 32, fontWeight: 'bold', color: colors.text, marginTop: 10 },
    lobbyBody: { width: '100%', alignItems: 'center', flex: 1 },
    lobbySubtitle: { fontSize: 18, color: colors.text, fontWeight: 'bold', marginBottom: 5 },
    lobbyMember: { flexDirection: 'row', justifyContent: 'space-between', width: '80%', padding: 12, backgroundColor: colors.surface, marginBottom: 8, borderRadius: 10 },
    lobbyFooter: { width: '100%', paddingBottom: 40 },
    startBtn: {
        backgroundColor: colors.primary,
        padding: 20,
        borderRadius: 18,
        alignItems: 'center',
        elevation: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.26,
        shadowRadius: 10,
    },
    hostActionRow: {
        position: 'absolute',
        alignSelf: 'center',
        zIndex: 120,
        width: '85%',
        flexDirection: 'row',
        gap: 10,
        alignItems: 'stretch'
    },
    startBtnCompact: {
        paddingVertical: 14,
        paddingHorizontal: 14,
        justifyContent: 'center'
    },
    startBtnText: { color: colors.background, fontSize: 18, fontWeight: '900', letterSpacing: 1 },
    startSubText: { fontSize: 11, color: colors.textSecondary, fontWeight: '700', marginTop: 2 },
    addStopBtn: { backgroundColor: '#34A853', width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', elevation: 5 },
    secondaryRoundBtn: {
        borderWidth: 1,
        borderColor: colors.border
    },
    limeRoundBtn: {
        backgroundColor: '#B7F500'
    },
    actionMiniText: { color: '#0E1218', fontWeight: '800', fontSize: 10, marginTop: -2, letterSpacing: 0.3 },
    waitingBadge: { alignItems: 'center', padding: 20 },
    waitingBox: {
        position: 'absolute',
        alignSelf: 'center',
        zIndex: 120,
        width: '85%',
        backgroundColor: colors.surface,
        padding: 20,
        borderRadius: 18,
        alignItems: 'center',
        elevation: 7,
        borderWidth: 1,
        borderColor: colors.border,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.2,
        shadowRadius: 10,
    },
    waitingTitle: { color: colors.text, fontSize: 16, fontWeight: 'bold', marginBottom: 4 },
    waitingSubtitle: { color: colors.textSecondary, fontSize: 12 },

    quickInviteBtn: {
        position: 'absolute',
        alignSelf: 'center',
        zIndex: 110,
        backgroundColor: '#25D366',
        paddingVertical: 11,
        paddingHorizontal: 20,
        borderRadius: 999,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        elevation: 7,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 5 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
    },
    quickInviteText: { color: '#FFF', fontWeight: 'bold', fontSize: 14 },
    scheduleBtn: { width: '100%', padding: 16, borderRadius: 12, alignItems: 'center', marginBottom: 10 },

    routeSummaryCard: {
        position: 'absolute',
        alignSelf: 'center',
        zIndex: 110,
        width: '85%',
        backgroundColor: colors.surface,
        padding: 16,
        borderRadius: 18,
        elevation: 7,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.22,
        shadowRadius: 10,
        borderWidth: 1,
        borderColor: colors.border,
    },
    routeTabsRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 14, gap: 4 },
    routeTabBtn: {
        flex: 1,
        alignItems: 'center',
        paddingVertical: 8,
        borderBottomWidth: 2,
        borderBottomColor: 'transparent'
    },
    routeTabBtnActive: {
        borderBottomColor: '#B7F500'
    },
    routeTabText: { fontWeight: '800', fontSize: 13 },
    summaryHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
    summaryChipRow: { flexDirection: 'row', gap: 6, alignItems: 'center' },
    summaryChip: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
    summaryTitle: { color: colors.text, fontSize: 16, fontWeight: '900' },
    summaryGrid: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    summaryItem: { alignItems: 'center' },
    summaryValue: { fontSize: 16, fontWeight: 'bold', color: colors.text },
    summaryLabel: { fontSize: 11, color: colors.textSecondary, marginTop: 4 },

    hazardMarker: { padding: 6, borderRadius: 15, borderWidth: 2, borderColor: '#fff' },
    reportOverlay: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.9)', padding: 30, borderTopLeftRadius: 24, borderTopRightRadius: 24, alignItems: 'center', zIndex: 200 },
    reportTitle: { color: 'white', fontSize: 24, fontWeight: '900', marginBottom: 30 },
    reportGrid: { flexDirection: 'row', gap: 20, marginBottom: 30 },
    reportItem: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', gap: 5 },
    reportLabel: { color: 'white', fontSize: 10, fontWeight: 'bold' },
    closeReportBtn: { padding: 15, width: '100%', alignItems: 'center', backgroundColor: '#333', borderRadius: 12 },

    // Right side buttons
    rightButtons: { position: 'absolute', right: 20, zIndex: 90, alignItems: 'center', gap: 15 },
    roundBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#ddd', elevation: 4 }
});
