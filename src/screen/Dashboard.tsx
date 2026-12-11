import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, Dimensions, ImageBackground, ActivityIndicator, Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Map as MapIcon, User, Users, AlertTriangle, Plus, ChevronRight, Moon, Sun, ArrowRight, Activity as ActivityIcon, Navigation, Zap, Search, Bell as AlertIcon } from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useSettings, getExperimentVariant } from '../context/SettingsContext';
import { Logger } from '../services/LoggerService';
import { LinearGradient } from 'expo-linear-gradient';
import MapView, { Marker, PROVIDER_GOOGLE } from '../utils/nativeMaps';
import { getCurrentPosition } from '../services/LocationService';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { getRideHistory, Ride } from '../services/RideService';
import SkeletonLoader from '../components/SkeletonLoader';
import { useNotifications } from '../context/NotificationContext';

type Props = {
    navigation: NativeStackNavigationProp<any>;
};

// Create an Animated Pressable component
const AnimatedPressableComponent = Animated.createAnimatedComponent(Pressable);

// Wrapper component for scale animation
const AnimatedPressable = ({ onPress, style, children, ...props }: any) => {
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

export default function Dashboard({ navigation }: Props) {
    const insets = useSafeAreaInsets();
    const { user } = useAuth();
    const { theme, toggleTheme, colors } = useTheme();
    const settings = useSettings();
    const { unreadCount, markNotificationsRead } = useNotifications();
    const [groups, setGroups] = useState<Ride[]>([]);
    const [loadingGroups, setLoadingGroups] = useState(true);
    const [currentLocation, setCurrentLocation] = useState<any>(null);

    useEffect(() => {
        getCurrentPosition().then(loc => {
            setCurrentLocation({
                latitude: loc.coords.latitude,
                longitude: loc.coords.longitude,
                latitudeDelta: 0.01,
                longitudeDelta: 0.01,
            });
        }).catch(err => console.log("Dash location error", err));
    }, []);

    // Resolve A/B Test Variant
    const dashExperiment = getExperimentVariant(settings, 'dashboard_ui_v1');
    const dashExperimentPayload = useMemo(() => {
        if (!dashExperiment?.payload) return null;
        try {
            return JSON.parse(dashExperiment.payload);
        } catch {
            return null;
        }
    }, [dashExperiment?.payload]);
    const promoColor = dashExperimentPayload?.bannerColor || colors.surface;
    const promoText = dashExperimentPayload?.bannerText || 'WELCOME TO RIDE TOGETHER';

    // Entrance Animations
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(30)).current;

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, {
                toValue: 1,
                duration: 800,
                useNativeDriver: true,
            }),
            Animated.timing(slideAnim, {
                toValue: 0,
                duration: 600,
                useNativeDriver: true,
                easing: (t) => t * (2 - t),
            })
        ]).start();
    }, []);

    useEffect(() => {
        const loadGroups = async () => {
            if (!user) return;
            try {
                // Only load the first 5 in dashboard
                const { rides: allRides } = await getRideHistory(user.id);
                const activeRides = allRides.filter(ride => ride.status !== 'ended' && ride.status !== 'COMPLETED');
                const recentRides = activeRides
                    .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0))
                    .slice(0, 5); // Changed to 5 as per comment
                setGroups(recentRides);
            } catch (error) {
                Logger.error("Dashboard: Error loading groups", error);
            } finally {
                setLoadingGroups(false);
            }
        };
        loadGroups();
    }, [user]);

    const navigateToScreen = useCallback((screenName: string, params?: any) => {
        const parentNav = navigation.getParent();
        if (parentNav) {
            parentNav.navigate(screenName, params);
        } else {
            navigation.navigate(screenName, params);
        }
    }, [navigation]);

    // Helper to fix lucide icon ref
    const BikeIcon = ({ size, color }: any) => <Text style={{ fontSize: size }}>🚴</Text>;

    const stats = useMemo(() => [
        { label: 'TOTAL DISTANCE', value: `${Math.round(user?.stats?.totalDistance || 0).toLocaleString()} km`, icon: MapIcon, color: ['#4F46E5', '#818CF8'] },
        { label: 'TOTAL RIDES', value: (user?.stats?.totalRides || 0).toString(), icon: BikeIcon, color: ['#EA580C', '#FDBA74'] },
        { label: 'TOP SPEED', value: `${Math.round(user?.stats?.topSpeed || 0)} km/h`, icon: Zap, color: ['#7C3AED', '#A78BFA'] },
    ], [user?.stats?.totalDistance, user?.stats?.totalRides, user?.stats?.topSpeed]);

    const styles = React.useMemo(() => createStyles(colors), [colors]);

    return (
        <View style={styles.container}>
            <LinearGradient
                colors={theme === 'dark'
                    ? [colors.surface, colors.background]
                    : [colors.surfaceVariant, colors.background]}
                style={StyleSheet.absoluteFill}
            />

            <ScrollView
                style={[styles.content]}
                contentContainerStyle={{ paddingTop: insets.top + 20, paddingBottom: 180 }}
                showsVerticalScrollIndicator={false}
            >
                <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
                    {/* Header Section */}
                    <View style={styles.header}>
                        <View>
                            <Text style={styles.greeting}>READY TO RIDE?</Text>
                            <Text style={styles.username}>
                                {(user?.username || user?.displayName || "RIDER").toUpperCase()}
                            </Text>
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                            <View style={{ marginRight: 4 }}>
                                <AnimatedPressable onPress={() => { markNotificationsRead(); navigateToScreen("Notifications"); }}>
                                    <View style={[styles.themeToggle, { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }]}>
                                        <AlertIcon size={20} color={colors.text} />
                                        {unreadCount > 0 && (
                                            <View style={styles.notifyBadge}>
                                                <Text style={styles.notifyBadgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
                                            </View>
                                        )}
                                    </View>
                                </AnimatedPressable>
                            </View>

                            <Pressable
                                style={[styles.themeToggle, {
                                    backgroundColor: theme === 'dark' ? '#333' : '#E2E8F0',
                                    alignItems: theme === 'dark' ? 'flex-end' : 'flex-start'
                                }]}
                                onPress={toggleTheme}
                            >
                                <View style={[styles.themeThumb, { backgroundColor: theme === 'dark' ? '#000' : '#FFF' }]}>
                                    {theme === 'dark' ? (
                                        <Moon size={14} color="#FFF" />
                                    ) : (
                                        <Sun size={14} color="#F59E0B" />
                                    )}
                                </View>
                            </Pressable>

                            <AnimatedPressable onPress={() => navigation.navigate("Profile")} style={{ flex: 0 }}>
                                <View style={styles.profileBtn}>
                                    <ImageBackground
                                        source={user?.photoURL ? { uri: user.photoURL } : (theme === 'dark' ? require('../../assets/default_avatar_dark.png') : require('../../assets/default_avatar_light.png'))}
                                        style={{ width: '100%', height: '100%' }}
                                        imageStyle={{ borderRadius: 20 }}
                                    />
                                </View>
                            </AnimatedPressable>
                        </View>
                    </View>

                    {/* Search Bar */}
                    <AnimatedPressable
                        style={styles.searchBar}
                        onPress={() => navigateToScreen('LocationSearch', {
                            placeholder: "Where to?",
                            returnScreen: 'CreateRide',
                            finalScreen: 'CreateRide'
                        })}
                    >
                        <Search size={20} color={colors.primary} />
                        <Text style={styles.searchPlaceholder}>Where to?</Text>
                        <View style={styles.voiceIcon}>
                            <View style={[styles.dot, { backgroundColor: colors.textSecondary }]} />
                        </View>
                    </AnimatedPressable>

                    {/* Rich Stats Scroll */}
                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        style={styles.statsScroll}
                        contentContainerStyle={{ gap: 12, paddingBottom: 20 }}
                    >
                        {[
                            { label: 'DISTANCE', value: `${Math.round(user?.stats?.totalDistance || 0)} km`, icon: MapIcon, colors: ['#2563EB', '#60A5FA'] },
                            { label: 'RIDES', value: `${user?.stats?.totalRides || 0}`, icon: ActivityIcon, colors: ['#DC2626', '#F87171'] },
                            { label: 'MAX SPEED', value: `${Math.round(user?.stats?.topSpeed || 0)}`, unit: 'km/h', icon: Zap, colors: ['#7C3AED', '#C4B5FD'] },
                        ].map((stat, i) => (
                            <View key={i} style={styles.richStatCard}>
                                <LinearGradient
                                    colors={stat.colors as any}
                                    style={StyleSheet.absoluteFill}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 1 }}
                                />
                                <View style={styles.richStatHeader}>
                                    <View style={styles.richStatIcon}>
                                        <stat.icon size={16} color="#FFF" />
                                    </View>
                                    <Text style={styles.richStatLabel}>{stat.label}</Text>
                                </View>
                                <View>
                                    <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
                                        <Text style={styles.richStatValue}>{stat.value}</Text>
                                        {stat.unit && <Text style={styles.richStatUnit}>{stat.unit}</Text>}
                                    </View>
                                </View>
                            </View>
                        ))}
                    </ScrollView>

                    {/* Direct Location Mini Map */}
                    <View style={styles.miniMapContainer}>
                        <View style={styles.miniMapHeader}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                <View style={[styles.dot, { backgroundColor: '#10B981' }]} />
                                <Text style={styles.miniMapTitle}>LIVE LOCATION</Text>
                            </View>
                            <Pressable onPress={() => navigateToScreen('CreateRide')}>
                                <Navigation size={16} color={colors.primary} />
                            </Pressable>
                        </View>
                        <View style={styles.mapWrapper}>
                            {currentLocation ? (
                                <MapView
                                    provider={PROVIDER_GOOGLE}
                                    style={StyleSheet.absoluteFill}
                                    region={currentLocation}
                                    liteMode={true} // Performance optimization for dashboard
                                    scrollEnabled={false}
                                    zoomEnabled={false}
                                    onPress={() => navigateToScreen('CreateRide')} // Navigate on tap
                                >
                                    <Marker coordinate={currentLocation}>
                                        <View style={styles.myMarker}>
                                            <View style={styles.myMarkerDot} />
                                        </View>
                                    </Marker>
                                </MapView>
                            ) : (
                                <View style={[styles.center, { backgroundColor: colors.surfaceVariant }]}>
                                    <ActivityIndicator color={colors.primary} />
                                </View>
                            )}
                            {/* Overlay Gradient for seamless look */}
                            <LinearGradient
                                colors={['transparent', 'rgba(0,0,0,0.1)']}
                                style={StyleSheet.absoluteFill}
                                pointerEvents="none"
                            />
                        </View>
                    </View>

                    {/* A/B Test Demo Banner */}
                    <View style={[styles.promoBanner, { backgroundColor: promoColor || colors.surface }]}>
                        <Text style={styles.promoText}>{promoText}</Text>
                        <View style={styles.badge}>
                            <Text style={styles.badgeText}>BETA</Text>
                        </View>
                    </View>

                    {/* Main Actions */}
                    <View style={styles.actionGrid}>
                        <AnimatedPressable
                            style={[styles.mainActionCard, { backgroundColor: colors.primary, flex: 1 }]}
                            onPress={() => navigateToScreen("CreateRide")}
                        >
                            <LinearGradient
                                colors={[colors.primary, '#AACC00']}
                                style={StyleSheet.absoluteFill}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 1 }}
                            />
                            <View style={styles.actionContent}>
                                <View style={styles.iconCircleLight}>
                                    <Plus size={24} color={colors.background} />
                                </View>
                                <View>
                                    <Text style={[styles.actionTitle, { color: colors.background }]}>NEW RIDE</Text>
                                    <Text style={[styles.actionSubtitle, { color: colors.background }]}>Start a group</Text>
                                </View>
                            </View>
                        </AnimatedPressable>

                        <AnimatedPressable
                            style={[styles.mainActionCard, { flex: 1 }]}
                            onPress={() => navigateToScreen("JoinRide")}
                        >
                            <LinearGradient
                                colors={[colors.surfaceVariant, colors.surface]}
                                style={StyleSheet.absoluteFill}
                            />
                            <View style={styles.actionContent}>
                                <View style={[styles.iconCircle, { backgroundColor: colors.background }]}>
                                    <Users size={24} color={colors.primary} />
                                </View>
                                <View>
                                    <Text style={styles.actionTitle}>JOIN</Text>
                                    <Text style={styles.actionSubtitle}>Enter code or Scan</Text>
                                </View>
                            </View>
                        </AnimatedPressable>
                    </View>

                    {/* Groups Section */}
                    <View style={styles.sectionHeader}>
                        <Text style={styles.sectionTitle}>YOUR GROUPS</Text>
                        <Pressable onPress={() => navigateToScreen("CreateRide")}>
                            <Text style={styles.seeAll}>Create New</Text>
                        </Pressable>
                    </View>

                    <View style={styles.groupsContainer}>
                        {loadingGroups ? (
                            <View style={{ gap: 12 }}>
                                {[1, 2, 3].map(i => (
                                    <View key={i} style={[styles.groupCard, { marginBottom: i === 3 ? 0 : 12 }]}>
                                        <View style={styles.groupIconInfo}>
                                            <SkeletonLoader width={40} height={40} borderRadius={12} />
                                            <View style={{ gap: 6 }}>
                                                <SkeletonLoader width={120} height={16} />
                                                <SkeletonLoader width={80} height={12} />
                                            </View>
                                        </View>
                                        <SkeletonLoader width={28} height={28} borderRadius={14} />
                                    </View>
                                ))}
                            </View>
                        ) : groups.length > 0 ? (
                            groups.map((group, index) => (
                                <AnimatedPressable
                                    key={group.id}
                                    style={[styles.groupCard, { marginBottom: index === groups.length - 1 ? 0 : 12 }]}
                                    onPress={() => navigateToScreen("MapScreen", { rideCode: group.code })}
                                >
                                    <View style={styles.groupIconInfo}>
                                        <View style={[styles.groupIcon, { backgroundColor: colors.surfaceVariant }]}>
                                            <MapIcon size={20} color={colors.primary} />
                                        </View>
                                        <View>
                                            <Text style={styles.groupName}>{group.name}</Text>
                                            <Text style={styles.groupMeta}>
                                                {group.participants?.length || 1} Riders • {group.status}
                                            </Text>
                                        </View>
                                    </View>
                                    <View style={styles.arrowBtn}>
                                        <ArrowRight size={16} color={colors.background} />
                                    </View>
                                </AnimatedPressable>
                            ))
                        ) : (
                            <View style={styles.emptyState}>
                                <Text style={styles.emptyText}>No active groups</Text>
                                <Pressable onPress={() => navigateToScreen("CreateRide")}>
                                    <Text style={styles.emptyAction}>Start one now</Text>
                                </Pressable>
                            </View>
                        )}
                    </View>

                    {/* Secondary Actions */}
                    <View style={styles.secondaryActions}>
                        <Pressable style={styles.secondaryBtn} onPress={() => navigation.navigate("Friends")}>
                            <Users size={20} color={colors.primary} />
                            <Text style={styles.secondaryBtnText}>MY FRIENDS</Text>
                        </Pressable>
                    </View>
                </Animated.View>
            </ScrollView>




        </View>
    );
}

