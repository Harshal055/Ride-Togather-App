import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Trophy, Activity, Zap, Navigation } from 'lucide-react-native';
import { useTheme } from '../context/ThemeContext';
import { db } from '../firebase/firebaseConfig';
import SkeletonLoader from '../components/SkeletonLoader';

interface UserRank {
    id: string;
    displayName: string;
    photoURL?: string;
    totalDistance: number;
    topSpeed: number;
    top3Streak: number;
    dailyTopSpeed: number;
    dailyTopSpeedDate: string;
}

type SortMetric = 'DISTANCE' | 'SPEED' | 'STREAK' | 'TODAY';

export default function Leaderboard() {
    const insets = useSafeAreaInsets();
    const { colors, theme } = useTheme();
    const [users, setUsers] = useState<UserRank[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [metric, setMetric] = useState<SortMetric>('DISTANCE');

    const fetchUsers = async () => {
        try {
            const snapshot = await db.collection('users').get();
            const fetchedUsers = snapshot.docs.map(doc => {
                const data = doc.data();
                return {
                    id: doc.id,
                    displayName: data.displayName || 'Anonymous Rider',
                    photoURL: data.photoURL,
                    totalDistance: data.stats?.totalDistance || 0,
                    topSpeed: data.stats?.topSpeed || 0,
                    top3Streak: data.stats?.top3Streak || 0,
                    dailyTopSpeed: data.stats?.dailyTopSpeed || 0,
                    dailyTopSpeedDate: data.stats?.dailyTopSpeedDate || '',
                };
            });
            setUsers(fetchedUsers);
        } catch (error) {
            console.error("Failed to fetch leaderboard", error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => {
        fetchUsers();
    }, []);

    const onRefresh = useCallback(() => {
        setRefreshing(true);
        fetchUsers();
    }, []);

    const todayStr = new Date().toISOString().split('T')[0];

    const sortedUsers = [...users].sort((a, b) => {
        if (metric === 'DISTANCE') return b.totalDistance - a.totalDistance;
        if (metric === 'SPEED') return b.topSpeed - a.topSpeed;
        if (metric === 'TODAY') {
            const aSpeed = a.dailyTopSpeedDate === todayStr ? a.dailyTopSpeed : 0;
            const bSpeed = b.dailyTopSpeedDate === todayStr ? b.dailyTopSpeed : 0;
            return bSpeed - aSpeed;
        }
        return b.top3Streak - a.top3Streak;
    });

    const renderItem = ({ item, index }: { item: UserRank, index: number }) => {
        const isTop3 = index < 3;
        let rankColor = colors.textSecondary;
        if (index === 0) rankColor = '#FFD700'; // Gold
        else if (index === 1) rankColor = '#C0C0C0'; // Silver
        else if (index === 2) rankColor = '#CD7F32'; // Bronze

        let valueText = '';
        if (metric === 'DISTANCE') valueText = `${(item.totalDistance / 1000).toFixed(1)} km`;
        else if (metric === 'SPEED') valueText = `${item.topSpeed.toFixed(0)} km/h`;
        else if (metric === 'TODAY') {
            const speed = item.dailyTopSpeedDate === todayStr ? item.dailyTopSpeed : 0;
            valueText = `${speed.toFixed(0)} km/h`;
        }
        else valueText = `${item.top3Streak} Streak`;

        return (
            <View style={[styles.card, { backgroundColor: isTop3 ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.02)' }]}>
                <View style={styles.rankContainer}>
                    <Text style={[styles.rankText, { color: rankColor }]}>#{index + 1}</Text>
                </View>
                <View style={styles.userInfo}>
                    <Text style={[styles.userName, { color: colors.text }]}>{item.displayName}</Text>
                </View>
                <View style={styles.valueContainer}>
                    <Text style={[styles.valueText, { color: colors.primary }]}>{valueText}</Text>
                </View>
            </View>
        );
    };

    return (
        <View style={[styles.container, { backgroundColor: colors.background }]}>
            <LinearGradient
                colors={theme === 'dark' ? ['rgba(0,0,0,0.8)', '#000'] : ['#FFFFFF', '#F0F2F5']}
                style={StyleSheet.absoluteFill}
            />

            <View style={[styles.header, { paddingTop: insets.top + 20 }]}>
                <Text style={[styles.title, { color: colors.text }]}>Leaderboard</Text>
                <Text style={styles.subtitle}>TOP RIDERS</Text>
            </View>

            <View style={styles.tabsContainer}>
                <Pressable style={[styles.tab, metric === 'TODAY' && styles.activeTab]} onPress={() => setMetric('TODAY')}>
                    <Trophy size={14} color={metric === 'TODAY' ? '#FFF' : colors.textSecondary} />
                    <Text style={[styles.tabText, metric === 'TODAY' && styles.activeTabText]}>TODAY</Text>
                </Pressable>
                <Pressable style={[styles.tab, metric === 'DISTANCE' && styles.activeTab]} onPress={() => setMetric('DISTANCE')}>
                    <Navigation size={14} color={metric === 'DISTANCE' ? '#FFF' : colors.textSecondary} />
                    <Text style={[styles.tabText, metric === 'DISTANCE' && styles.activeTabText]}>DIST</Text>
                </Pressable>
                <Pressable style={[styles.tab, metric === 'SPEED' && styles.activeTab]} onPress={() => setMetric('SPEED')}>
                    <Activity size={14} color={metric === 'SPEED' ? '#FFF' : colors.textSecondary} />
                    <Text style={[styles.tabText, metric === 'SPEED' && styles.activeTabText]}>SPEED</Text>
                </Pressable>
                <Pressable style={[styles.tab, metric === 'STREAK' && styles.activeTab]} onPress={() => setMetric('STREAK')}>
                    <Zap size={14} color={metric === 'STREAK' ? '#FFF' : colors.textSecondary} />
                    <Text style={[styles.tabText, metric === 'STREAK' && styles.activeTabText]}>STREAK</Text>
                </Pressable>
            </View>

            {loading ? (
                <View style={styles.listContainer}>
                    {[1, 2, 3, 4, 5].map(i => (
                        <View key={i} style={styles.card}>
                            <SkeletonLoader width={30} height={20} />
                            <SkeletonLoader width={150} height={20} />
                            <SkeletonLoader width={60} height={20} />
                        </View>
                    ))}
                </View>
            ) : (
                <FlatList
                    data={sortedUsers}
                    keyExtractor={item => item.id}
                    renderItem={renderItem}
                    contentContainerStyle={styles.listContainer}
                    showsVerticalScrollIndicator={false}
                    refreshControl={
                        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
                    }
                />
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    header: {
        paddingHorizontal: 24,
        marginBottom: 20,
    },
    title: {
        fontSize: 32,
        fontWeight: '900',
        letterSpacing: -1,
    },
    subtitle: {
        fontSize: 12,
        fontWeight: '800',
        color: '#9E9E9E',
        letterSpacing: 1.5,
        marginTop: 4,
    },
    tabsContainer: {
        flexDirection: 'row',
        paddingHorizontal: 20,
        marginBottom: 20,
        gap: 10,
    },
    tab: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(255,255,255,0.05)',
        paddingVertical: 12,
        borderRadius: 12,
        gap: 6,
    },
    activeTab: {
        backgroundColor: '#2563EB',
    },
    tabText: {
        fontSize: 11,
        fontWeight: '800',
        color: '#9E9E9E',
        letterSpacing: 1,
    },
    activeTabText: {
        color: '#FFF',
    },
    listContainer: {
        paddingHorizontal: 20,
        paddingBottom: 100,
        gap: 12,
    },
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
        borderRadius: 16,
        justifyContent: 'space-between',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.05)',
    },
    rankContainer: {
        width: 40,
    },
    rankText: {
        fontSize: 18,
        fontWeight: '900',
    },
    userInfo: {
        flex: 1,
    },
    userName: {
        fontSize: 16,
        fontWeight: '700',
    },
    valueContainer: {
        alignItems: 'flex-end',
    },
    valueText: {
        fontSize: 14,
        fontWeight: '800',
    }
});
