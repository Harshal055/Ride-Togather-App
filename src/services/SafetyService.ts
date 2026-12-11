import { Accelerometer } from 'expo-sensors';
import * as Battery from 'expo-battery';
import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics';
import { db } from '../firebase/firebaseConfig';
import firebase from '../firebase/firebaseConfig';

let sound: Audio.Sound | null = null;
let subscription: any = null;
let lastTriggerTime = 0;
let spikeStartTime: number | null = null;
let currentOnCrash: (() => void) | null = null;
let sosHapticsInterval: NodeJS.Timeout | null = null;
let latestSpeedKmh = 0;
let recentPeakSpeedKmh = 0;
let recentPeakTs = 0;

// Siren Sound
const SIREN_URI = 'https://www.soundjay.com/transportation/sounds/police-siren-1.mp3';

const CRASH_G_THRESHOLD = 3.0;       // linear acceleration in g (|totalG - 1|)
const CRASH_WINDOW_MS = 250;         // must sustain spike briefly
const COOLDOWN_MS = 30000;           // 30s cooldown to prevent re-triggers

const onAccelerometerData = (data: any) => {
    const totalG = Math.sqrt(data.x ** 2 + data.y ** 2 + data.z ** 2);
    const linearG = Math.abs(totalG - 1); // remove baseline gravity component
    const now = Date.now();

    if (now - lastTriggerTime < COOLDOWN_MS) return;

    if (linearG > CRASH_G_THRESHOLD) {
        if (!spikeStartTime) spikeStartTime = now;

        if (now - spikeStartTime >= CRASH_WINDOW_MS) {
            // Only auto-trigger if rider had meaningful movement recently.
            const peakSpeedAtSpike = Math.max(recentPeakSpeedKmh, latestSpeedKmh);
            if (peakSpeedAtSpike >= 12) {
                lastTriggerTime = now;
                spikeStartTime = null;

                // India road conditions: false positive filtering
                // Wait 2 seconds to verify if speed drops (meaningful crash) vs speed bump/pothole (continues moving)
                setTimeout(() => {
                    if (latestSpeedKmh < 5 || latestSpeedKmh < peakSpeedAtSpike * 0.4) {
                        if (currentOnCrash) currentOnCrash();
                    }
                }, 2000);
            }
        }
    } else {
        spikeStartTime = null;
    }
};

export const updateAccelMonitoring = (speedKmh: number, onCrashDetected?: () => void) => {
    if (onCrashDetected) currentOnCrash = onCrashDetected;
    latestSpeedKmh = speedKmh;

    const now = Date.now();
    if (now - recentPeakTs > 3000) {
        recentPeakSpeedKmh = speedKmh;
    } else {
        recentPeakSpeedKmh = Math.max(recentPeakSpeedKmh, speedKmh);
    }
    recentPeakTs = now;

    const isMoving = speedKmh > 5;

    if (isMoving && !subscription) {
        Accelerometer.setUpdateInterval(100);
        subscription = Accelerometer.addListener(onAccelerometerData);
    } else if (!isMoving && subscription) {
        subscription.remove();
        subscription = null;
        spikeStartTime = null;
    }
};

export const stopCrashDetection = () => {
    if (subscription) {
        subscription.remove();
        subscription = null;
    }
    currentOnCrash = null;
    latestSpeedKmh = 0;
    recentPeakSpeedKmh = 0;
    recentPeakTs = 0;
    spikeStartTime = null;
};

// State to track if we've already alerted for low battery this session
let lastAlertThreshold = 0; // 0 = no alert, 1 = 20% alert sent, 2 = 10% alert sent

export const checkBatteryStatus = async (rideId: string, userId: string, currentLevel?: number) => {
    try {
        const level = currentLevel !== undefined ? currentLevel : await Battery.getBatteryLevelAsync();

        // Reset alert if battery is charged above 25%
        if (level > 0.25) {
            lastAlertThreshold = 0;
            return level;
        }

        // Critical Alert (10%)
        if (level <= 0.10 && lastAlertThreshold < 2 && level > 0) {
            await sendSafetyAlert(rideId, userId, 'CRITICALLY_LOW_BATTERY');
            lastAlertThreshold = 2;
        }
        // Low Warning (20%)
        else if (level <= 0.20 && lastAlertThreshold < 1 && level > 0) {
            await sendSafetyAlert(rideId, userId, 'LOW_BATTERY');
            lastAlertThreshold = 1;
        }

        return level;
    } catch (e) {
        console.warn("Battery check failed", e);
        return 1.0;
    }
};

export const sendSafetyAlert = async (rideId: string, userId: string, type: string, location?: { latitude: number, longitude: number }) => {
    // Store safety alert in Firestore
    await db.collection('rides').doc(rideId).collection('alerts').add({
        userId,
        type,
        location: location || null,
        timestamp: firebase.firestore.FieldValue.serverTimestamp()
    });

    if (type === 'SOS' || type === 'CRASH') {
        await playSiren();
    }
};

export const playSiren = async () => {
    try {
        if (sound) {
            await sound.unloadAsync();
        }

        // Override audio mode - bypass silent/DND on iOS, and don't duck on Android
        await Audio.setAudioModeAsync({
            playsInSilentModeIOS: true,
            staysActiveInBackground: true,
            shouldDuckAndroid: false,
        });

        const { sound: newSound } = await Audio.Sound.createAsync(
            { uri: SIREN_URI },
            { shouldPlay: true, isLooping: true, volume: 1.0 }
        );
        sound = newSound;

        // Morse code SOS Haptic Loop
        const sosHapticPattern = async () => {
            const pattern = ['light', 'light', 'light', 'heavy', 'heavy', 'heavy', 'light', 'light', 'light'];
            for (const type of pattern) {
                if (!sound) break; // If siren stopped, stop haptics
                await Haptics.impactAsync(type === 'heavy' ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light);
                await new Promise(resolve => setTimeout(resolve, 200));
            }
            if (sound) {
                sosHapticsInterval = setTimeout(sosHapticPattern, 800) as unknown as NodeJS.Timeout;
            }
        };
        sosHapticPattern();

    } catch (error) {
        console.log("Error playing siren", error);
    }
};

export const stopSiren = async () => {
    if (sound) {
        await sound.stopAsync();
        await sound.unloadAsync();
        sound = null;
    }
    if (sosHapticsInterval) {
        clearTimeout(sosHapticsInterval);
        sosHapticsInterval = null;
    }
};
