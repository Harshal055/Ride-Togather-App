import * as Location from 'expo-location';
import * as Localization from 'expo-localization';
import { Logger } from './LoggerService';

class RegionService {
    private allowedCountries: string[] = [];
    private userCountry: string | null = null;

    public updateConfig(config: { allowedCountries: string[] }) {
        this.allowedCountries = config.allowedCountries || [];
    }

    /**
     * Detect user's country via GPS or device locale fallback
     */
    public async detectCountry(): Promise<string | null> {
        try {
            const { status } = await Location.requestForegroundPermissionsAsync();
            if (status === 'granted') {
                const location = await Location.getCurrentPositionAsync({});
                const [address] = await Location.reverseGeocodeAsync({
                    latitude: location.coords.latitude,
                    longitude: location.coords.longitude
                });

                if (address && address.isoCountryCode) {
                    this.userCountry = address.isoCountryCode.toUpperCase();
                    Logger.info(`Country detected via GPS: ${this.userCountry}`);
                    return this.userCountry;
                }
            }
        } catch (error) {
            Logger.warn('GPS country detection failed, falling back to locale', error);
        }

        // Fallback to device locale
        const locales = Localization.getLocales();
        if (locales && locales[0] && locales[0].regionCode) {
            this.userCountry = locales[0].regionCode.toUpperCase();
            Logger.info(`Country detected via Locale: ${this.userCountry}`);
            return this.userCountry;
        }

        return null;
    }

    public isCountryAllowed(): boolean {
        // If no restrictions are set, allow all
        if (this.allowedCountries.length === 0) return true;
        if (!this.userCountry) return true; // Default to allow if detection pending

        return this.allowedCountries.includes(this.userCountry);
    }

    public getUserCountry(): string | null {
        return this.userCountry;
    }
}

export const Region = new RegionService();