const createStyles = (colors: any) => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    content: {
        flex: 1,
        paddingHorizontal: 24,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 32,
    },
    greeting: {
        color: colors.primary,
        fontSize: 14,
        fontWeight: '700',
        letterSpacing: 1.5,
        marginBottom: 4,
    },
    searchBar: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.surface,
        borderRadius: 30,
        height: 56,
        paddingHorizontal: 20,
        marginBottom: 32,
        gap: 12,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.1)',
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 10,
        elevation: 5
    },
    searchPlaceholder: {
        flex: 1,
        color: colors.textSecondary,
        fontSize: 18,
        fontWeight: '600'
    },
    voiceIcon: {
        width: 4,
        height: 4,
        borderRadius: 2,
        backgroundColor: colors.textSecondary
    },
    username: {
        color: colors.text,
        fontSize: 32,
        fontWeight: '900',
        letterSpacing: -0.5,
        lineHeight: 38,
    },
    profileBtn: {
        width: 52,
        height: 52,
        borderRadius: 26,
        backgroundColor: colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.1)',
        shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8, elevation: 5
    },
    notifyBadge: {
        position: 'absolute',
        top: -3,
        right: -3,
        minWidth: 16,
        height: 16,
        borderRadius: 8,
        backgroundColor: '#FF3B30',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 4,
        borderWidth: 1,
        borderColor: '#FFF',
    },
    notifyBadgeText: {
        color: '#FFF',
        fontSize: 9,
        fontWeight: '900',
    },
    statsScroll: {
        marginBottom: 24,
        overflow: 'visible'
    },
    richStatCard: {
        width: 140,
        height: 100,
        borderRadius: 20,
        padding: 16,
        justifyContent: 'space-between',
        overflow: 'hidden',
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.15,
        shadowRadius: 8,
        elevation: 5
    },
    richStatHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8
    },
    richStatIcon: {
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: 'rgba(255,255,255,0.2)',
        alignItems: 'center',
        justifyContent: 'center'
    },
    richStatLabel: {
        color: 'rgba(255,255,255,0.9)',
        fontSize: 10,
        fontWeight: '700'
    },
    richStatValue: {
        color: '#FFF',
        fontSize: 24,
        fontWeight: '900',
        letterSpacing: -1
    },
    richStatUnit: {
        color: 'rgba(255,255,255,0.8)',
        fontSize: 12,
        fontWeight: '700',
        marginBottom: 4,
        marginLeft: 2
    },

    // Mini Map
    miniMapContainer: {
        marginBottom: 32,
        backgroundColor: colors.surface,
        borderRadius: 24,
        padding: 6,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.1)',
        shadowColor: "#000", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.1, shadowRadius: 15, elevation: 5
    },
    miniMapHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12
    },
    miniMapTitle: {
        color: colors.textSecondary,
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 1
    },
    dot: {
        width: 6,
        height: 6,
        borderRadius: 3
    },
    mapWrapper: {
        height: 150,
        borderRadius: 18,
        overflow: 'hidden',
        position: 'relative',
        backgroundColor: colors.surfaceVariant
    },
    center: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center'
    },
    myMarker: {
        width: 20,
        height: 20,
        borderRadius: 10,
        backgroundColor: 'rgba(59, 130, 246, 0.3)',
        alignItems: 'center',
        justifyContent: 'center'
    },
    myMarkerDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: '#3B82F6',
        borderWidth: 1,
        borderColor: '#FFF'
    },
    actionGrid: {
        flexDirection: 'row',
        gap: 16,
        marginBottom: 32,
    },
    mainActionCard: {
        height: 120,
        borderRadius: 24,
        overflow: 'hidden',
        position: 'relative',
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.08)',
        shadowColor: 'black', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.2, shadowRadius: 15, elevation: 8
    },
    actionContent: {
        flex: 1,
        padding: 16,
        justifyContent: 'space-between',
    },
    iconCircle: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
    },
    iconCircleLight: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: 'rgba(255,255,255,0.2)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    actionTitle: {
        color: colors.text,
        fontSize: 16,
        fontWeight: '900',
        marginBottom: 2,
    },
    actionSubtitle: {
        color: colors.textSecondary,
        fontSize: 12,
        fontWeight: '500',
    },
    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    sectionTitle: {
        color: colors.text,
        fontSize: 18,
        fontWeight: '800',
    },
    seeAll: {
        color: colors.primary,
        fontSize: 14,
        fontWeight: '600',
    },
    groupsContainer: {
        backgroundColor: colors.surface,
        borderRadius: 24,
        padding: 16,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.05)',
        marginBottom: 32,
    },
    groupCard: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 12,
        backgroundColor: colors.background,
        borderRadius: 16,
    },
    groupIconInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    groupIcon: {
        width: 40,
        height: 40,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    groupName: {
        color: colors.text,
        fontSize: 16,
        fontWeight: '700',
        marginBottom: 2,
    },
    groupMeta: {
        color: colors.textSecondary,
        fontSize: 12,
    },
    arrowBtn: {
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: colors.primary,
        alignItems: 'center',
        justifyContent: 'center',
    },
    emptyState: {
        alignItems: 'center',
        padding: 20,
        gap: 8,
    },
    emptyText: {
        color: colors.textSecondary,
        fontSize: 14,
    },
    emptyAction: {
        color: colors.primary,
        fontSize: 14,
        fontWeight: '700',
    },
    secondaryActions: {
        flexDirection: 'row',
        justifyContent: 'center', // Center the button
        marginBottom: 120,
    },
    secondaryBtn: {
        width: '60%',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
        paddingVertical: 16,
        backgroundColor: colors.surface,
        borderRadius: 24,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.1)',
        shadowColor: 'black', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 8, elevation: 4
    },
    secondaryBtnText: {
        color: colors.text,
        fontSize: 14,
        fontWeight: '700',
        letterSpacing: 0.5
    },

    themeToggle: {
        width: 60,
        height: 32,
        borderRadius: 16,
        justifyContent: 'center',
        padding: 2,
        borderWidth: 1,
        borderColor: 'rgba(128,128,128,0.2)'
    },
    themeThumb: {
        width: 26,
        height: 26,
        borderRadius: 13,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.2,
        shadowRadius: 2.5,
        elevation: 2
    },
    promoBanner: {
        marginBottom: 32,
        borderRadius: 20,
        padding: 20,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.1)',
    },
    promoText: {
        color: '#FFF',
        fontSize: 14,
        fontWeight: '900',
        letterSpacing: 1,
    },
    badge: {
        backgroundColor: 'rgba(255,255,255,0.2)',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
    },
    badgeText: {
        color: '#FFF',
        fontSize: 10,
        fontWeight: 'bold',
    }
});
