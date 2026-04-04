import React, { useState, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, TextInput, Pressable, ActivityIndicator, FlatList, Animated, TouchableOpacity } from 'react-native';
import { Alert } from '../utils/Alert';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bike, ArrowLeft, MapPin, Car, Bus, Zap, Navigation as NavIcon, Map as MapIcon } from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { createRide } from '../services/RideService';
import { getCurrentPosition } from '../services/LocationService';
import { fetchRoute } from '../utils/mapUtils';
import { Search, Check } from 'lucide-react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { LinearGradient } from 'expo-linear-gradient';
import { getDistance } from '../utils/geoUtils';
import { getMyFriends, UserProfile } from '../services/FriendService';
import { saveDraftRide } from '../services/RideService';
import { Save } from 'lucide-react-native';

type Props = {
    navigation: NativeStackNavigationProp<any>;
    route: any;
};

// Standard AnimatedPressable
const AnimatedPressableComponent = Animated.createAnimatedComponent(Pressable);

const AnimatedPressable = ({ onPress, style, children, active = false, ...props }: any) => {
    const scaleAnim = useRef(new Animated.Value(1)).current;

    const onPressIn = () => {
        Animated.spring(scaleAnim, {
            toValue: 0.96,
            useNativeDriver: true,
            speed: 50,
            bounciness: 4,
        }).start();
    };

    const onPressOut = () => {
        Animated.spring(scaleAnim, {
            toValue: 1,
            useNativeDriver: true,
            speed: 50,
            bounciness: 4,
        }).start();
    };

    return (
        <AnimatedPressableComponent
            onPress={onPress}
            onPressIn={onPressIn}
            onPressOut={onPressOut}
            style={[{ transform: [{ scale: scaleAnim }] }, style]}
            {...props}
        >
            {children}
        </AnimatedPressableComponent>
    );
};

