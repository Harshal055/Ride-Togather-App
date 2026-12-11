import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, ActivityIndicator, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { db } from '../firebase/firebaseConfig';
import { useAuth } from '../context/AuthContext';
import { Trophy, AlertTriangle, Zap, Activity, Clock } from 'lucide-react-native';

export default function TripRankScreen() {
    const { user } = useAuth();
    const insets = useSafeAreaInsets();
    const [history, setHistory] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<'HISTORY' | 'INSIGHTS'>('HISTORY');

    useEffect(() => {
        if (!user) return;
        const unsub = db.collection('users').doc(user.id).collection('tripHistory')
            .orderBy('timestamp', 'desc')
            .onSnapshot(snap => {
                const data = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
                setHistory(data);
                setLoading(false);
            }, err => {
                console.error("Failed to fetch trip history", err);
                setLoading(false);
            });
        return () => unsub();
    }, [user]);

    const renderHistoryItem = ({ item }: { item: any }) => {
        const date = item.timestamp?.toDate ? item.timestamp.toDate() : new Date();
        const scoreColor = item.drivingScore >= 90 ? '#B5D829' : (item.drivingScore >= 70 ? '#FFD700' : '#FF3333');

        return (
            <View style={styles.card}>
                <View style={styles.cardHeader}>
                    <Text style={styles.date}>{date.toLocaleDateString()} • {date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
                    <View style={[styles.scoreBadge, { backgroundColor: scoreColor }]}>
                        <Text style={styles.scoreText}>{item.drivingScore || 0}</Text>
                    </View>
                </View>
                
                <View style={styles.statsRow}>
                    <View style={styles.stat}>
                        <Text style={styles.statVal}>{(item.totalDistanceKm || 0).toFixed(1)} <Text style={styles.statUnit}>km</Text></Text>
                    </View>
                    <View style={styles.stat}>
                        <Text style={styles.statVal}>{Math.round(item.durationSeconds / 60)} <Text style={styles.statUnit}>min</Text></Text>
                    </View>
                    <View style={styles.stat}>
                        <Text style={styles.statVal}>{Math.round(item.maxSpeedKmH || 0)} <Text style={styles.statUnit}>km/h max</Text></Text>
                    </View>
                </View>

                <View style={styles.behaviorRow}>
                    <View style={styles.behaviorItem}>
                        <AlertTriangle color="#FF3333" size={14} />
                        <Text style={styles.behaviorText}>{item.hardBrakingCount || 0}</Text>
                    </View>
                    <View style={styles.behaviorItem}>
                        <Zap color="#FFD700" size={14} />
                        <Text style={styles.behaviorText}>{item.hardAccelerationCount || 0}</Text>
                    </View>
                    <View style={styles.behaviorItem}>
                        <Activity color="#4285F4" size={14} />
                        <Text style={styles.behaviorText}>{item.sharpCorneringCount || 0}</Text>
                    </View>
                </View>
            </View>
        );
    };

    const renderInsights = () => {
        if (history.length === 0) return <Text style={styles.emptyText}>No rides yet to generate insights.</Text>;
        
        const avgScore = Math.round(history.reduce((acc, curr) => acc + (curr.drivingScore || 0), 0) / history.length);
        const totalBrakes = history.reduce((acc, curr) => acc + (curr.hardBrakingCount || 0), 0);
        
        return (
            <View style={styles.insightsContainer}>
                <View style={styles.insightBox}>
                    <Trophy color="#FFD700" size={32} />
                    <Text style={styles.insightVal}>{avgScore}</Text>
                    <Text style={styles.insightLabel}>Avg TripRank</Text>
                </View>
                <View style={styles.insightBox}>
                    <AlertTriangle color="#FF3333" size={32} />
                    <Text style={styles.insightVal}>{totalBrakes}</Text>
                    <Text style={styles.insightLabel}>Total Hard Brakes</Text>
                </View>
            </View>
        );
    };

    return (
        <View style={[styles.container, { paddingTop: insets.top }]}>
            <View style={styles.header}>
                <Text style={styles.title}>TripRank</Text>
            </View>
            
            <View style={styles.tabs}>
                <TouchableOpacity onPress={() => setActiveTab('HISTORY')} style={[styles.tab, activeTab === 'HISTORY' && styles.activeTab]}>
                    <Text style={[styles.tabText, activeTab === 'HISTORY' && styles.activeTabText]}>History</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setActiveTab('INSIGHTS')} style={[styles.tab, activeTab === 'INSIGHTS' && styles.activeTab]}>
                    <Text style={[styles.tabText, activeTab === 'INSIGHTS' && styles.activeTabText]}>Insights</Text>
                </TouchableOpacity>
            </View>

            {loading ? (
                <ActivityIndicator size="large" color="#B5D829" style={{ marginTop: 50 }} />
            ) : (
                activeTab === 'HISTORY' ? (
                    <FlatList
                        data={history}
                        keyExtractor={item => item.id}
                        renderItem={renderHistoryItem}
                        contentContainerStyle={styles.list}
                        ListEmptyComponent={<Text style={styles.emptyText}>No ride history found.</Text>}
                    />
                ) : (
                    renderInsights()
                )
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#121620' },
    header: { padding: 20, paddingBottom: 10 },
    title: { color: '#FFF', fontSize: 28, fontWeight: '900', fontFamily: 'sans-serif-condensed' },
    tabs: { flexDirection: 'row', paddingHorizontal: 20, marginBottom: 10 },
    tab: { flex: 1, paddingVertical: 12, alignItems: 'center', borderBottomWidth: 2, borderBottomColor: '#333' },
    activeTab: { borderBottomColor: '#B5D829' },
    tabText: { color: '#888', fontWeight: 'bold' },
    activeTabText: { color: '#B5D829' },
    list: { padding: 20 },
    card: { backgroundColor: '#1E232E', borderRadius: 16, padding: 16, marginBottom: 12 },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
    date: { color: '#888', fontSize: 12, fontWeight: '600' },
    scoreBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
    scoreText: { color: '#000', fontWeight: '900', fontSize: 14 },
    statsRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: '#333' },
    stat: { alignItems: 'center' },
    statVal: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
    statUnit: { color: '#888', fontSize: 12 },
    behaviorRow: { flexDirection: 'row', gap: 16 },
    behaviorItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    behaviorText: { color: '#FFF', fontSize: 12, fontWeight: 'bold' },
    emptyText: { color: '#888', textAlign: 'center', marginTop: 50 },
    insightsContainer: { padding: 20, flexDirection: 'row', gap: 16, flexWrap: 'wrap' },
    insightBox: { flex: 1, minWidth: '45%', backgroundColor: '#1E232E', padding: 20, borderRadius: 16, alignItems: 'center' },
    insightVal: { color: '#FFF', fontSize: 32, fontWeight: '900', marginVertical: 8 },
    insightLabel: { color: '#888', fontSize: 12, fontWeight: 'bold' }
});
