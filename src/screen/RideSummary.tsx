import React, { useEffect, useState, useMemo } from 'react';
import { View, Text, StyleSheet, Dimensions, ActivityIndicator, TouchableOpacity } from 'react-native';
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
                <View style={{ width: 40 }} /> {/* Spacer */}
            </View>

            {/* Map */}
            <View style={styles.mapContainer}>
                {loading ? (
                    <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 50 }} />
                ) : (
                    <MapView
                        provider={PROVIDER_GOOGLE}
                        style={styles.map}
                        initialRegion={initialRegion}
                        customMapStyle={theme === 'dark' ? require('../utils/mapStyles').darkMapStyle : []}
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

            {/* Floating Story Card Overlay */}
            <View style={styles.storyOverlay}>
                <View style={styles.storyCard}>
                    <View style={styles.storyHeader}>
                        <Text style={styles.rideName}>{ride.name || "Group Ride"}</Text>
                        <Text style={styles.date}>{new Date(ride.createdAt?.seconds * 1000 || Date.now()).toDateString()}</Text>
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
                            <Text style={styles.statLabel}>AVG Pkt</Text>
                        </View>

                        <View style={styles.statBox}>
                            <View style={[styles.iconCircle, { backgroundColor: '#FF9F0A' }]}>
                                <Clock size={18} color="#FFF" />
                            </View>
                            <Text style={styles.statValue}>{ride.stats?.duration ? Math.round(ride.stats.duration / 60) + 'm' : '-'}</Text>
                            <Text style={styles.statLabel}>DURATION</Text>
                        </View>
                    </View>
                </View>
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
    mapContainer: { flex: 1, backgroundColor: '#1A1A1A' },
    map: { width: '100%', height: '100%' },
    storyOverlay: {
        position: 'absolute',
        bottom: insets.bottom + 20,
        left: 20, right: 20,
        zIndex: 20,
    },
    storyCard: {
        backgroundColor: 'rgba(30, 30, 30, 0.85)', // Semi-transparent dark
        borderRadius: 24,
        padding: 24,
        borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
        shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.3, shadowRadius: 15, elevation: 15
    },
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
});
