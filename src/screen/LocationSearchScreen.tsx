import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, TextInput, FlatList, ActivityIndicator, Pressable, Keyboard, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { ArrowLeft, Search, MapPin, Clock, X, Home, Briefcase, Star, Plus } from 'lucide-react-native';
import { getPlacePredictions, searchNearbyPlaces } from '../utils/mapUtils';
import { getDistance, formatDistance } from '../utils/geoUtils';
import AsyncStorage from '@react-native-async-storage/async-storage';


const RECENT_SEARCHES_KEY = '@recent_searches';
const MAX_RECENTS = 5;

export default function LocationSearchScreen({ navigation, route }: any) {
    const { onSelect, placeholder = "Search destination...", initialQuery = "", openMapOnSelect = false } = route.params || {};
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();
    
    const [query, setQuery] = useState(initialQuery);
    const [results, setResults] = useState<any[]>([]);
    const [recents, setRecents] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [isAutocomplete, setIsAutocomplete] = useState(true); // true for predictions, false for Place Search results
    const [sessionToken, setSessionToken] = useState<string>('');
    const [savedLocs, setSavedLocs] = useState<{home: any, work: any}>({home: null, work: null});

    // Generate simple UUID for Session Token
    const generateToken = () => Math.random().toString(36).substring(2) + Date.now().toString(36);

    const styles = React.useMemo(() => createStyles(colors), [colors]);

    useEffect(() => {
        setSessionToken(generateToken());
        loadRecents();
        loadSaved();
    }, []);

    const loadSaved = async () => {
        try {
            const h = await AsyncStorage.getItem('@user_home');
            const w = await AsyncStorage.getItem('@user_work');
            setSavedLocs({
                home: h ? JSON.parse(h) : null,
                work: w ? JSON.parse(w) : null
            });
        } catch(e) {}
    };

    const saveHomeWork = async (type: 'home' | 'work', location: any) => {
        try {
            await AsyncStorage.setItem(`@user_${type}`, JSON.stringify(location));
            setSavedLocs(prev => ({...prev, [type]: location}));
        } catch(e) {}
    };

    const loadRecents = async () => {
        try {
            const json = await AsyncStorage.getItem(RECENT_SEARCHES_KEY);
            if (json) setRecents(JSON.parse(json));
        } catch (e) {
            console.error("Failed to load recents", e);
        }
    };

    const saveRecent = async (location: any) => {
        try {
            const newRecents = [location, ...recents.filter(r => r.id !== location.id)].slice(0, MAX_RECENTS);
            setRecents(newRecents);
            await AsyncStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(newRecents));
        } catch (e) {
            console.error("Failed to save recent", e);
        }
    };

    // Debounced search for Autocomplete
    const fetchPredictions = async (text: string) => {
        if (!text || text.length < 2) {
            setResults([]);
            return;
        }
        
        try {
            const { currentLocation } = route.params || {};
            // Pass lat/long from params for location biasing
            const predictions = await getPlacePredictions(
                text, 
                currentLocation?.latitude, 
                currentLocation?.longitude, 
                sessionToken
            );
            setResults(predictions);
            setIsAutocomplete(true);
        } catch (e) {
            console.error(e);
        }
    };
    
    // We need a stable debounced function
    const timerRef = useRef<NodeJS.Timeout | null>(null);

    const handleTextChange = useCallback((text: string) => {
        setQuery(text);
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => fetchPredictions(text), 300);
    }, []);

    const handleCategorySearch = useCallback(async (category: string) => {
        setQuery(category);
        setLoading(true);
        Keyboard.dismiss();
        try {
            const { currentLocation } = route.params || {};
            if (currentLocation) {
                const places = await searchNearbyPlaces(currentLocation.latitude, currentLocation.longitude, category);
                setResults(places);
                setIsAutocomplete(false);
            } else {
                fetchPredictions(category);
            }
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    }, [route.params]);

    const handleSelect = useCallback((item: any) => {
        setLoading(true);
        // Fire and forget save
        saveRecent(item).catch(e => console.warn(e));

        try {
            let details = { ...item }; // Clone to avoid mutation issues
            
            // Normalize Geometry if needed
            if ((!details.latitude || !details.longitude) && details.geometry?.location) {
                 details.latitude = details.geometry.location.lat;
                 details.longitude = details.geometry.location.lng;
            }

            // Validation Checking
            if (!details.latitude || !details.longitude) {
                Alert.alert("Invalid Location", "This location has no coordinates.");
                setLoading(false);
                return;
            }

            // CLEAN Params for next screen
            // Strictly select only serializable fields to avoid warnings
            const resolvedAddress = details.address || details.formatted_address || details.name || `Pinned location (${Number(details.latitude).toFixed(5)}, ${Number(details.longitude).toFixed(5)})`;
            const selectedLocation = {
                latitude: Number(details.latitude),
                longitude: Number(details.longitude),
                address: resolvedAddress,
                name: details.name || resolvedAddress,
                id: details.id || `place_${Date.now()}`,
            };

            const nextParams = {
                selectedLocation,
                finalScreen: route.params?.finalScreen || 'CreateRide',
                action: route.params?.action
            };

            if (onSelect) {
                onSelect(details);
                navigation.goBack();
            } else if (openMapOnSelect || route.params?.returnScreen === 'MapScreen' || route.params?.finalScreen === 'MapScreen') {
                navigation.navigate('MapScreen', {
                    ...nextParams,
                    initialDestination: nextParams.selectedLocation,
                });
            } else if (route.params?.returnScreen) {
                console.log(`Navigating to ${route.params.returnScreen} with`, JSON.stringify(nextParams));
                navigation.navigate({
                    name: route.params.returnScreen,
                    params: nextParams,
                    merge: true,
                });
            } else {
                console.warn("LocationSearch: Defaulting to LocationPicker");
                navigation.navigate('LocationPicker', {
                     ...nextParams,
                     finalScreen: 'CreateRide'
                });
            }
        } catch (e: any) {
            console.error("Selection Error", e);
            Alert.alert("Error", "Selection failed: " + e.message);
        } finally {
            setLoading(false);
        }
    }, [onSelect, navigation, recents, route.params]);

    const renderItem = useCallback(({ item }: { item: any }) => {
        const icon = isAutocomplete ? <MapPin size={20} color={colors.textSecondary} /> : <MapPin size={20} color={colors.primary} />;
        
        // ... (rest of renderItem logic same) ...
        let distStr = '';
        const { currentLocation } = route.params || {};
        
        if (currentLocation && item.latitude && item.longitude) {
             const dist = getDistance(currentLocation.latitude, currentLocation.longitude, item.latitude, item.longitude);
             distStr = ` • ${formatDistance(dist)}`;
        }

        return (
            <Pressable style={styles.resultItem} onPress={() => handleSelect(item)}>
                <View style={styles.iconBox}>
                    {icon}
                </View>
                <View style={styles.resultText}>
                    <Text style={styles.placeName}>{item.name}</Text>
                    <Text style={styles.placeAddr} numberOfLines={1}>{item.address || item.formatted_address} {distStr}</Text>
                </View>
            </Pressable>
        );
    }, [isAutocomplete, colors, handleSelect, route.params]);

    const renderRecent = useCallback(({ item }: { item: any }) => (
        <Pressable style={styles.resultItem} onPress={() => handleSelect(item)}>
            <View style={styles.iconBox}>
                <Clock size={20} color={colors.textSecondary} />
            </View>
            <View style={styles.resultText}>
                <Text style={styles.placeName}>{item.name}</Text>
                <Text style={styles.placeAddr} numberOfLines={1}>{item.address}</Text>
            </View>
        </Pressable>
    ), [colors, handleSelect]);

    const getItemLayout = useCallback((_: any, index: number) => ({
        length: 72,
        offset: 72 * index,
        index,
    }), []);

    const QuickChip = useCallback(({ label, icon }: any) => (
        <Pressable style={styles.chip} onPress={() => handleCategorySearch(label)}>
            <Text style={styles.chipText}>{icon} {label}</Text>
        </Pressable>
    ), [handleCategorySearch]);

    return (
        <View style={[styles.container, { paddingTop: insets.top }]}>
            <View style={styles.header}>
                <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <ArrowLeft size={24} color={colors.text} />
                </Pressable>
                <View style={styles.searchBox}>
                    <Search size={20} color={colors.textSecondary} />
                    <TextInput 
                        style={styles.input}
                        placeholder={placeholder}
                        placeholderTextColor={colors.textSecondary}
                        value={query}
                        onChangeText={handleTextChange}
                        autoFocus
                        returnKeyType="search"
                    />
                    {query.length > 0 && (
                        <Pressable onPress={() => { setQuery(''); setResults([]); }}>
                            <X size={20} color={colors.textSecondary} />
                        </Pressable>
                    )}
                </View>
            </View>

            {loading && <ActivityIndicator style={{ marginTop: 20 }} color={colors.primary} />}

            {!loading && results.length === 0 && query.length === 0 && (
                <View>
                     {/* Shortcuts Row */}
                     <View style={styles.shortcutsRow}>
                         <Pressable 
                            style={styles.shortcutBtn} 
                            onPress={() => savedLocs.home ? handleSelect(savedLocs.home) : Alert.alert("Set Home", "Search and select a location, it will be saved as Home.", [{text:"OK"}])} 
                            onLongPress={() => {
                                if(savedLocs.home) Alert.alert("Clear Home?", "Remove saved home address?", [{text:"Cancel"},{text:"Remove", onPress:async()=>{
                                    await AsyncStorage.removeItem('@user_home');
                                    setSavedLocs(p=>({...p, home:null}));
                                }}]);
                            }}
                        >
                             <View style={[styles.shortcutIcon, {backgroundColor: '#3B82F6'}]}>
                                 <Home size={18} color="#FFF" />
                             </View>
                             <Text style={styles.shortcutLabel}>{savedLocs.home ? "Home" : "Set Home"}</Text>
                         </Pressable>

                         <Pressable 
                            style={styles.shortcutBtn} 
                            onPress={() => savedLocs.work ? handleSelect(savedLocs.work) : Alert.alert("Set Work", "Search and select a location, it will be saved as Work.", [{text:"OK"}])}
                            onLongPress={() => {
                                if(savedLocs.work) Alert.alert("Clear Work?", "Remove saved work address?", [{text:"Cancel"},{text:"Remove", onPress:async()=>{
                                    await AsyncStorage.removeItem('@user_work');
                                    setSavedLocs(p=>({...p, work:null}));
                                }}]);
                            }}
                        >
                             <View style={[styles.shortcutIcon, {backgroundColor: '#F59E0B'}]}>
                                 <Briefcase size={18} color="#FFF" />
                             </View>
                             <Text style={styles.shortcutLabel}>{savedLocs.work ? "Work" : "Set Work"}</Text>
                         </Pressable>
                     </View>

                    {/* <View style={styles.chipsRow}>
                        <QuickChip label="Gas Station" icon="⛽" />
                        <QuickChip label="Restaurant" icon="🍴" />
                        <QuickChip label="Cafe" icon="☕" />
                        <QuickChip label="Hotel" icon="🏨" />
                    </View> */}
                    
                    {recents.length > 0 && (
                        <View style={styles.section}>
                            <Text style={styles.sectionTitle}>Recent Searches</Text>
                            <FlatList
                                data={recents}
                                keyExtractor={(item, index) => item.id ? `${item.id}_${index}` : `recent_${index}`}
                                renderItem={renderRecent}
                                keyboardShouldPersistTaps="handled"
                                getItemLayout={getItemLayout}
                            />
                        </View>
                    )}
                </View>
            )}

            <FlatList
                data={results}
                keyExtractor={(item, index) => item.id ? `${item.id}_${index}` : `result_${index}`}
                renderItem={renderItem}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingBottom: 20 }}
                getItemLayout={getItemLayout}
            />
        </View>
    );
}

