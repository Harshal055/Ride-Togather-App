import { Accelerometer, Gyroscope } from 'expo-sensors';
import { Subscription } from 'expo-sensors/build/DeviceSensor';

export interface TripRankStats {
    hardBrakingCount: number;
    hardAccelerationCount: number;
    sharpCorneringCount: number;
    laneChangeCount: number;
    idleTimeSeconds: number; // Will be tracked via GPS externally or updated here
    maxSpeedKmH: number;
    avgSpeedKmH: number;
    totalDistanceKm: number;
    durationSeconds: number;
    drivingScore: number;
}

class TripRankServiceClass {
    private isTracking = false;
    private accSub: Subscription | null = null;
    private gyroSub: Subscription | null = null;

    private stats: TripRankStats = this.getInitialStats();
    
    // Cooldowns to prevent multiple triggers for the same event
    private lastBrakeTime = 0;
    private lastAccelTime = 0;
    private lastCornerTime = 0;
    private lastLaneChangeTime = 0;

    private getInitialStats(): TripRankStats {
        return {
            hardBrakingCount: 0,
            hardAccelerationCount: 0,
            sharpCorneringCount: 0,
            laneChangeCount: 0,
            idleTimeSeconds: 0,
            maxSpeedKmH: 0,
            avgSpeedKmH: 0,
            totalDistanceKm: 0,
            durationSeconds: 0,
            drivingScore: 100
        };
    }

    startTracking() {
        if (this.isTracking) return;
        this.isTracking = true;
        this.stats = this.getInitialStats();

        // Update every 500ms for battery efficiency
        Accelerometer.setUpdateInterval(500);
        Gyroscope.setUpdateInterval(500);

        this.accSub = Accelerometer.addListener(({ x, y, z }) => {
            const now = Date.now();
            // G-force calculation (simplified)
            // Y-axis typically correlates to forward/backward acceleration when phone is mounted vertically
            // Z-axis if flat. We will look for large spikes in combined non-gravity forces.
            const gForce = Math.sqrt(x * x + y * y + z * z);
            
            // Note: In a real app, this requires complex sensor fusion to separate gravity.
            // This is a simplified heuristic model.
            
            // Hard Braking (e.g. sharp deceleration spike)
            if (y < -0.6 && now - this.lastBrakeTime > 3000) {
                this.stats.hardBrakingCount++;
                this.lastBrakeTime = now;
            }
            
            // Hard Acceleration
            if (y > 0.6 && now - this.lastAccelTime > 3000) {
                this.stats.hardAccelerationCount++;
                this.lastAccelTime = now;
            }
        });

        this.gyroSub = Gyroscope.addListener(({ x, y, z }) => {
            const now = Date.now();
            // Rotation around Z axis (turning)
            const rotationRate = Math.abs(z);
            
            if (rotationRate > 1.5 && now - this.lastCornerTime > 4000) {
                this.stats.sharpCorneringCount++;
                this.lastCornerTime = now;
            } else if (rotationRate > 0.5 && rotationRate <= 1.0 && now - this.lastLaneChangeTime > 5000) {
                // Subtle swerve (Mocking lane change detection)
                this.stats.laneChangeCount++;
                this.lastLaneChangeTime = now;
            }
        });
    }

    // External inputs from RideService location loop
    updateSpeedAndDistance(speedKmh: number, distanceDeltaKm: number) {
        if (!this.isTracking) return;
        
        if (speedKmh > this.stats.maxSpeedKmH) {
            this.stats.maxSpeedKmH = speedKmh;
        }
        
        if (speedKmh < 3) {
            // Roughly idle
            this.stats.idleTimeSeconds += 5; // Assuming 5 sec intervals
        }

        this.stats.totalDistanceKm += distanceDeltaKm;
    }

    stopTracking(durationSeconds: number): TripRankStats {
        this.isTracking = false;
        if (this.accSub) this.accSub.remove();
        if (this.gyroSub) this.gyroSub.remove();
        
        this.accSub = null;
        this.gyroSub = null;

        this.stats.durationSeconds = durationSeconds;
        this.stats.avgSpeedKmH = durationSeconds > 0 ? (this.stats.totalDistanceKm / (durationSeconds / 3600)) : 0;

        this.calculateScore();

        return { ...this.stats };
    }

    private calculateScore() {
        // Start at 100, deduct points for aggressive behavior
        let score = 100;
        
        score -= (this.stats.hardBrakingCount * 5);
        score -= (this.stats.hardAccelerationCount * 3);
        score -= (this.stats.sharpCorneringCount * 4);
        
        // Speeding penalties (basic heuristic based on max speed)
        if (this.stats.maxSpeedKmH > 120) score -= 10;
        else if (this.stats.maxSpeedKmH > 100) score -= 5;

        // Ensure score stays between 0 and 100
        this.stats.drivingScore = Math.max(0, Math.min(100, Math.round(score)));
    }
    
    getStats() {
        return { ...this.stats };
    }
}

export const TripRankService = new TripRankServiceClass();
