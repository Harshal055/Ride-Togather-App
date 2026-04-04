import { auth } from '../firebase/firebaseConfig';

type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';
type LogMeta = Record<string, unknown>;

class LoggerService {
    private logLevel: LogLevel = 'INFO';
    private debugUserIds: string[] = [];

    private formatMeta(meta?: any) {
        if (!meta || Object.keys(meta).length === 0) return '';
        try {
            return ` ${JSON.stringify(meta)}`;
        } catch {
            return ' {"meta":"unserializable"}';
        }
    }

    // This will be called from SettingsContext whenever analytics config changes
    public updateConfig(config: { logLevel: LogLevel, debugUserIds: string[] }) {
        this.logLevel = config.logLevel;
        this.debugUserIds = config.debugUserIds || [];
        console.log(`[LoggerService] Config updated: Level=${this.logLevel}, DebugUsers=${this.debugUserIds.length}`);
    }

    private shouldLog(level: LogLevel): boolean {
        // If user is in debugUserIds, always log everything
        const currentUserId = auth.currentUser?.uid;
        if (currentUserId && this.debugUserIds.includes(currentUserId)) {
            return true;
        }

        const levels: LogLevel[] = ['DEBUG', 'INFO', 'WARN', 'ERROR'];
        return levels.indexOf(level) >= levels.indexOf(this.logLevel);
    }

    public debug(message: string, meta?: any, ...args: any[]) {
        if (this.shouldLog('DEBUG')) console.log(`[DEBUG] ${message}${this.formatMeta(meta)}`, ...args);
    }

    public info(message: string, meta?: any, ...args: any[]) {
        if (this.shouldLog('INFO')) console.info(`[INFO] ${message}${this.formatMeta(meta)}`, ...args);
    }

    public warn(message: string, meta?: any, ...args: any[]) {
        if (this.shouldLog('WARN')) console.warn(`[WARN] ${message}${this.formatMeta(meta)}`, ...args);
    }

    public error(message: string, error?: any, meta?: any, ...args: any[]) {
        if (this.shouldLog('ERROR')) {
            console.error(`[ERROR] ${message}${this.formatMeta(meta)}`, error, ...args);
            // Here you would integrate with Sentry or Crashlytics if enabled
        }
    }
}

export const Logger = new LoggerService();
