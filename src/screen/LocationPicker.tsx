import React, { useState, useEffect, useRef, useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, ActivityIndicator, TextInput, FlatList, Keyboard } from 'react-native';
import MapView, { PROVIDER_GOOGLE } from '../utils/nativeMaps';
import type { Region } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, MapPin, Check, Search } from 'lucide-react-native';
import * as Location from 'expo-location';
import { useTheme } from '../context/ThemeContext';
import { darkMapStyle } from '../utils/mapStyles';
import { getPlacePredictions } from '../utils/mapUtils';

export default function LocationPicker({ navigation, route }: any) {
    const insets = useSafeAreaInsets();
    const mapRef = useRef<any>(null);
    const { theme, colors } = useTheme();
    const [selectedCoord, setSelectedCoord] = useState<any>(null);
    const [address, setAddress] = useState<string>("Move map to select");
    const [loading, setLoading] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [searchResults, setSearchResults] = useState<any[]>([]);
    const [searching, setSearching] = useState(false);
    const searchTimerRef = useRef<NodeJS.Timeout | null>(null);

    // Default region (fallback)
    const [region, setRegion] = useState<Region>({
        latitude: 37.78825,
        longitude: -122.4324,
        latitudeDelta: 0.0922,
        longitudeDelta: 0.0421,
    });

    const styles = useMemo(() => createStyles(colors), [colors]);

    const customMapStyle = theme === 'dark' ? darkMapStyle : undefined;
    const mapThemeKey = theme === 'dark' ? 'dark' : 'light';

    const buildAddressFromGeocode = (geo: any) => {
        if (!geo) return 'Pinned location';

        const line1 = [geo.name, geo.streetNumber, geo.street]
            .filter(Boolean)
            .join(' ')
            .trim();
        const line2 = [geo.district || geo.subregion, geo.city || geo.region]
            .filter(Boolean)
            .join(', ')
            .trim();
        const combined = [line1, line2].filter(Boolean).join(', ').trim();

        // Avoid showing only Plus Codes such as "CRPH+X6J" as the final destination label.
        if (/^[A-Z0-9]{4,}\+[A-Z0-9]{2,}/i.test(combined)) {
            return line2 || 'Pinned location';
        }

        return combined || 'Pinned location';
    };

    // Initial Location or Passed Location
    useEffect(() => {
        const initMap = async () => {
            // 1. Check if location passed via params (from Search)
            if (route.params?.selectedLocation) {
                console.log("LocationPicker: Received params", route.params.selectedLocation);
                const loc = route.params.selectedLocation;
                const newRegion = {
                    latitude: parseFloat(loc.latitude), // Ensure number
                    longitude: parseFloat(loc.longitude),
                    latitudeDelta: 0.005,
                    longitudeDelta: 0.005
                };
                // Set state effectively
                setRegion(newRegion);
                setSelectedCoord({ latitude: newRegion.latitude, longitude: newRegion.longitude });
                setAddress(loc.address || loc.name || `Pinned location (${newRegion.latitude.toFixed(5)}, ${newRegion.longitude.toFixed(5)})`);

                // Force map update if ref exists, but region state is primary
                if (mapRef.current) {
                    mapRef.current.animateToRegion(newRegion, 100);
                }

                // Clear consumed param to avoid re-applying when screen re-focuses.
                navigation.setParams({ selectedLocation: undefined });
                return;
            }

            // 2. Default to Current Location
            const { status } = await Location.requestForegroundPermissionsAsync();
            if (status !== 'granted') return;

            try {
                const loc = await Location.getCurrentPositionAsync({});
                const newRegion = {
                    latitude: loc.coords.latitude,
                    longitude: loc.coords.longitude,
                    latitudeDelta: 0.01,
                    longitudeDelta: 0.01
                };

                setRegion(newRegion);
                setSelectedCoord(loc.coords);

                if (mapRef.current) {
                    mapRef.current.animateToRegion(newRegion, 1000);
                }
            } catch (e) { console.log('LocationPicker init error', e); }
        };

        initMap();
    }, [route.params?.selectedLocation]);

    const onRegionChangeComplete = async (newRegion: Region) => {
        // Debounce or just check center
        setSelectedCoord({ latitude: newRegion.latitude, longitude: newRegion.longitude });
        setRegion(newRegion);

        setLoading(true);
        try {
            const result = await Location.reverseGeocodeAsync({
                latitude: newRegion.latitude,
                longitude: newRegion.longitude
            });

            if (result.length > 0) {
                const r = result[0];
                setAddress(buildAddressFromGeocode(r));
            } else {
                setAddress('Pinned location');
            }
        } catch (e) {
            setAddress('Pinned location');
        } finally {
            setLoading(false);
        }
    };

    const runSearch = async (text: string) => {
        if (!text || text.trim().length < 2) {
            setSearchResults([]);
            return;
        }

        setSearching(true);
        try {
            const predictions = await getPlacePredictions(
                text.trim(),
                selectedCoord?.latitude || region.latitude,
                selectedCoord?.longitude || region.longitude
            );
            setSearchResults(predictions);
        } catch {
            setSearchResults([]);
        } finally {
            setSearching(false);
        }
    };

    const handleSearchChange = (text: string) => {
        setSearchQuery(text);
        if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
        searchTimerRef.current = setTimeout(() => {
            runSearch(text);
        }, 250);
    };

    const handleInlineSelect = (item: any) => {
        const lat = Number(item.latitude);
        const lng = Number(item.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

        const newRegion = {
            latitude: lat,
            longitude: lng,
            latitudeDelta: 0.005,
            longitudeDelta: 0.005,
        };

        setRegion(newRegion);
        setSelectedCoord({ latitude: lat, longitude: lng });
        setAddress(item.address || item.name || 'Pinned location');
        setSearchQuery(item.name || item.address || '');
        setSearchResults([]);
        Keyboard.dismiss();

        if (mapRef.current) {
            mapRef.current.animateToRegion(newRegion, 500);
        }
    };

    const handleConfirm = () => {
        const targetScreen = route.params?.finalScreen || 'CreateRide';
        const selectedLocation = {
            latitude: Number(selectedCoord?.latitude || region.latitude),
            longitude: Number(selectedCoord?.longitude || region.longitude),
            address,
            name: address,
            id: `pin_${Date.now()}`,
        };

        if (targetScreen === 'MapScreen') {
            navigation.navigate('MapScreen', {
                selectedLocation,
                initialDestination: selectedLocation,
                action: route.params?.action,
            });
            return;
        }

        navigation.navigate({
            name: targetScreen,
            params: {
                selectedLocation,
                action: route.params?.action,
            },
            merge: true,
        });
    };

    const handleSearchSelect = (details: any) => {
        const lat = details?.geometry?.location?.lat ?? details?.latitude;
        const lng = details?.geometry?.location?.lng ?? details?.longitude;
        if (lat === undefined || lng === undefined) return;

        const newRegion = {
            latitude: lat,
            longitude: lng,
            latitudeDelta: 0.005,
            longitudeDelta: 0.005,
        };

        if (mapRef.current) {
            mapRef.current.animateToRegion(newRegion, 1000);
        } else {
            setRegion(newRegion);
        }

        setSelectedCoord({ latitude: lat, longitude: lng });
        setAddress(details.formatted_address || details.address || details.name || 'Pinned location');
    };

    return (
        <View style={styles.container}>
            <MapView
                key={mapThemeKey}
                ref={mapRef}
                style={styles.map}
                provider={PROVIDER_GOOGLE}
                customMapStyle={customMapStyle as any}
                initialRegion={region}
                onRegionChangeComplete={onRegionChangeComplete}
                showsUserLocation={true}
                showsMyLocationButton={false}
            />

            <View style={styles.centerMarker}>
                <MapPin size={40} color={colors.primary} fill={colors.background} />
            </View>

            <View style={[styles.bottomCard, { paddingBottom: insets.bottom + 20 }]}>
                <Text style={styles.label}>SELECTED DESTINATION</Text>
                <View style={styles.addressBox}>
                    {loading ? (
                        <ActivityIndicator color={colors.primary} />
                    ) : (
                        <Text style={styles.addressText} numberOfLines={2}>{address}</Text>
                    )}
                </View>

                <Pressable style={styles.confirmBtn} onPress={handleConfirm}>
                    <Text style={styles.confirmText}>CONFIRM LOCATION</Text>
                    <Check size={20} color={colors.background} />
                </Pressable>
            </View>

            <View style={[styles.searchOverlay, { top: insets.top + 20 }]}>
                <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <ArrowLeft size={24} color={colors.text} />
                </Pressable>
                <View style={{ flex: 1 }}>
                    <View style={[styles.searchBar, { backgroundColor: colors.surface, borderColor: colors.border }]}> 
                        <Search size={20} color={colors.textSecondary} style={{ marginRight: 10 }} />
                        <TextInput
                            style={styles.searchInput}
                            placeholder="Search location..."
                            placeholderTextColor={colors.textSecondary}
                            value={searchQuery}
                            onChangeText={handleSearchChange}
                            autoCapitalize="none"
                            autoCorrect={false}
                        />
                        {searching && <ActivityIndicator size="small" color={colors.primary} />}
                    </View>
                    {searchResults.length > 0 && (
                        <View style={[styles.searchResults, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                            <FlatList
                                data={searchResults}
                                keyExtractor={(item, index) => `${item.id || 'loc'}_${index}`}
                                keyboardShouldPersistTaps="handled"
                                renderItem={({ item }) => (
                                    <Pressable style={styles.searchItem} onPress={() => handleInlineSelect(item)}>
                                        <MapPin size={16} color={colors.primary} />
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.searchItemTitle} numberOfLines={1}>{item.name || 'Location'}</Text>
                                            <Text style={styles.searchItemSub} numberOfLines={1}>{item.address || ''}</Text>
                                        </View>
                                    </Pressable>
                                )}
                            />
                        </View>
                    )}
                </View>
            </View>
        </View>
    );
}

const createStyles = (colors: any) => StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    map: { flex: 1 },
    centerMarker: {
        position: 'absolute', top: '50%', left: '50%',
        marginTop: -35, marginLeft: -20,
        zIndex: 10, pointerEvents: 'none'
    },
    searchOverlay: {
        position: 'absolute', left: 20, right: 20, zIndex: 1000, elevation: 100,
        flexDirection: 'row', alignItems: 'flex-start', gap: 10
    },
    backBtn: {
        backgroundColor: colors.surface, padding: 12, borderRadius: 12, elevation: 5,
        height: 50, width: 50, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border
    },
    searchBar: {
        flex: 1, height: 50, borderRadius: 12, flexDirection: 'row', alignItems: 'center',
        paddingHorizontal: 16, elevation: 5, borderWidth: 1
    },
    searchInput: {
        flex: 1,
        color: colors.text,
        fontSize: 16,
        fontWeight: '500',
    },
    searchResults: {
        marginTop: 8,
        borderRadius: 12,
        borderWidth: 1,
        maxHeight: 260,
        overflow: 'hidden',
    },
    searchItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: 'rgba(255,255,255,0.12)',
    },
    searchItemTitle: {
        color: colors.text,
        fontSize: 14,
        fontWeight: '700',
    },
    searchItemSub: {
        color: colors.textSecondary,
        fontSize: 12,
        marginTop: 2,
    },
    bottomCard: {
        position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: colors.surface,
        borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, elevation: 20,
        borderTopWidth: 1, borderLeftWidth: 1, borderRightWidth: 1, borderColor: colors.border
    },
    label: { color: colors.textSecondary, fontWeight: 'bold', fontSize: 10, letterSpacing: 1, marginBottom: 10 },
    addressBox: { marginBottom: 20 },
    addressText: { color: colors.text, fontSize: 22, fontWeight: 'bold' },
    confirmBtn: {
        backgroundColor: colors.primary, paddingVertical: 18, borderRadius: 16,
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10
    },
    confirmText: { color: colors.background, fontWeight: '900', fontSize: 16, letterSpacing: 1 }
});
