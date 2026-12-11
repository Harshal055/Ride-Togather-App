import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Animated, Easing, LayoutAnimation, Platform, UIManager } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { db } from '../firebase/firebaseConfig';
import * as Location from 'expo-location';
import { Activity, Trophy, Globe, User, Zap, Navigation, Award } from 'lucide-react-native';

// Enable LayoutAnimation on Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
}

const MOCK_COUNTRY_STATS = [
    { country: 'Germany', code: 'DE', topSpeed: 235, riders: 1420 },
    { country: 'Italy', code: 'IT', topSpeed: 210, riders: 890 },
    { country: 'India', code: 'IN', topSpeed: 185, riders: 45000 },
    { country: 'USA', code: 'US', topSpeed: 178, riders: 12000 },
    { country: 'Brazil', code: 'BR', topSpeed: 165, riders: 5600 },
    { country: 'UK', code: 'GB', topSpeed: 155, riders: 3200 },
    { country: 'Spain', code: 'ES', topSpeed: 150, riders: 2100 },
    { country: 'France', code: 'FR', topSpeed: 148, riders: 1800 },
    { country: 'Japan', code: 'JP', topSpeed: 145, riders: 4100 },
    { country: 'Australia', code: 'AU', topSpeed: 140, riders: 1500 },
];

const ACHIEVEMENTS = [
    { id: 1, title: 'Speed Demon (94+ km/h)', unlocked: true },
    { id: 2, title: '1000 km Club', unlocked: false },
    { id: 3, title: 'Convoy Leader', unlocked: true },
    { id: 4, title: '30 Day Streak', unlocked: false },
    { id: 5, title: 'Country Top 10', unlocked: false },
    { id: 6, title: '10 States Visited', unlocked: false },
    { id: 7, title: 'Night Rider', unlocked: true },
    { id: 8, title: 'Monsoon Rider', unlocked: true },
];

