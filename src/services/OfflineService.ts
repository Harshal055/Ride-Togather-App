/**
 * Offline Service - Handles location buffering when network is unavailable
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { Logger } from './LoggerService';
import { Telemetry } from './TelemetryService';

const OFFLINE_QUEUE_KEY = '@offline_location_queue';
const MAX_QUEUE_SIZE = 500; // Maximum buffered locations
const UPLOAD_BATCH_SIZE = 10; // Maximum locations per batch upload
const UPLOAD_BATCH_DELAY_MS = 500; // Delay between batch uploads to prevent Firestore overload

interface BufferedLocation {
    rideId: string;
    userId: string;
    latitude: number;
    longitude: number;
    heading: number;
    speed: number;
    timestamp: number;
    displayName?: string;
    photoURL?: string;
    batteryLevel?: number;
}

class OfflineService {
    private isOnline: boolean = true;
    private queue: BufferedLocation[] = [];
    private uploadCallback?: (locations: BufferedLocation[]) => Promise<void>;
    private unsubscribeNetInfo?: () => void;
    private isUploading: boolean = false; // Prevent concurrent uploads

    /**
     * Initialize the offline service
     * @param uploadCallback Function to call when uploading buffered data
     */
    async initialize(uploadCallback: (locations: BufferedLocation[]) => Promise<void>) {
        this.uploadCallback = uploadCallback;

        // Load existing queue from storage
        await this.loadQueue();

        // Monitor network connectivity
        this.unsubscribeNetInfo = NetInfo.addEventListener(state => {
            const wasOffline = !this.isOnline;
            this.isOnline = state.isConnected ?? false;

            Logger.info('Network status changed', { online: this.isOnline });
            Telemetry.trackEvent('network_status_changed', { online: this.isOnline });

            // If we just came back online, upload buffered data
            if (wasOffline && this.isOnline && this.queue.length > 0) {
                Logger.info('Back online; uploading buffered locations', { queueSize: this.queue.length });
                this.uploadBufferedLocations();
            }
        });
    }

    /**
     * Add location to buffer or upload immediately
     */
    async addLocation(location: BufferedLocation): Promise<boolean> {
        if (this.isOnline) {
            // Online - try to upload immediately
            try {
                if (this.uploadCallback) {
                    await this.uploadCallback([location]);
                }
                return true;
            } catch (error) {
                Logger.error('Failed to upload location, buffering', error);
                // Fall through to buffering
            }
        }

        // Offline or upload failed - buffer the location
        this.queue.push(location);

        // Limit queue size
        if (this.queue.length > MAX_QUEUE_SIZE) {
            this.queue = this.queue.slice(-MAX_QUEUE_SIZE);
            Logger.warn('Location queue exceeded max size, dropping oldest entries', { maxSize: MAX_QUEUE_SIZE });
        }

        // Save to persistent storage
        await this.saveQueue();
        Logger.debug('Buffered location', { queueSize: this.queue.length });

        return false;
    }

    /**
     * Upload all buffered locations in batches to prevent Firestore overload
     */
    private async uploadBufferedLocations() {
        if (!this.uploadCallback || this.queue.length === 0 || this.isUploading) return;

        this.isUploading = true;
        const locationsToUpload = [...this.queue];
        let successfulUploads = 0;

        try {
            // Upload in batches with delay to prevent "Write stream exhausted" error
            for (let i = 0; i < locationsToUpload.length; i += UPLOAD_BATCH_SIZE) {
                const batch = locationsToUpload.slice(i, i + UPLOAD_BATCH_SIZE);

                try {
                    await this.uploadCallback(batch);
                    successfulUploads += batch.length;

                    // Remove successfully uploaded locations from queue
                    this.queue = this.queue.slice(batch.length);
                    await this.saveQueue();

                    Logger.info('Uploaded buffered batch', {
                        batchIndex: Math.floor(i / UPLOAD_BATCH_SIZE) + 1,
                        batchTotal: Math.ceil(locationsToUpload.length / UPLOAD_BATCH_SIZE),
                        batchSize: batch.length,
                    });

                    // Add delay between batches to prevent overwhelming Firestore
                    if (i + UPLOAD_BATCH_SIZE < locationsToUpload.length) {
                        await new Promise(resolve => setTimeout(resolve, UPLOAD_BATCH_DELAY_MS));
                    }
                } catch (batchError) {
                    Logger.error('Failed to upload buffered batch', batchError, { batchStartIndex: i });
                    // Stop uploading on error, remaining locations stay in queue
                    break;
                }
            }

            Logger.info('Buffered upload finished', { successfulUploads, total: locationsToUpload.length });
            Telemetry.trackEvent('offline_buffer_upload_finished', { successfulUploads, total: locationsToUpload.length });
        } catch (error) {
            Logger.error('Failed to upload buffered locations', error);
        } finally {
            this.isUploading = false;
        }
    }

    /**
     * Load queue from persistent storage
     */
    private async loadQueue() {
        try {
            const data = await AsyncStorage.getItem(OFFLINE_QUEUE_KEY);
            if (data) {
                this.queue = JSON.parse(data);
                Logger.info('Loaded buffered locations from storage', { queueSize: this.queue.length });
            }
        } catch (error) {
            Logger.error('Failed to load offline queue', error);
            this.queue = [];
        }
    }

    /**
     * Save queue to persistent storage
     */
    private async saveQueue() {
        try {
            await AsyncStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(this.queue));
        } catch (error) {
            Logger.error('Failed to save offline queue', error);
        }
    }

    /**
     * Get current queue size
     */
    getQueueSize(): number {
        return this.queue.length;
    }

    /**
     * Check if currently online
     */
    isNetworkOnline(): boolean {
        return this.isOnline;
    }

    /**
     * Manually trigger upload (for testing or force sync)
     */
    async forceUpload() {
        if (this.isOnline && this.queue.length > 0) {
            await this.uploadBufferedLocations();
        }
    }

    /**
     * Clear all buffered data
     */
    async clearQueue() {
        this.queue = [];
        await AsyncStorage.removeItem(OFFLINE_QUEUE_KEY);
        Logger.info('Offline queue cleared');
    }

    /**
     * Cleanup and stop monitoring
     */
    cleanup() {
        if (this.unsubscribeNetInfo) {
            this.unsubscribeNetInfo();
        }
    }
}

// Export singleton instance
export const offlineService = new OfflineService();
export type { BufferedLocation };
