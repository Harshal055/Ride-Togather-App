import { Logger } from './LoggerService';

type TelemetryPayload = Record<string, unknown>;

class TelemetryService {
    private enabled = true;
    private spans = new Map<string, number>();

    setEnabled(enabled: boolean) {
        this.enabled = enabled;
    }

    trackEvent(name: string, payload?: TelemetryPayload) {
        if (!this.enabled) return;
        Logger.info(`Telemetry:${name}`, payload);
    }

    startSpan(name: string, payload?: TelemetryPayload) {
        if (!this.enabled) return;
        this.spans.set(name, Date.now());
        Logger.debug(`SpanStart:${name}`, payload);
    }

    endSpan(name: string, payload?: TelemetryPayload) {
        if (!this.enabled) return;
        const startedAt = this.spans.get(name);
        const durationMs = startedAt ? Date.now() - startedAt : undefined;
        if (startedAt) this.spans.delete(name);
        Logger.info(`SpanEnd:${name}`, { ...payload, durationMs });
    }
}

export const Telemetry = new TelemetryService();