export default function CreateRide({ navigation, route }: Props) {
    const insets = useSafeAreaInsets();
    const { user } = useAuth();
    const { theme, colors } = useTheme();
    // const [mode, setMode] = useState<'FREE' | 'NAV'>('FREE'); // Removed Free Ride mode
    const [vehicleType, setVehicleType] = useState<'CAR' | 'MOTO' | 'BIKE' | 'TRANSIT'>('CAR');
    const [name, setName] = useState("");

    // Route state
    const [destination, setDestination] = useState<any>(null);
    const [routeData, setRouteData] = useState<any>(null);
    const [calculating, setCalculating] = useState(false);
    const [loading, setLoading] = useState(false);

    // Friends Selection State
    const [friends, setFriends] = useState<UserProfile[]>([]);
    const [selectedFriends, setSelectedFriends] = useState<string[]>([]);

    useEffect(() => {
        if (user) {
            getMyFriends(user.id).then(setFriends).catch(console.error);
        }
    }, [user]);

    const toggleFriend = (friendId: string) => {
        if (selectedFriends.includes(friendId)) {
            setSelectedFriends(prev => prev.filter(id => id !== friendId));
        } else {
            setSelectedFriends(prev => [...prev, friendId]);
        }
    };

    // Entrance Animations
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(50)).current;

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true }),
            Animated.spring(slideAnim, { toValue: 0, speed: 12, bounciness: 6, useNativeDriver: true })
        ]).start();
    }, []);

    const styles = React.useMemo(() => createStyles(colors), [colors]);

    const handlePlaceSelected = async (details: any) => {
        if (!details) return;
        setCalculating(true);
        try {
            const currentLoc = await getCurrentPosition();
            const startCoords = {
                latitude: currentLoc.coords.latitude,
                longitude: currentLoc.coords.longitude
            };
            const destCoords = {
                latitude: details.geometry.location.lat,
                longitude: details.geometry.location.lng
            };

            // OPTIMIZATION: Use Haversine distance for PREVIEW (Zero Cost)
            // Real Route is fetched only on "Start Ride"
            const distMeters = getDistance(
                startCoords.latitude, startCoords.longitude,
                destCoords.latitude, destCoords.longitude
            );

            // Estimate Duration (Avg Speeds)
            const speedsKmh: any = { CAR: 40, MOTO: 45, BIKE: 15, TRANSIT: 30 };
            const speedKmh = speedsKmh[vehicleType] || 40;
            const durationHours = (distMeters / 1000) / speedKmh;
            const durationSecs = durationHours * 3600 * 1.3; // +30% buffer for traffic/turns

            setDestination({
                address: details.formatted_address || details.name,
                latitude: destCoords.latitude,
                longitude: destCoords.longitude
            });

            setRouteData({
                distance: distMeters,
                duration: durationSecs,
                polyline: null, // Indieates rough estimate
                coordinates: []
            });

        } catch (error) {
            console.error(error);
            Alert.alert("Error", "Failed to calculate distance.");
        } finally {
            setCalculating(false);
        }
    };

    // Effect to handle returned params
    React.useEffect(() => {
        if ((route.params as any)?.selectedLocation) {
            const loc = (route.params as any).selectedLocation;
            const lat = Number(loc?.latitude);
            const lng = Number(loc?.longitude);
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
                Alert.alert('Invalid Destination', 'Selected location is not valid. Please pick again.');
                navigation.setParams({ selectedLocation: undefined } as any);
                return;
            }

            handlePlaceSelected({
                formatted_address: loc.address,
                geometry: {
                    location: { lat, lng }
                },
                name: loc.address
            });
            navigation.setParams({ selectedLocation: undefined } as any);
        } else if ((route.params as any)?.draft) {
            const draft = (route.params as any).draft;
            setName(draft.name);
            setVehicleType(draft.vehicleType);
            setSelectedFriends(draft.selectedFriends || []);
            if (draft.destination) {
                setDestination(draft.destination);
                // Trigger calc?
                // Simple set for now, effect below will handle
            }
        }
    }, [route.params]);

    React.useEffect(() => {
        if (destination && !calculating) {
            handlePlaceSelected({
                formatted_address: destination.address,
                geometry: {
                    location: { lat: destination.latitude, lng: destination.longitude }
                },
                name: destination.address
            });
        }
    }, [vehicleType]);



    // ... existing code ...

    const handleCreate = async () => {
        const finalName = name.trim() || 'Group Ride';
        if (!destination) return Alert.alert("Required", "Please select a destination");
        if (!user) return;

        setLoading(true);
        try {
            let destObj = undefined;

            // If we have an estimate but no polyline, Fetch REAL Route now
            if (destination && routeData && (routeData.polyline === null || routeData.polyline === undefined)) {
                try {
                    const currentLoc = await getCurrentPosition();
                    const startCoords = { latitude: currentLoc.coords.latitude, longitude: currentLoc.coords.longitude };
                    const destCoords = { latitude: destination.latitude, longitude: destination.longitude };

                    const realRoute = await fetchRoute(startCoords, destCoords, vehicleType);

                    if (realRoute && !realRoute.error) {
                        // Update destObj with REAL data
                        destObj = {
                            ...destination,
                            routePolyline: realRoute.polyline,
                            duration: realRoute.duration,
                            distance: realRoute.distance,
                            steps: realRoute.steps,
                            alternatives: realRoute.alternatives
                        };
                    } else {
                        throw new Error("Failed to calculate efficient route. Please try again.");
                    }
                } catch (err) {
                    console.warn("CreateRide: Route fetch failed, falling back to simple mode", err);
                    // FALLBACK: Don't block the user. Just use the straight-line estimate we already have in `routeData`.
                    destObj = {
                        ...destination,
                        routePolyline: null, // No line to draw
                        duration: routeData.duration, // Estimate
                        distance: routeData.distance, // Estimate
                        steps: []
                    };
                    Alert.alert("Navigation Warning", "Could not load detailed turn-by-turn route. Ride will start in Simple Mode.");
                }
            } else if (destination && routeData) {
                // We already had it (unlikely with new logic, but safe fallback)
                destObj = {
                    ...destination,
                    routePolyline: routeData.polyline,
                    duration: routeData.duration,
                    distance: routeData.distance,
                    steps: routeData.steps
                };
            }

            const initialParticipants = friends.filter(f => selectedFriends.includes(f.id)).map(f => ({
                userId: f.id,
                displayName: f.displayName,
                photoURL: f.photoURL
            }));

            const { rideCode, rideId } = await createRide(
                user.id,
                finalName,
                vehicleType,
                destObj,
                user.displayName || user.username || 'Host',
                user.photoURL,
                initialParticipants
            );

            navigation.replace('MapScreen', {
                rideCode,
                rideId,
                isLeader: true,
                autoShowQR: true,
                initialDestination: destObj
            });

        } catch (error: any) {
            Alert.alert("Error", error.message);
        } finally {
            setLoading(false);
        }
    };

    const handleSaveDraft = async () => {
        if (!user) return;
        if (!name.trim()) {
            Alert.alert("Draft Name Required", "Please enter a name for your ride draft.");
            return;
        }

        setLoading(true);
        try {
            await saveDraftRide(
                user.id,
                name,
                vehicleType,
                destination,
                selectedFriends
            );
            Alert.alert("Draft Saved", "Your ride has been saved to the cloud.", [
                { text: "OK", onPress: () => navigation.goBack() }
            ]);
        } catch (error) {
            console.error(error);
            Alert.alert("Error", "Failed to save draft.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <View style={styles.container}>
            <LinearGradient
                colors={theme === 'dark'
                    ? [colors.surface, colors.background]
                    : [colors.surfaceVariant, colors.background]}
                style={StyleSheet.absoluteFill}
            />

            <View style={[styles.header, { paddingTop: insets.top + 20 }]}>
                <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <ArrowLeft size={24} color={colors.text} />
                </Pressable>
                <Text style={styles.title}>START A RIDE</Text>
                <Pressable onPress={handleSaveDraft} style={[styles.backBtn, { backgroundColor: colors.surfaceVariant, borderColor: colors.primary }]}>
                    <Save size={20} color={colors.primary} />
                </Pressable>
            </View>

            <FlatList
                data={[]}
                renderItem={null}
                ListHeaderComponent={
                    <View style={styles.form}>
                        <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>

                            {/* VEHICLE TYPE */}
                            <View style={{ marginTop: 24 }}>
                                <Text style={styles.sectionLabel}>VEHICLE TYPE</Text>
                                <View style={styles.vehicleSelector}>
                                    {[
                                        { type: 'MOTO', label: 'MOTO', icon: Zap },
                                        { type: 'CAR', label: 'CAR', icon: Car },
                                        { type: 'BIKE', label: 'BIKE', icon: Bike }
                                    ].map((v) => (
                                        <AnimatedPressable
                                            key={v.type}
                                            style={[styles.vehicleBtn, vehicleType === v.type && { borderWidth: 0, borderColor: 'transparent' }]}
                                            onPress={() => setVehicleType(v.type as any)}
                                        >
                                            {vehicleType === v.type && (
                                                <LinearGradient
                                                    colors={[colors.primary, '#AACC00']}
                                                    style={StyleSheet.absoluteFill}
                                                    start={{ x: 0, y: 0 }}
                                                    end={{ x: 1, y: 1 }}
                                                />
                                            )}
                                            <v.icon size={24} color={vehicleType === v.type ? colors.background : colors.textSecondary} style={{ zIndex: 1, marginBottom: 4 }} />
                                            <Text style={[styles.vehicleText, vehicleType === v.type && styles.vehicleTextActive, { zIndex: 1 }]}>{v.label}</Text>
                                        </AnimatedPressable>
                                    ))}
                                </View>
                            </View>

                            {/* INPUTS */}
                            <View style={{ marginTop: 24 }}>
                                <Text style={styles.sectionLabel}>GROUP NAME</Text>
                                <View style={styles.inputContainer}>
                                    <TextInput
                                        style={styles.input}
                                        placeholder="e.g. Sunday Morning Blast"
                                        placeholderTextColor={colors.textSecondary}
                                        value={name}
                                        onChangeText={setName}
                                    />
                                </View>
                            </View>

                            <View style={{ marginTop: 24 }}>
                                <Text style={styles.sectionLabel}>DESTINATION</Text>
                                <View style={[styles.inputContainer, { padding: 0 }]}>
                                    <Pressable
                                        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, height: 60 }}
                                        onPress={() => {
                                            navigation.navigate('LocationPicker', {
                                                finalScreen: 'CreateRide',
                                            });
                                        }}
                                    >
                                        <Search size={20} color={colors.primary} style={{ marginRight: 10 }} />
                                        <Text style={{ color: destination ? colors.text : colors.textSecondary, fontSize: 16, fontWeight: '600' }}>
                                            {destination ? destination.address : "Search destination..."}
                                        </Text>
                                    </Pressable>

                                    <Pressable
                                        style={{
                                            padding: 18,
                                            justifyContent: 'center',
                                            borderLeftWidth: 1,
                                            borderLeftColor: colors.border
                                        }}
                                        onPress={() => navigation.navigate("LocationPicker")}
                                    >
                                        <MapPin size={24} color={colors.primary} />
                                    </Pressable>
                                </View>

                                {calculating && <ActivityIndicator color={colors.primary} style={{ alignSelf: 'flex-start', marginTop: 10 }} />}

                                {destination && (
                                    <View style={styles.routeInfoBox}>
                                        <View>
                                            <Text style={styles.routeLabel}>DESTINATION SET</Text>
                                            <Text style={styles.routeValue}>{destination.address.split(',')[0]}</Text>
                                        </View>
                                        {routeData && (
                                            <View style={{ alignItems: 'flex-end' }}>
                                                <Text style={styles.routeStatsValue}>{Math.round(routeData.distance / 1000)} km</Text>
                                                <Text style={styles.routeStatsLabel}>{Math.round(routeData.duration / 60)} min</Text>
                                            </View>
                                        )}
                                    </View>
                                )}
                            </View>






                            {/* INVITE FRIENDS */}
                            <View style={{ marginTop: 24 }}>
                                <Text style={styles.sectionLabel}>INVITE FRIENDS ({selectedFriends.length})</Text>
                                {friends.length === 0 ? (
                                    <Text style={{ color: colors.textSecondary, fontStyle: 'italic', fontSize: 12 }}>No friends found. Add some from the Friends tab!</Text>
                                ) : (
                                    <FlatList
                                        horizontal
                                        data={friends}
                                        showsHorizontalScrollIndicator={false}
                                        contentContainerStyle={{ gap: 12 }}
                                        renderItem={({ item }) => (
                                            <Pressable
                                                style={[
                                                    styles.friendCard,
                                                    selectedFriends.includes(item.id) && { borderColor: colors.primary, backgroundColor: colors.primary + '10' }
                                                ]}
                                                onPress={() => toggleFriend(item.id)}
                                            >
                                                <View style={styles.avatar}>
                                                    {/* Avatar Image or Initial */}
                                                    <Text style={{ color: colors.text, fontWeight: 'bold', fontSize: 16 }}>{item.displayName[0]}</Text>
                                                </View>
                                                <Text style={[styles.friendName, selectedFriends.includes(item.id) && { color: colors.primary }]} numberOfLines={1}>
                                                    {item.displayName}
                                                </Text>
                                                {selectedFriends.includes(item.id) && (
                                                    <View style={styles.checkBadge}>
                                                        <Check size={10} color={colors.background} />
                                                    </View>
                                                )}
                                            </Pressable>
                                        )}
                                        keyExtractor={item => item.id}
                                    />
                                )}
                            </View>

                            <View style={{ height: 120 }} />
                        </Animated.View>
                    </View>
                }
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps='always'
            />

            <TouchableOpacity style={styles.createBtn} onPress={handleCreate} disabled={loading} activeOpacity={0.8}>
                <LinearGradient
                    colors={[colors.primary, '#AACC00']}
                    style={[StyleSheet.absoluteFill, { borderRadius: 30 }]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                />
                {loading ? (
                    <ActivityIndicator color={colors.background} />
                ) : (
                    <Text style={styles.createBtnText}>
                        CREATE RIDE
                    </Text>
                )}
            </TouchableOpacity>
        </View>
    );
}

