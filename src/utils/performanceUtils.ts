export type PerKmSplit = {
    kmIndex: number;
    startTimeMs: number;
    endTimeMs: number;
    durationSec: number;
    avgSpeedKmh: number;
    paceSecPerKm: number;
};

export type RankTier = 'NONE' | 'BRONZE' | 'SILVER' | 'GOLD';

export type RollingSpeedState = {
    samples: { t: number; speedMps: number }[];
    windowMs: number;
};

export const initRollingSpeedState = (windowMs = 15000): RollingSpeedState => ({
    samples: [],
    windowMs,
});

export const updateRollingAverageSpeedMps = (
    state: RollingSpeedState,
    timestampMs: number,
    rawSpeedMps: number
): number => {
    const safeSpeed = Number.isFinite(rawSpeedMps) && rawSpeedMps > 0 ? rawSpeedMps : 0;
    state.samples.push({ t: timestampMs, speedMps: safeSpeed });

    const cutoff = timestampMs - state.windowMs;
    while (state.samples.length > 0 && state.samples[0].t < cutoff) {
        state.samples.shift();
    }

    if (state.samples.length === 0) return 0;
    const sum = state.samples.reduce((acc, item) => acc + item.speedMps, 0);
    return sum / state.samples.length;
};

export const mpsToKmh = (mps: number) => mps * 3.6;

export const paceSecPerKmFromMps = (mps: number) => {
    if (mps <= 0) return Infinity;
    return 1000 / mps;
};

export const computeCurrentEtaSec = (remainingMeters: number, rollingSpeedMps: number) => {
    if (rollingSpeedMps <= 0) return Infinity;
    return remainingMeters / rollingSpeedMps;
};

export const computeBeatClockDeltaSec = (
    targetTotalSec: number,
    elapsedSec: number,
    remainingMeters: number,
    rollingSpeedMps: number
) => {
    const etaSec = computeCurrentEtaSec(remainingMeters, rollingSpeedMps);
    const projectedFinishSec = elapsedSec + etaSec;
    return projectedFinishSec - targetTotalSec;
};

export const formatSignedClock = (deltaSec: number) => {
    if (!Number.isFinite(deltaSec)) return '--:--';
    const sign = deltaSec > 0 ? '+' : '-';
    const abs = Math.abs(Math.round(deltaSec));
    const mm = Math.floor(abs / 60);
    const ss = abs % 60;
    return `${sign} ${mm}:${String(ss).padStart(2, '0')}`;
};

export const maybeCreateKmSplits = (
    newDistanceMeters: number,
    nowMs: number,
    splitStartMs: number,
    lastSplitKmIndex: number,
    rollingSpeedMps: number
) => {
    const created: PerKmSplit[] = [];
    let kmIndex = lastSplitKmIndex;
    let nextSplitStartMs = splitStartMs;

    while ((kmIndex + 1) * 1000 <= newDistanceMeters) {
        const nextKm = kmIndex + 1;
        const durationSec = Math.max(1, Math.round((nowMs - nextSplitStartMs) / 1000));
        created.push({
            kmIndex: nextKm,
            startTimeMs: nextSplitStartMs,
            endTimeMs: nowMs,
            durationSec,
            avgSpeedKmh: Math.round(mpsToKmh(rollingSpeedMps) * 10) / 10,
            paceSecPerKm: Math.round(paceSecPerKmFromMps(rollingSpeedMps)),
        });
        kmIndex = nextKm;
        nextSplitStartMs = nowMs;
    }

    return { created, nextSplitStartMs, nextKmIndex: kmIndex };
};

export const computeFinalTimeSavedSec = (targetSec: number, actualSec: number) => targetSec - actualSec;

export const computeRank = (timeSavedSec: number): { points: number; tier: RankTier } => {
    if (timeSavedSec <= 0) return { points: 0, tier: 'NONE' };
    if (timeSavedSec >= 360) return { points: 100, tier: 'GOLD' };
    if (timeSavedSec >= 180) return { points: 60, tier: 'SILVER' };
    if (timeSavedSec >= 60) return { points: 30, tier: 'BRONZE' };
    return { points: 10, tier: 'BRONZE' };
};

export const formatDuration = (totalSec: number) => {
    if (!Number.isFinite(totalSec)) return '--:--';
    const safe = Math.max(0, Math.round(totalSec));
    const hh = Math.floor(safe / 3600);
    const mm = Math.floor((safe % 3600) / 60);
    const ss = safe % 60;
    if (hh > 0) return `${hh}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
    return `${mm}:${String(ss).padStart(2, '0')}`;
};
