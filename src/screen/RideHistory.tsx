import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable, ActivityIndicator, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Clock, MapPin, Users } from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { getRideHistory, Ride } from '../services/RideService';
import { parseFirebaseDate } from '../utils/dateUtils';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

type Props = {
    navigation: NativeStackNavigationProp<any>;
};

export default function RideHistory({ navigation }: Props) {
    const insets = useSafeAreaInsets();
    const { user } = useAuth();
    const { theme, colors } = useTheme();
    const [rides, setRides] = useState<Ride[]>([]);

    const styles = React.useMemo(() => createStyles(colors), [colors]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const [lastDoc, setLastDoc] = useState<any>(null);
    const [loadingMore, setLoadingMore] = useState(false);
    const [hasMore, setHasMore] = useState(true);

    const normalizeLegacyRide = (ride: Ride): Ride => ({
        ...ride,
        participants: Array.isArray(ride.participants) ? ride.participants : [],
        performance: ride.performance || {
            final_rank_tier: 'NONE',
            final_rank_points: 0,
            time_saved_sec: 0,
            actual_time_sec: 0,
            target_time_sec: 0,
            per_km_splits: []
        }
    });

    const getSortTimeMs = (ride: Ride) => {
        const perfUpdatedAt: any = ride?.performance?.updated_at;
        if (perfUpdatedAt?.toMillis) return perfUpdatedAt.toMillis();
        if (typeof perfUpdatedAt === 'string') return new Date(perfUpdatedAt).getTime() || 0;

        const createdAt: any = ride?.createdAt;
        if (createdAt?.toMillis) return createdAt.toMillis();
        if (typeof createdAt === 'string') return new Date(createdAt).getTime() || 0;
        return 0;
    };

    const fetchRides = async (isLoadMore = false) => {
        if (!user || (!isLoadMore && !loading && !refreshing && rides.length > 0)) return; // prevent unnecessary initial fetches
        if (isLoadMore && (!hasMore || loadingMore)) return;

        if (isLoadMore) setLoadingMore(true);

        try {
            const { rides: newRides, lastDoc: newDoc } = await getRideHistory(user.id, isLoadMore ? lastDoc : null);

            if (isLoadMore) {
                setRides(prev => {
                    const merged = [...prev, ...newRides].map(normalizeLegacyRide);
                    const deduped = Array.from(new Map(merged.map((r) => [r.id, r])).values());
                    deduped.sort((a, b) => getSortTimeMs(b) - getSortTimeMs(a));
                    return deduped;
                });
            } else {
                const normalized = newRides.map(normalizeLegacyRide);
                normalized.sort((a, b) => getSortTimeMs(b) - getSortTimeMs(a));
                setRides(normalized);
            }

            setLastDoc(newDoc);
            setHasMore(newRides.length === 15);
        } catch (err) {
            console.error(err);
        } finally {
            if (isLoadMore) setLoadingMore(false);
        }
    };

    useEffect(() => {
        fetchRides().finally(() => setLoading(false));
    }, [user]);

    const onRefresh = async () => {
        setRefreshing(true);
        await fetchRides(false);
        setRefreshing(false);
    };

    const renderItem = ({ item }: { item: Ride }) => (
        <Pressable onPress={() => navigation.navigate('RideSummary', { ride: item })}>
            <View style={styles.card}>
                <View style={styles.cardHeader}>
                    <Text style={styles.rideName}>{item.name || "Unnamed Ride"}</Text>
                    <View style={[styles.statusBadge, item.status === 'active' ? styles.active : styles.completed]}>
                        <Text style={styles.statusText}>{item.status.toUpperCase()}</Text>
                    </View>
                </View>

                <View style={styles.cardRow}>
                    <Clock size={16} color={colors.textSecondary} />
                    <Text style={styles.cardText}>
                        {parseFirebaseDate(item.createdAt).toLocaleDateString()} at {parseFirebaseDate(item.createdAt).toLocaleTimeString()}
                    </Text>
                </View>

                <View style={styles.cardRow}>
                    <Users size={16} color={colors.textSecondary} />
                    <Text style={styles.cardText}>{item.participants?.length || 0} Riders</Text>
                </View>

                <Text style={styles.codeText}>Code: {item.code}</Text>
            </View>
        </Pressable>
    );

    return (
        <View style={[styles.container, { paddingTop: insets.top + 20 }]}>
            <View style={styles.header}>
                <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <ArrowLeft size={24} color={colors.text} />
                </Pressable>
                <Text style={styles.title}>Ride History</Text>
            </View>

            {loading ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color="#CCFF00" />
                </View>
            ) : (
                <FlatList
                    data={rides}
                    renderItem={renderItem}
                    keyExtractor={item => item.id}
                    contentContainerStyle={styles.list}
                    refreshControl={
                        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />
                    }
                    onEndReached={() => fetchRides(true)}
                    onEndReachedThreshold={0.5}
                    ListFooterComponent={loadingMore ? <ActivityIndicator size="small" color={colors.primary} /> : null}
                    ListEmptyComponent={
                        <Text style={styles.emptyText}>No rides yet. Start your engine!</Text>
                    }
                />
            )}
        </View>
    );
}

const createStyles = (colors: any) => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
        paddingHorizontal: 20,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 20,
        gap: 20
    },
    backBtn: {
        padding: 8,
        backgroundColor: colors.surface,
        borderRadius: 12
    },
    title: {
        fontSize: 24,
        fontWeight: 'bold',
        color: colors.text,
    },
    center: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center'
    },
    list: {
        gap: 20,
        paddingBottom: 40
    },
    card: {
        backgroundColor: colors.surface,
        borderRadius: 20,
        padding: 20,
        borderWidth: 1,
        borderColor: colors.border,
        gap: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 3
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        paddingBottom: 10
    },
    rideName: {
        color: colors.text,
        fontSize: 18,
        fontWeight: 'bold'
    },
    statusBadge: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 8
    },
    active: {
        backgroundColor: 'rgba(204, 255, 0, 0.2)'
    },
    completed: {
        backgroundColor: colors.surfaceVariant
    },
    statusText: {
        color: colors.primary,
        fontSize: 10,
        fontWeight: 'bold'
    },
    cardRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10
    },
    cardText: {
        color: colors.textSecondary
    },
    codeText: {
        color: colors.textSecondary,
        fontSize: 12,
        marginTop: 5,
        textAlign: 'right'
    },
    emptyText: {
        color: colors.textSecondary,
        textAlign: 'center',
        marginTop: 50,
        fontSize: 16
    }
});