const createStyles = (colors: any) => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 24,
        marginBottom: 10,
        gap: 16
    },
    backBtn: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: colors.border
    },
    title: {
        fontSize: 24,
        fontWeight: '900',
        color: colors.text,
        letterSpacing: -0.5
    },
    form: {
        paddingHorizontal: 24,
        paddingTop: 10
    },
    sectionLabel: {
        color: colors.textSecondary,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.5,
        marginBottom: 12,
        textTransform: 'uppercase'
    },


    inputContainer: {
        backgroundColor: colors.background, // Changed from surface to background (cleaner look)
        borderRadius: 16, // Slightly less rounded for modern look
        padding: 12, // Reduced padding
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: colors.border,
        minHeight: 56, // Standard height
        zIndex: 50,
        elevation: 0, // Explicitly remove shadow
    },
    input: {
        flex: 1,
        color: colors.text,
        fontSize: 16,
        fontWeight: '600'
    },
    vehicleSelector: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: 12
    },
    vehicleBtn: {
        flex: 1,
        backgroundColor: colors.surface,
        height: 64,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 20,
        borderWidth: 1,
        borderColor: colors.border,
        overflow: 'hidden',
        position: 'relative'
    },
    vehicleText: {
        color: colors.textSecondary,
        fontSize: 10,
        fontWeight: '700',
    },
    vehicleTextActive: {
        color: colors.background,
        fontWeight: '900'
    },

    createBtn: {
        position: 'absolute',
        bottom: 40,
        left: 24,
        right: 24,
        height: 60,
        borderRadius: 30,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: colors.primary, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.4, shadowRadius: 16, elevation: 8
    },
    createBtnText: {
        color: colors.background,
        fontWeight: '900',
        fontSize: 16,
        letterSpacing: 1.5,
        zIndex: 1
    },
    routeInfoBox: {
        marginTop: 12,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 16,
        backgroundColor: colors.surfaceVariant,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: colors.border
    },
    routeLabel: {
        color: colors.textSecondary,
        fontSize: 10,
        fontWeight: '700',
        marginBottom: 4
    },
    routeValue: {
        color: colors.text,
        fontWeight: '700',
        fontSize: 14
    },
    routeStatsValue: {
        color: colors.primary,
        fontSize: 16,
        fontWeight: '900'
    },
    routeStatsLabel: {
        color: colors.textSecondary,
        fontSize: 10,
    },
    friendCard: {
        width: 80,
        height: 100,
        backgroundColor: colors.surface,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 8,
        borderWidth: 1,
        borderColor: colors.border,
        gap: 8,
        position: 'relative'
    },
    avatar: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: colors.surfaceVariant,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.1)'
    },
    friendName: {
        color: colors.text,
        fontSize: 10,
        fontWeight: '700',
        width: '100%',
        textAlign: 'center'
    },
    checkBadge: {
        position: 'absolute',
        top: 6,
        right: 6,
        width: 18,
        height: 18,
        borderRadius: 9,
        backgroundColor: colors.primary,
        alignItems: 'center',
        justifyContent: 'center'
    }
});
