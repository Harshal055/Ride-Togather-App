import { Audio } from 'expo-av';
import { db, storage } from '../firebase/firebaseConfig';
import { collection, addDoc, onSnapshot, query, orderBy, limit, serverTimestamp } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';

export interface VoiceDrop {
    id?: string;
    senderId: string;
    senderName: string;
    audioUrl: string;
    duration: number;
    timestamp: any;
}

class VoiceDropService {
    private recording: Audio.Recording | null = null;
    private sound: Audio.Sound | null = null;
    private unsubscribe: (() => void) | null = null;
    private lastPlayedId: string | null = null;
    private isPlaying: boolean = false;
    private playQueue: VoiceDrop[] = [];
    private isRecordingIntent: boolean = false;
    private seenDrops: Set<string> = new Set();

    async requestPermissions() {
        try {
            const { status } = await Audio.requestPermissionsAsync();
            if (status !== 'granted') {
                console.warn('Microphone permission not granted');
            }
            // Set audio mode for playback and recording
            await Audio.setAudioModeAsync({
                allowsRecordingIOS: true,
                playsInSilentModeIOS: true,
                staysActiveInBackground: true,
                shouldDuckAndroid: true,
                playThroughEarpieceAndroid: false
            });
        } catch (err) {
            console.error('Failed to get audio permissions', err);
        }
    }

    async startRecording() {
        this.isRecordingIntent = true;
        try {
            await this.requestPermissions();
            // Clear any active recording just in case
            if (this.recording) {
                try {
                    const status = await this.recording.getStatusAsync();
                    if (status.canRecord) {
                        await this.recording.stopAndUnloadAsync();
                    }
                } catch (e) { }
                this.recording = null;
            }

            if (!this.isRecordingIntent) return;

            const { recording } = await Audio.Recording.createAsync(
                Audio.RecordingOptionsPresets.HIGH_QUALITY
            );

            if (!this.isRecordingIntent) {
                // User pressed out before we got to assign it
                await recording.stopAndUnloadAsync().catch(e => console.warn(e));
                return;
            }

            this.recording = recording;
        } catch (err) {
            console.error('Failed to start recording', err);
            this.isRecordingIntent = false;
        }
    }

    async stopRecordingAndSend(rideId: string, senderId: string, senderName: string) {
        this.isRecordingIntent = false;
        const recordingToStop = this.recording;
        this.recording = null; // Clear straight away to prevent double calls

        if (!recordingToStop) return;

        try {
            let status = await recordingToStop.getStatusAsync();
            if (!status.isDoneRecording) {
                await recordingToStop.stopAndUnloadAsync().catch(e => {
                    // Might already be unloaded, which is fine
                });
                status = await recordingToStop.getStatusAsync();
            }

            const uri = recordingToStop.getURI();

            if (!uri) return;

            // Optional: Discard very short accidental taps
            if (status.durationMillis < 500) {
                return;
            }

            // Upload to Storage
            const response = await fetch(uri);
            const blob = await response.blob();
            const fileName = `voiceDrops/${rideId}/${Date.now()}_${senderId}.m4a`;
            const storageRef = ref(storage, fileName);

            let downloadUrl = '';
            for (let attempt = 1; attempt <= 3; attempt++) {
                try {
                    await uploadBytes(storageRef, blob);
                    downloadUrl = await getDownloadURL(storageRef);
                    break;
                } catch (e) {
                    if (attempt === 3) throw e;
                    await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
                }
            }

            if (!downloadUrl) throw new Error("Voice drop upload failed after 3 attempts");

            // Save Metadata to Firestore
            const dropsRef = collection(db, 'rides', rideId, 'voiceDrops');
            await addDoc(dropsRef, {
                senderId,
                senderName,
                audioUrl: downloadUrl,
                duration: status.durationMillis,
                timestamp: serverTimestamp()
            });

        } catch (err) {
            console.error('Failed to stop recording & send', err);
        }
    }

    cancelRecording() {
        this.isRecordingIntent = false;
        if (this.recording) {
            this.recording.stopAndUnloadAsync().catch(console.warn);
            this.recording = null;
        }
    }

    subscribeToVoiceDrops(rideId: string, currentUserId: string, onReceive?: (drop: VoiceDrop) => void) {
        if (this.unsubscribe) {
            this.unsubscribe();
        }

        const dropsRef = collection(db, 'rides', rideId, 'voiceDrops');
        const q = query(dropsRef, orderBy('timestamp', 'desc'), limit(1)); // Only care about latest

        // Note: When you first join, it might trigger the listener with the *last* message sent.
        // We handle this by checking if it's new.
        let initialLoad = true;

        this.unsubscribe = onSnapshot(q, (snapshot) => {
            snapshot.docChanges().forEach((change) => {
                // Ignore initial load hits OR drops sent by the current user (don't play your own voice back)
                if (change.type === 'added') {
                    const data = change.doc.data() as VoiceDrop;
                    data.id = change.doc.id;

                    if (initialLoad) return; // Skip old messages on page load
                    if (data.senderId === currentUserId) return; // Skip own messages
                    if (this.seenDrops.has(data.id!)) return; // Dedupe

                    this.seenDrops.add(data.id!);
                    this.playQueue.push(data);
                    if (onReceive) onReceive(data);
                    this.processQueue();
                }
            });
            initialLoad = false;
        });
    }

    private async processQueue() {
        if (this.isPlaying || this.playQueue.length === 0) return;

        this.isPlaying = true;
        const nextDrop = this.playQueue.shift();

        if (nextDrop) {
            try {
                this.lastPlayedId = nextDrop.id || null;
                const { sound } = await Audio.Sound.createAsync(
                    { uri: nextDrop.audioUrl },
                    { shouldPlay: true }
                );
                this.sound = sound;

                sound.setOnPlaybackStatusUpdate((status) => {
                    if (status.isLoaded && status.didJustFinish) {
                        sound.unloadAsync();
                        this.sound = null;
                        this.isPlaying = false;
                        this.processQueue(); // Check for next
                    }
                });
            } catch (err) {
                console.error("Failed to play voice drop", err);
                this.isPlaying = false;
                this.processQueue();
            }
        } else {
            this.isPlaying = false;
        }
    }

    cleanup() {
        if (this.unsubscribe) {
            this.unsubscribe();
            this.unsubscribe = null;
        }
        if (this.recording) {
            this.recording.stopAndUnloadAsync().catch(console.warn);
        }
        if (this.sound) {
            this.sound.unloadAsync().catch(console.warn);
        }
    }
}

export const voiceDropService = new VoiceDropService();