const createStyles = (colors: any) => StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    header: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 10 },
    backBtn: { padding: 4 },
    searchBox: { 
        flex: 1, flexDirection: 'row', alignItems: 'center', 
        backgroundColor: colors.surface, borderRadius: 12, paddingHorizontal: 12, height: 50,
        borderWidth: 1, borderColor: colors.border
    },
    input: { flex: 1, marginLeft: 10, color: colors.text, fontSize: 16, fontWeight: '500' },
    resultItem: { 
        flexDirection: 'row', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: colors.border 
    },
    iconBox: { marginRight: 15, justifyContent: 'center', alignItems: 'center', width: 24 },
    resultText: { flex: 1 },
    placeName: { fontSize: 16, fontWeight: '600', color: colors.text, marginBottom: 2 },
    placeAddr: { fontSize: 13, color: colors.textSecondary },
    chipsRow: { flexDirection: 'row', paddingHorizontal: 16, gap: 8, marginBottom: 20, marginTop: 10 },
    chip: { 
        backgroundColor: colors.surface, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20,
        borderWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center'
    },
    chipText: { color: colors.text, fontWeight: '500', fontSize: 13 },
    section: { marginTop: 10 },
    sectionTitle: { marginLeft: 16, marginBottom: 8, fontSize: 14, fontWeight: 'bold', color: colors.textSecondary },
    
    shortcutsRow: {
        flexDirection: 'row',
        paddingHorizontal: 16,
        gap: 12,
        marginBottom: 24,
        marginTop: 10
    },
    shortcutBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.surface,
        padding: 12,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: colors.border,
        gap: 10,
        flex: 1,
        shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 2
    },
    shortcutIcon: {
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center'
    },
    shortcutLabel: {
        color: colors.text,
        fontWeight: '700',
        fontSize: 14
    }
});
