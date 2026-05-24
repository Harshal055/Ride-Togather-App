import React, { useEffect, useState, useMemo } from 'react';
import { View, Text, StyleSheet, Dimensions, ActivityIndicator, TouchableOpacity, ScrollView } from 'react-native';
import MapView, { Polyline, Marker, PROVIDER_GOOGLE } from '../utils/nativeMaps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { getRidePath, Ride } from '../services/RideService';
import { decodePolyline } from '../utils/geoUtils';
import { ArrowLeft, Clock, Zap, Target } from 'lucide-react-native';

type Props = {
    route: any;
    navigation: any;
};

export default function RideSummary({ route, navigation }: Props) {
    const { ride } = route.params as { ride: Ride };
    const { colors, theme } = useTheme();
    const insets = useSafeAreaInsets();
    const [path, setPath] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    const styles = useMemo(() => createStyles(colors, insets), [colors, insets]);

    useEffect(() => {
        getRidePath(ride.id)
            .then(data => setPath(data))
            .catch(err => console.warn("Failed to load path", err))
            .finally(() => setLoading(false));
    }, [ride.id]);

    const initialRegion = useMemo(() => {
        if (path.length > 0) {
            return {
                latitude: path[0].latitude,
                longitude: path[0].longitude,
                latitudeDelta: 0.05,
                longitudeDelta: 0.05,
            };
        } else if (ride.destination) {
            return {
                latitude: ride.destination.latitude,
                longitude: ride.destination.longitude,
                latitudeDelta: 0.1,
                longitudeDelta: 0.1
            }
        }
        return undefined;
    }, [path, ride]);

    const plannedRoute = useMemo(() => {
        if (ride.destination?.routePolyline) {
            return decodePolyline(ride.destination.routePolyline);
        }
        return [];
    }, [ride]);

    const performance = ride.performance || {};
    const splits = Array.isArray(performance.per_km_splits) ? performance.per_km_splits : [];
    const rankTier = (performance.final_rank_tier || 'NONE') as 'NONE' | 'BRONZE' | 'SILVER' | 'GOLD';

    const rankTheme = useMemo(() => {
        if (rankTier === 'GOLD') {
            return { bg: 'rgba(245, 158, 11, 0.18)', border: 'rgba(245, 158, 11, 0.6)', text: '#FCD34D', glow: '#F59E0B' };
        }
        if (rankTier === 'SILVER') {
            return { bg: 'rgba(148, 163, 184, 0.2)', border: 'rgba(203, 213, 225, 0.7)', text: '#E2E8F0', glow: '#CBD5E1' };
        }
        if (rankTier === 'BRONZE') {
            return { bg: 'rgba(180, 83, 9, 0.2)', border: 'rgba(217, 119, 6, 0.7)', text: '#FDBA74', glow: '#D97706' };
        }
        return { bg: 'rgba(107, 114, 128, 0.16)', border: 'rgba(156, 163, 175, 0.45)', text: '#D1D5DB', glow: '#9CA3AF' };
    }, [rankTier]);

    const formatDuration = (totalSec: number) => {
        if (!Number.isFinite(totalSec)) return '--:--';
        const safe = Math.max(0, Math.round(totalSec));
        const hh = Math.floor(safe / 3600);
        const mm = Math.floor((safe % 3600) / 60);
        const ss = safe % 60;
        if (hh > 0) return `${hh}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
        return `${mm}:${String(ss).padStart(2, '0')}`;
    };

    const formatTimeSaved = (sec: number) => {
        if (!Number.isFinite(sec)) return '--:--';
        const abs = Math.abs(Math.round(sec));
        const mm = Math.floor(abs / 60);
        const ss = abs % 60;
        return `${sec >= 0 ? '+' : '-'}${mm}:${String(ss).padStart(2, '0')}`;
    };

    // Calculate actual stats from path if available, else fallback to ride stats
    const stats = useMemo(() => {
        if (path.length < 2) return { maxSpeed: ride.stats?.maxSpeed || 0, distance: ride.stats?.distance || 0, avgSpeed: 0 };

        let maxSpeed = 0;
        let totalSpeed = 0;
        let speedCount = 0;

        path.forEach(p => {
            if (p.speed > maxSpeed) maxSpeed = p.speed;
            if (p.speed > 0) {
                totalSpeed += p.speed;
                speedCount++;
            }
        });

        return {
            maxSpeed: Math.round(maxSpeed),
            avgSpeed: speedCount > 0 ? Math.round(totalSpeed / speedCount) : 0,
            distance: ride.stats?.distance || 0
        };
    }, [path, ride]);

    return (
        <View style={styles.container}>
            {/* Elegant Header */}
            <View style={styles.topHeaderNav}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.circularBtn}>
                    <ArrowLeft size={24} color={colors.text} />
                </TouchableOpacity>
                <View style={styles.titleBadge}>
                    <Text style={styles.titleBadgeText}>RIDE STORY</Text>
                </View>
                <View style={[styles.navRankBadge, theme === 'dark' ? styles.navRankBadgeDark : styles.navRankBadgeLight]}>
                    <Text style={[styles.navRankText, theme === 'dark' ? styles.navRankTextDark : styles.navRankTextLight]}>{rankTier}</Text>
                </View>
            </View>

            {/* Map */}
            <View style={styles.mapContainer}>
                {loading ? (
                    <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 50 }} />
                ) : (
                    <MapView
                        key={theme === 'dark' ? 'dark' : 'light'}
                        provider={PROVIDER_GOOGLE}
                        style={styles.map}
                        initialRegion={initialRegion}
                        customMapStyle={theme === 'dark' ? require('../utils/mapStyles').darkMapStyle : undefined}
                    >
                        {/* Actual Path (Green) */}
                        <Polyline
                            coordinates={path.map(p => ({ latitude: p.latitude, longitude: p.longitude }))}
                            strokeColor="#34A853" // Google Green
                            strokeWidth={4}
                            zIndex={10}
                        />

                        {/* Planned Route (Blue/Grey) */}
                        {plannedRoute.length > 0 && (
                            <Polyline
                                coordinates={plannedRoute}
                                strokeColor={colors.border}
                                strokeWidth={3}
                                lineDashPattern={[10, 5]}
                                zIndex={5}
                            />
                        )}

                        {path.length > 0 && (
                            <Marker coordinate={{ latitude: path[0].latitude, longitude: path[0].longitude }} title="Start" pinColor="green" />
                        )}
                        {path.length > 0 && (
                            <Marker coordinate={{ latitude: path[path.length - 1].latitude, longitude: path[path.length - 1].longitude }} title="End" pinColor="red" />
                        )}
                    </MapView>
                )}
            </View>

            <View style={styles.storyOverlay}>
                <ScrollView style={styles.storyScroll} showsVerticalScrollIndicator={false}>
                    <View style={styles.storyCard}>
                        <View style={styles.storyHeader}>
                            <Text style={styles.rideName}>{ride.name || "Group Ride"}</Text>
                            <Text style={styles.date}>{new Date(ride.createdAt?.seconds * 1000 || Date.now()).toDateString()}</Text>
                        </View>

                        <View style={[styles.rankCard, { backgroundColor: rankTheme.bg, borderColor: rankTheme.border, shadowColor: rankTheme.glow }]}>
                            <Text style={styles.rankTitle}>TRIP RANK</Text>
                            <Text style={[styles.rankTier, { color: rankTheme.text }]}>{rankTier}</Text>
                            <Text style={styles.rankPoints}>{performance.final_rank_points || 0} pts</Text>
                            <View style={styles.rankMetaRow}>
                                <View style={styles.rankMetaBox}>
                                    <Text style={styles.rankMetaLabel}>TIME SAVED</Text>
                                    <Text style={[styles.rankMetaValue, { color: (performance.time_saved_sec || 0) >= 0 ? '#34A853' : '#FF6B6B' }]}>
                                        {formatTimeSaved(performance.time_saved_sec || 0)}
                                    </Text>
                                </View>
                                <View style={styles.rankMetaBox}>
                                    <Text style={styles.rankMetaLabel}>ACTUAL</Text>
                                    <Text style={styles.rankMetaValue}>{formatDuration(performance.actual_time_sec || 0)}</Text>
                                </View>
                                <View style={styles.rankMetaBox}>
                                    <Text style={styles.rankMetaLabel}>TARGET</Text>
                                    <Text style={styles.rankMetaValue}>{formatDuration(performance.target_time_sec || 0)}</Text>
                                </View>
                            </View>
                        </View>

                        <View style={styles.statsGrid}>
                            <View style={styles.statBox}>
                                <View style={styles.iconCircle}>
                                    <Zap size={18} color="#FFF" />
                                </View>
                                <Text style={styles.statValue}>{stats.maxSpeed}</Text>
                                <Text style={styles.statLabel}>MAX KM/H</Text>
                            </View>

                            <View style={styles.statBox}>
                                <View style={[styles.iconCircle, { backgroundColor: '#34A853' }]}>
                                    <Target size={18} color="#FFF" />
                                </View>
                                <Text style={styles.statValue}>{stats.avgSpeed}</Text>
                                <Text style={styles.statLabel}>AVG PACE</Text>
                            </View>

                            <View style={styles.statBox}>
                                <View style={[styles.iconCircle, { backgroundColor: '#FF9F0A' }]}>
                                    <Clock size={18} color="#FFF" />
                                </View>
                                <Text style={styles.statValue}>{ride.stats?.duration ? Math.round(ride.stats.duration / 60) + 'm' : '-'}</Text>
                                <Text style={styles.statLabel}>DURATION</Text>
                            </View>
                        </View>

                        <View style={styles.splitsCard}>
                            <Text style={styles.splitsTitle}>PER-KM SPLITS</Text>
                            {splits.length === 0 && (
                                <Text style={styles.emptySplits}>No split data recorded for this trip.</Text>
                            )}
                            {splits.map((split: any, idx: number) => (
                                <View key={`${split.kmIndex || idx}-${idx}`} style={styles.splitRow}>
                                    <Text style={styles.splitKm}>KM {split.kmIndex || idx + 1}</Text>
                                    <Text style={styles.splitTime}>{formatDuration(split.durationSec || 0)}</Text>
                                    <Text style={styles.splitMeta}>
                                        Pace {formatDuration(split.paceSecPerKm || 0)}/km
                                    </Text>
                                    <Text style={styles.splitMeta}>
                                        Avg {Math.round((split.avgSpeedKmh || 0) * 10) / 10} km/h
                                    </Text>
                                </View>
                            ))}
                        </View>
                    </View>
                </ScrollView>
            </View>
        </View>
    );
}

const createStyles = (colors: any, insets: any) => StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    topHeaderNav: {
        position: 'absolute', top: insets.top + 10, left: 20, right: 20, zIndex: 10,
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'
    },
    circularBtn: {
        width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface,
        alignItems: 'center', justifyContent: 'center',
        shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, elevation: 5
    },
    titleBadge: {
        backgroundColor: colors.surface,
        paddingHorizontal: 16, paddingVertical: 8,
        borderRadius: 20,
        shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, elevation: 5
    },
    titleBadgeText: {
        fontSize: 14, fontWeight: '900', color: colors.primary, letterSpacing: 1
    },
    navRankBadge: {
        minWidth: 54,
        height: 40,
        borderRadius: 20,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 10,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 8,
        elevation: 4
    },
    navRankBadgeLight: {
        backgroundColor: '#E9D5FF',
        borderColor: '#C4B5FD',
        shadowColor: '#A78BFA',
    },
    navRankBadgeDark: {
        backgroundColor: '#2E1065',
        borderColor: '#7C3AED',
        shadowColor: '#7C3AED',
    },
    navRankText: {
        fontSize: 10,
        fontWeight: '900',
        letterSpacing: 0.6,
    },
    navRankTextLight: {
        color: '#5B21B6'
    },
    navRankTextDark: {
        color: '#E9D5FF'
    },
    mapContainer: { flex: 1, backgroundColor: '#1A1A1A' },
    map: { width: '100%', height: '100%' },
    storyOverlay: {
        position: 'absolute',
        bottom: insets.bottom + 20,
        left: 20, right: 20,
        zIndex: 20,
        maxHeight: Dimensions.get('window').height * 0.6,
    },
    storyScroll: {
        maxHeight: Dimensions.get('window').height * 0.6,
    },
    storyCard: {
        backgroundColor: 'rgba(30, 30, 30, 0.85)', // Semi-transparent dark
        borderRadius: 24,
        padding: 24,
        borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
        shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.3, shadowRadius: 15, elevation: 15
    },
    rankCard: {
        backgroundColor: 'rgba(255,255,255,0.06)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.12)',
        borderRadius: 18,
        padding: 16,
        marginBottom: 16,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.25,
        shadowRadius: 14,
        elevation: 6
    },
    rankTitle: { color: '#BDBDBD', fontSize: 11, fontWeight: '800', letterSpacing: 1 },
    rankTier: { color: '#FFD54F', fontSize: 30, fontWeight: '900', marginTop: 4 },
    rankPoints: { color: '#E0E0E0', fontSize: 13, fontWeight: '800', marginTop: 2 },
    rankMetaRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
    rankMetaBox: { flex: 1, backgroundColor: 'rgba(255,255,255,0.04)', borderRadius: 12, padding: 10 },
    rankMetaLabel: { color: '#9E9E9E', fontSize: 9, fontWeight: '800', letterSpacing: 0.8 },
    rankMetaValue: { color: '#FFF', fontSize: 15, fontWeight: '900', marginTop: 2 },
    storyHeader: {
        alignItems: 'center',
        marginBottom: 20
    },
    rideName: { fontSize: 28, fontWeight: '900', color: '#FFF', marginBottom: 4, textAlign: 'center' },
    date: { fontSize: 13, color: '#AAA', fontWeight: '600', letterSpacing: 0.5 },
    statsGrid: { flexDirection: 'row', justifyContent: 'space-between' },
    statBox: {
        alignItems: 'center',
        backgroundColor: 'rgba(255,255,255,0.05)',
        borderRadius: 16,
        padding: 12,
        flex: 1,
        marginHorizontal: 4,
        borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)'
    },
    iconCircle: {
        width: 36, height: 36, borderRadius: 18,
        backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center',
        marginBottom: 8
    },
    statValue: { fontSize: 20, fontWeight: '900', color: '#FFF', marginBottom: 2 },
    statLabel: { fontSize: 9, fontWeight: '800', color: '#AAA', letterSpacing: 1 },
    splitsCard: {
        marginTop: 14,
        backgroundColor: 'rgba(255,255,255,0.03)',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.08)',
        padding: 12,
    },
    splitsTitle: { color: '#E0E0E0', fontSize: 12, fontWeight: '900', letterSpacing: 0.8, marginBottom: 8 },
    emptySplits: { color: '#9E9E9E', fontSize: 12, fontWeight: '600' },
    splitRow: {
        backgroundColor: 'rgba(255,255,255,0.04)',
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 10,
        marginBottom: 8
    },
    splitKm: { color: '#FFF', fontWeight: '900', fontSize: 13 },
    splitTime: { color: '#FFD54F', fontWeight: '900', fontSize: 15, marginTop: 2 },
    splitMeta: { color: '#BDBDBD', fontWeight: '700', fontSize: 11, marginTop: 2 },
});