export default function TripStatsScreen({ route, navigation }: any) {
    const { user } = useAuth();
    const { rideId } = route.params || {};
    const insets = useSafeAreaInsets();

    const [activeTab, setActiveTab] = useState<'Group' | 'Country' | 'Personal'>('Group');
    const [currentSpeed, setCurrentSpeed] = useState(0);
    const [rideTopSpeed, setRideTopSpeed] = useState(0);
    const [rideDistance, setRideDistance] = useState(0);

    const [groupRiders, setGroupRiders] = useState<any[]>([]);
    const [userStats, setUserStats] = useState<any>(null);

    const pulseAnim = useRef(new Animated.Value(1)).current;
    const speedBarAnim = useRef(new Animated.Value(0)).current;

    const isPersonalBest = rideTopSpeed > (userStats?.topSpeed || 0);

    // Pulse Animation for LIVE badge
    useEffect(() => {
        Animated.loop(
            Animated.sequence([
                Animated.timing(pulseAnim, { toValue: 0.4, duration: 800, useNativeDriver: true }),
                Animated.timing(pulseAnim, { toValue: 1, duration: 800, useNativeDriver: true })
            ])
        ).start();
    }, []);

    // Animate Speed Bar
    useEffect(() => {
        const maxSpeed = 120;
        const progress = Math.min(currentSpeed / maxSpeed, 1);
        Animated.timing(speedBarAnim, {
            toValue: progress,
            duration: 1000,
            easing: Easing.out(Easing.ease),
            useNativeDriver: false
        }).start();
    }, [currentSpeed]);

    // Live Location Tracking
    useEffect(() => {
        let subscription: Location.LocationSubscription;
        (async () => {
            const { status } = await Location.requestForegroundPermissionsAsync();
            if (status !== 'granted') return;

            subscription = await Location.watchPositionAsync(
                { accuracy: Location.Accuracy.High, distanceInterval: 1, timeInterval: 1000 },
                (loc) => {
                    const speedKmh = (loc.coords.speed || 0) * 3.6;
                    setCurrentSpeed(speedKmh);
                    if (speedKmh > rideTopSpeed) setRideTopSpeed(speedKmh);
                    setRideDistance(prev => prev + (speedKmh / 3600)); 
                }
            );
        })();
        return () => subscription?.remove();
    }, [rideTopSpeed]);

    // Fetch Data
    useEffect(() => {
        if (!rideId) return;
        const unsub = db.collection('rides').doc(rideId).collection('locations')
            .onSnapshot((snap: any) => {
                const riders = snap.docs.map((doc: any) => ({ id: doc.id, ...doc.data() }));
                // Trigger layout animation for smooth list reordering
                LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                setGroupRiders(riders);
            });
        return () => unsub();
    }, [rideId]);

    useEffect(() => {
        if (!user) return;
        const unsub = db.collection('users').doc(user.id).onSnapshot((doc: any) => {
            setUserStats(doc.data()?.stats || {});
        });
        return () => unsub();
    }, [user]);

    const renderHero = () => {
        return (
            <View style={styles.heroContainer}>
                <View style={styles.heroHeader}>
                    <View style={styles.liveBadge}>
                        <Animated.View style={[styles.liveDot, { opacity: pulseAnim }]} />
                        <Text style={styles.liveText}>LIVE</Text>
                    </View>
                    <View style={styles.miniStatsContainer}>
                        <View style={styles.miniStat}>
                            <Text style={styles.miniStatLabel}>TOP TODAY</Text>
                            <Text style={[styles.miniStatVal, isPersonalBest && { color: '#FF3333' }]}>
                                {Math.round(rideTopSpeed)} <Text style={{fontSize: 10}}>km/h</Text>
                            </Text>
                        </View>
                        <View style={styles.miniStat}>
                            <Text style={styles.miniStatLabel}>DISTANCE</Text>
                            <Text style={styles.miniStatVal}>
                                {rideDistance.toFixed(1)} <Text style={{fontSize: 10}}>km</Text>
                            </Text>
                        </View>
                    </View>
                </View>

                <View style={styles.speedometerWrapper}>
                    <Text style={styles.giantSpeedVal}>{Math.round(currentSpeed)}</Text>
                    <Text style={styles.giantSpeedLabel}>km/h</Text>
                </View>

                <View style={styles.speedBarBg}>
                    <Animated.View style={[
                        styles.speedBarFill, 
                        { width: speedBarAnim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }
                    ]} />
                </View>
            </View>
        );
    };

    const renderLeaderboardList = (type: 'Speed' | 'Distance') => {
        const sorted = [...groupRiders].sort((a, b) => {
            if (type === 'Speed') return (b.topSpeed || b.speed || 0) - (a.topSpeed || a.speed || 0);
            return (b.distanceCovered || 0) - (a.distanceCovered || 0);
        });

        const maxVal = sorted.length ? (type === 'Speed' ? (sorted[0].topSpeed || sorted[0].speed || 1) : (sorted[0].distanceCovered || 1)) : 1;

        return (
            <View style={styles.leaderboardSection}>
                <View style={styles.lbHeader}>
                    {type === 'Speed' ? <Zap size={16} color="#FFF" /> : <Navigation size={16} color="#FFF" />}
                    <Text style={styles.lbTitle}>{type === 'Speed' ? 'Top Speed' : 'Distance Covered'}</Text>
                </View>
                
                {sorted.map((rider, index) => {
                    const isMe = rider.id === user?.id;
                    const val = type === 'Speed' ? (rider.topSpeed || rider.speed || 0) : (rider.distanceCovered || 0);
                    const progress = Math.min((val / maxVal) * 100, 100);
                    const name = rider.displayName || rider.username || 'Rider';
                    const initials = name.substring(0, 2).toUpperCase();

                    let rankColor = '#888';
                    if (index === 0) rankColor = '#FFD700'; // Gold
                    else if (index === 1) rankColor = '#C0C0C0'; // Silver
                    else if (index === 2) rankColor = '#CD7F32'; // Bronze

                    return (
                        <View key={rider.id} style={[styles.lbRow, isMe && styles.lbRowMe]}>
                            <Text style={[styles.lbRankNum, { color: rankColor }]}>#{index + 1}</Text>
                            <View style={styles.lbAvatar}>
                                <Text style={styles.lbAvatarText}>{initials}</Text>
                            </View>
                            <View style={styles.lbInfo}>
                                <Text style={styles.lbName} numberOfLines={1}>
                                    {name} {index === 0 && '👑'} {isMe && '(You)'}
                                </Text>
                                <Text style={styles.lbCurrentSpeed}>Currently: {Math.round(rider.speed || 0)} km/h</Text>
                                <View style={styles.lbProgressBg}>
                                    <View style={[styles.lbProgressFill, { width: `${progress}%`, backgroundColor: isMe ? '#B5D829' : '#4285F4' }]} />
                                </View>
                            </View>
                            <Text style={styles.lbVal}>{Math.round(val)} {type === 'Speed' ? 'km/h' : 'km'}</Text>
                        </View>
                    );
                })}
            </View>
        );
    };

    const renderCountryTab = () => {
        return (
            <ScrollView contentContainerStyle={{ padding: 16 }}>
                <Text style={styles.sectionTitle}>Global Rankings</Text>
                <View style={styles.countryTable}>
                    {MOCK_COUNTRY_STATS.map((item, index) => {
                        const isMyCountry = item.code === 'IN';
                        const progress = (item.topSpeed / MOCK_COUNTRY_STATS[0].topSpeed) * 100;

                        return (
                            <View key={item.code} style={[styles.countryRow, isMyCountry && styles.countryRowMe]}>
                                {/* Background relative bar */}
                                <View style={[styles.countryBgBar, { width: `${progress}%` }]} />
                                
                                <View style={styles.countryRowContent}>
                                    <Text style={styles.countryRank}>#{index + 1}</Text>
                                    <Text style={styles.countryFlag}>
                                        {item.code === 'IN' ? '🇮🇳' : (item.code === 'DE' ? '🇩🇪' : item.code === 'IT' ? '🇮🇹' : item.code === 'US' ? '🇺🇸' : item.code === 'BR' ? '🇧🇷' : item.code === 'GB' ? '🇬🇧' : item.code === 'ES' ? '🇪🇸' : item.code === 'FR' ? '🇫🇷' : item.code === 'JP' ? '🇯🇵' : '🇦🇺')}
                                    </Text>
                                    <View style={{flex: 1}}>
                                        <Text style={[styles.countryName, isMyCountry && {color: '#B5D829'}]}>{item.country}</Text>
                                        <Text style={styles.countryRiders}>{item.riders.toLocaleString()} riders</Text>
                                    </View>
                                    <Text style={styles.countryVal}>{item.topSpeed} km/h</Text>
                                </View>
                            </View>
                        );
                    })}
                </View>

                <Text style={[styles.sectionTitle, { marginTop: 24 }]}>Your Rank in India 🇮🇳</Text>
                <View style={styles.personalRankBox}>
                    <View style={styles.pRankCol}>
                        <Text style={styles.pRankVal}>#14,203</Text>
                        <Text style={styles.pRankLabel}>Top Speed Rank</Text>
                    </View>
                    <View style={styles.pRankCol}>
                        <Text style={styles.pRankVal}>#8,941</Text>
                        <Text style={styles.pRankLabel}>Distance Rank</Text>
                    </View>
                    <View style={styles.pRankCol}>
                        <Text style={[styles.pRankVal, {color: '#9C27B0'}]}>Top 8%</Text>
                        <Text style={styles.pRankLabel}>Overall</Text>
                    </View>
                </View>
            </ScrollView>
        );
    };

    const renderPersonalTab = () => {
        const stats = userStats || {};
        return (
            <ScrollView contentContainerStyle={{ padding: 16 }}>
                <Text style={styles.sectionTitle}>Personal Bests</Text>
                <View style={styles.personalGrid}>
                    <View style={styles.pStatCard}>
                        <Text style={[styles.pStatVal, { color: '#FF3333' }]}>{stats.topSpeed || 0} km/h</Text>
                        <Text style={styles.pStatLabel}>Top Speed</Text>
                    </View>
                    <View style={styles.pStatCard}>
                        <Text style={styles.pStatVal}>{stats.longestRide || 0} km</Text>
                        <Text style={styles.pStatLabel}>Longest Ride</Text>
                    </View>
                    <View style={styles.pStatCard}>
                        <Text style={styles.pStatVal}>4h 12m</Text>
                        <Text style={styles.pStatLabel}>Longest Duration</Text>
                    </View>
                    <View style={styles.pStatCard}>
                        <Text style={styles.pStatVal}>{stats.totalDistance || 0} km</Text>
                        <Text style={styles.pStatLabel}>Total Distance</Text>
                    </View>
                </View>

                <Text style={styles.sectionTitle}>Streaks</Text>
                <View style={styles.streakRow}>
                    <View style={styles.streakBox}>
                        <Text style={styles.streakVal}>{stats.top3Streak || 0}</Text>
                        <Text style={styles.streakLabel}>Current Streak</Text>
                    </View>
                    <View style={styles.streakBox}>
                        <Text style={styles.streakVal}>{stats.bestTop3Streak || stats.top3Streak || 0}</Text>
                        <Text style={styles.streakLabel}>Best Streak</Text>
                    </View>
                    <View style={styles.streakBox}>
                        <Text style={styles.streakVal}>{stats.totalRides || 0}</Text>
                        <Text style={styles.streakLabel}>Total Rides</Text>
                    </View>
                </View>

                <Text style={styles.sectionTitle}>Achievements</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 20 }}>
                    {ACHIEVEMENTS.map(ach => (
                        <View key={ach.id} style={[styles.achievementPill, ach.unlocked ? styles.achPillUnlocked : styles.achPillLocked]}>
                            {ach.unlocked && <Award size={14} color="#B5D829" style={{ marginRight: 6 }} />}
                            <Text style={[styles.achText, ach.unlocked ? styles.achTextUnlocked : styles.achTextLocked]}>
                                {ach.title} {!ach.unlocked && '🔒'}
                            </Text>
                        </View>
                    ))}
                </ScrollView>
            </ScrollView>
        );
    };

    return (
        <View style={[styles.container, { paddingTop: insets.top }]}>
            {/* Minimal Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Text style={styles.backBtnText}>CLOSE</Text>
                </TouchableOpacity>
            </View>

            {/* Giant Speed Hero */}
            {renderHero()}

            {/* Main Tabs */}
            <View style={styles.tabRow}>
                <TouchableOpacity onPress={() => setActiveTab('Group')} style={[styles.tab, activeTab === 'Group' && styles.tabActive]}>
                    <Trophy size={18} color={activeTab === 'Group' ? '#B5D829' : '#888'} />
                    <Text style={[styles.tabText, activeTab === 'Group' && styles.tabTextActive]}>Group</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setActiveTab('Country')} style={[styles.tab, activeTab === 'Country' && styles.tabActive]}>
                    <Globe size={18} color={activeTab === 'Country' ? '#B5D829' : '#888'} />
                    <Text style={[styles.tabText, activeTab === 'Country' && styles.tabTextActive]}>Country</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setActiveTab('Personal')} style={[styles.tab, activeTab === 'Personal' && styles.tabActive]}>
                    <User size={18} color={activeTab === 'Personal' ? '#B5D829' : '#888'} />
                    <Text style={[styles.tabText, activeTab === 'Personal' && styles.tabTextActive]}>Personal</Text>
                </TouchableOpacity>
            </View>

            {/* Tab Content */}
            <View style={{ flex: 1 }}>
                {activeTab === 'Group' && (
                    <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
                        {renderLeaderboardList('Speed')}
                        {renderLeaderboardList('Distance')}
                    </ScrollView>
                )}
                {activeTab === 'Country' && renderCountryTab()}
                {activeTab === 'Personal' && renderPersonalTab()}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#0F172A' },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', paddingHorizontal: 16, paddingVertical: 8 },
    backBtn: { paddingVertical: 6, paddingHorizontal: 16, backgroundColor: '#1E232E', borderRadius: 20 },
    backBtnText: { color: '#FFF', fontWeight: 'bold', fontSize: 12 },
    
    // Hero Styles
    heroContainer: { paddingHorizontal: 20, paddingBottom: 24, borderBottomWidth: 1, borderBottomColor: '#1E232E' },
    heroHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
    liveBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1E232E', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, borderWidth: 1, borderColor: '#2C3341' },
    liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#B5D829', marginRight: 6 },
    liveText: { color: '#B5D829', fontWeight: 'bold', fontSize: 10, letterSpacing: 1 },
    miniStatsContainer: { alignItems: 'flex-end', gap: 6 },
    miniStat: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    miniStatLabel: { color: '#888', fontSize: 10, fontWeight: 'bold' },
    miniStatVal: { color: '#FFF', fontSize: 16, fontWeight: '900' },
    speedometerWrapper: { alignItems: 'center', marginTop: -10 },
    giantSpeedVal: { 
        fontSize: 100, 
        fontWeight: '900', 
        color: '#B5D829', 
        fontFamily: Platform.OS === 'android' ? 'sans-serif-condensed' : undefined,
        letterSpacing: -2,
        includeFontPadding: false,
    },
    giantSpeedLabel: { fontSize: 16, color: '#B5D829', fontWeight: 'bold', marginTop: -20, opacity: 0.8 },
    speedBarBg: { height: 6, backgroundColor: '#1E232E', borderRadius: 3, marginTop: 20, overflow: 'hidden' },
    speedBarFill: { height: '100%', backgroundColor: '#B5D829', borderRadius: 3 },

    // Tabs
    tabRow: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#1E232E', backgroundColor: '#0B1120' },
    tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 16, gap: 8 },
    tabActive: { borderBottomWidth: 2, borderBottomColor: '#B5D829' },
    tabText: { color: '#888', fontWeight: 'bold' },
    tabTextActive: { color: '#B5D829' },

    // Leaderboards
    leaderboardSection: { padding: 16, borderBottomWidth: 4, borderBottomColor: '#1E232E' },
    lbHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 },
    lbTitle: { color: '#FFF', fontSize: 18, fontWeight: '900' },
    lbRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1E232E', padding: 12, borderRadius: 16, marginBottom: 8 },
    lbRowMe: { borderWidth: 1, borderLeftWidth: 4, borderColor: '#B5D829', backgroundColor: 'rgba(181, 216, 41, 0.08)' },
    lbRankNum: { fontWeight: '900', width: 30, fontSize: 16 },
    lbAvatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#2C3341', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
    lbAvatarText: { color: '#FFF', fontWeight: 'bold' },
    lbInfo: { flex: 1, marginRight: 12 },
    lbName: { color: '#FFF', fontWeight: 'bold', fontSize: 14 },
    lbCurrentSpeed: { color: '#888', fontSize: 10, marginTop: 2, marginBottom: 4 },
    lbProgressBg: { height: 4, backgroundColor: '#2C3341', borderRadius: 2, overflow: 'hidden' },
    lbProgressFill: { height: '100%', borderRadius: 2 },
    lbVal: { color: '#FFF', fontWeight: '900', fontSize: 18 },

    // Country
    sectionTitle: { color: '#FFF', fontSize: 18, fontWeight: '900', marginBottom: 12 },
    countryTable: { gap: 8 },
    countryRow: { borderRadius: 12, overflow: 'hidden', backgroundColor: '#1E232E' },
    countryRowMe: { borderWidth: 1, borderColor: '#B5D829' },
    countryBgBar: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: 'rgba(255,255,255,0.05)' },
    countryRowContent: { flexDirection: 'row', alignItems: 'center', padding: 12 },
    countryRank: { color: '#888', fontWeight: '900', width: 30 },
    countryFlag: { fontSize: 20, marginHorizontal: 10 },
    countryName: { color: '#FFF', fontWeight: 'bold' },
    countryRiders: { color: '#888', fontSize: 10 },
    countryVal: { color: '#FFF', fontWeight: '900', fontSize: 16 },
    personalRankBox: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#1E232E', padding: 16, borderRadius: 16 },
    pRankCol: { alignItems: 'center' },
    pRankVal: { color: '#FFF', fontSize: 24, fontWeight: '900' },
    pRankLabel: { color: '#888', fontSize: 12, fontWeight: '600', marginTop: 4 },

    // Personal
    personalGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 24 },
    pStatCard: { width: '48%', backgroundColor: '#1E232E', padding: 16, borderRadius: 16 },
    pStatVal: { color: '#FFF', fontSize: 24, fontWeight: '900' },
    pStatLabel: { color: '#888', fontSize: 12, fontWeight: '600', marginTop: 4 },
    streakRow: { flexDirection: 'row', gap: 12, marginBottom: 24 },
    streakBox: { flex: 1, backgroundColor: '#1E232E', padding: 16, borderRadius: 16, alignItems: 'center' },
    streakVal: { color: '#FFF', fontSize: 24, fontWeight: '900' },
    streakLabel: { color: '#888', fontSize: 10, fontWeight: 'bold', marginTop: 4, textAlign: 'center' },
    achPillUnlocked: { borderColor: '#B5D829', backgroundColor: 'rgba(181, 216, 41, 0.1)' },
    achPillLocked: { borderColor: '#333', backgroundColor: '#111' },
    achTextUnlocked: { color: '#B5D829', fontWeight: 'bold' },
    achTextLocked: { color: '#555', fontWeight: 'bold' },
    achievementPill: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 24, borderWidth: 1 },
    achText: { fontSize: 14 }
});
