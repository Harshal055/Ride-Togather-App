import * as Speech from 'expo-speech';
import { Platform } from 'react-native';

const DEFAULT_OPTIONS = {
    language: 'en',
    pitch: 1.0,
    rate: 0.9, // Slightly slower for clarity while riding
};

class VoiceService {
    private isMuted: boolean = false;

    setMuted(muted: boolean) {
        this.isMuted = muted;
        if (muted) {
            Speech.stop();
        }
    }

    getMuted() {
        return this.isMuted;
    }

    async speak(text: string) {
        if (this.isMuted) return;

        try {
            // Stop previous speech to prioritize new alert
            const isSpeaking = await Speech.isSpeakingAsync();
            if (isSpeaking) {
                await Speech.stop();
            }

            Speech.speak(text, DEFAULT_OPTIONS);
        } catch (error) {
            console.warn("Speech error:", error);
        }
    }

    announceHazard(type: string) {
        // "Caution: Pothole reported ahead."
        this.speak(`Caution: ${type} reported ahead.`);
    }

    announceRideStart() {
        this.speak("Ride started. Drive safe and keep your eyes on the road.");
    }

    announceRiderStatus(name: string, status: string) {
        if (status === 'stopped') {
            this.speak(`Alert: ${name} has stopped.`);
        } else if (status === 'sos') {
            this.speak(`Emergency! ${name} signaled SOS!`);
        }
    }

    announceNavigation(direction: string) {
        this.speak(direction);
    }
}

export const voiceService = new VoiceService();
