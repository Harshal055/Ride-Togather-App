import React, { useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Trophy, Share2, AlertTriangle, Zap, Navigation, Clock, Activity } from 'lucide-react-native';

export default function TripSummaryCard({ route, navigation }: any) {
    const { stats } = route.params || {};
    const insets = useSafeAreaInsets();
    
    // Scale animation for entry
    const scaleAnim = useRef(new Animated.Value(0.9)).current;
    const opacityAnim = useRef(new Animated.Value(0)).current;

    React.useEffect(() => {
        Animated.parallel([
            Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, tension: 50, friction: 7 }),
            Animated.timing(opacityAnim, { toValue: 1, duration: 400, useNativeDriver: true })
        ]).start();
    }, []);

    const scoreColor = stats?.drivingScore >= 90 ? '#B5D829' : (stats?.drivingScore >= 70 ? '#FFD700' : '#FF3333');

    const handleShare = () => {
        // Mock share for now, ideally use react-native-view-shot + expo-sharing
        alert("Sharing TripRank Summary card! (ViewShot integration required for actual image export)");
    };

    return (
        <View style={styles.overlay}>
            <Animated.View style={[styles.card, { transform: [{ scale: scaleAnim }], opacity: opacityAnim }]}>
                
                <View style={styles.header}>
                    <Text style={styles.title}>Trip Complete!</Text>
                    <Trophy color="#FFD700" size={24} />
                </View>

                {/* Score Section */}
                <View style={styles.scoreContainer}>
                    <View style={[styles.scoreRing, { borderColor: scoreColor }]}>
                        <Text style={[styles.scoreText, { color: scoreColor }]}>{stats?.drivingScore || 0}</Text>
                        <Text style={styles.scoreLabel}>TripRank</Text>
                    </View>
                </View>

                {/* Behavior Stats */}
                <Text style={styles.sectionTitle}>Driving Behavior</Text>
                <View style={styles.grid}>
                    <View style={styles.statBox}>
                        <AlertTriangle color="#FF3333" size={16} />
                        <Text style={styles.statVal}>{stats?.hardBrakingCount || 0}</Text>
                        <Text style={styles.statLabel}>Hard Brakes</Text>
                    </View>
                    <View style={styles.statBox}>
                        <Zap color="#FFD700" size={16} />
                        <Text style={styles.statVal}>{stats?.hardAccelerationCount || 0}</Text>
                        <Text style={styles.statLabel}>Rapid Accels</Text>
                    </View>
                    <View style={styles.statBox}>
                        <Activity color="#4285F4" size={16} />
                        <Text style={styles.statVal}>{stats?.sharpCorneringCount || 0}</Text>
                        <Text style={styles.statLabel}>Sharp Corners</Text>
                    </View>
                </View>

                {/* Telemetry Stats */}
                <Text style={[styles.sectionTitle, { marginTop: 16 }]}>Telemetry</Text>
                <View style={styles.telemetryRow}>
                    <View style={styles.tStat}>
                        <Text style={styles.tVal}>{Math.round(stats?.maxSpeedKmH || 0)} <Text style={styles.tUnit}>km/h</Text></Text>
                        <Text style={styles.tLabel}>Max Speed</Text>
                    </View>
                    <View style={styles.tStat}>
                        <Text style={styles.tVal}>{Math.round(stats?.avgSpeedKmH || 0)} <Text style={styles.tUnit}>km/h</Text></Text>
                        <Text style={styles.tLabel}>Avg Speed</Text>
                    </View>
                    <View style={styles.tStat}>
                        <Text style={styles.tVal}>{(stats?.totalDistanceKm || 0).toFixed(1)} <Text style={styles.tUnit}>km</Text></Text>
                        <Text style={styles.tLabel}>Distance</Text>
                    </View>
                </View>

                {/* Actions */}
                <View style={styles.actionRow}>
                    <TouchableOpacity style={styles.shareBtn} onPress={handleShare}>
                        <Share2 color="#000" size={18} />
                        <Text style={styles.shareText}>SHARE</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.doneBtn} onPress={() => navigation.popToTop()}>
                        <Text style={styles.doneText}>DONE</Text>
                    </TouchableOpacity>
                </View>

            </Animated.View>
        </View>
    );
}

const styles = StyleSheet.create({
    overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'center', alignItems: 'center', padding: 20 },
    card: { width: '100%', backgroundColor: '#1E232E', borderRadius: 24, padding: 24, shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.5, shadowRadius: 20, elevation: 10 },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
    title: { color: '#FFF', fontSize: 24, fontWeight: '900' },
    scoreContainer: { alignItems: 'center', marginBottom: 24 },
    scoreRing: { width: 120, height: 120, borderRadius: 60, borderWidth: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0F172A' },
    scoreText: { fontSize: 40, fontWeight: '900', includeFontPadding: false },
    scoreLabel: { color: '#888', fontSize: 12, fontWeight: 'bold', marginTop: -4 },
    sectionTitle: { color: '#FFF', fontSize: 14, fontWeight: 'bold', marginBottom: 12 },
    grid: { flexDirection: 'row', gap: 10 },
    statBox: { flex: 1, backgroundColor: '#0F172A', padding: 12, borderRadius: 16, alignItems: 'center' },
    statVal: { color: '#FFF', fontSize: 20, fontWeight: '900', marginVertical: 4 },
    statLabel: { color: '#888', fontSize: 10, fontWeight: 'bold' },
    telemetryRow: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#0F172A', padding: 16, borderRadius: 16 },
    tStat: { alignItems: 'center' },
    tVal: { color: '#FFF', fontSize: 22, fontWeight: '900' },
    tUnit: { fontSize: 12, color: '#888' },
    tLabel: { color: '#888', fontSize: 10, fontWeight: 'bold', marginTop: 4 },
    actionRow: { flexDirection: 'row', gap: 12, marginTop: 24 },
    shareBtn: { flex: 1, flexDirection: 'row', backgroundColor: '#B5D829', padding: 16, borderRadius: 16, justifyContent: 'center', alignItems: 'center', gap: 8 },
    shareText: { color: '#000', fontWeight: '900', fontSize: 16 },
    doneBtn: { flex: 1, backgroundColor: '#333', padding: 16, borderRadius: 16, justifyContent: 'center', alignItems: 'center' },
    doneText: { color: '#FFF', fontWeight: '900', fontSize: 16 }
});
