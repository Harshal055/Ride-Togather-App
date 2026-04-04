import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, FlatList, RefreshControl } from 'react-native';
import { Alert } from '../utils/Alert';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Users, Plus, QrCode, UserPlus, Trash2, ArrowRight, MessageSquare } from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { getRideHistory, leaveRide, deleteRide, Ride } from '../services/RideService';
import { getDrafts, deleteDraft, RideDraft } from '../services/DraftService';
import { Save, Edit2 } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import SkeletonLoader from '../components/SkeletonLoader';

export default function Groups() {
    const insets = useSafeAreaInsets();
    const navigation = useNavigation<any>();
    const { theme, colors } = useTheme();
    const { user } = useAuth();
    const [groups, setGroups] = useState<Ride[]>([]);
    const [drafts, setDrafts] = useState<Ride[]>([]);
    const [viewMode, setViewMode] = useState<'ACTIVE' | 'DRAFTS'>('ACTIVE');
    const [loading, setLoading] = useState(true);

    const styles = React.useMemo(() => createStyles(colors), [colors]);

    const activeRides = useMemo(
        () => groups.filter(ride => ['active', 'WAITING', 'IN_PROGRESS'].includes(ride.status)),
        [groups]
    );

    const draftRides = useMemo(
        () => drafts.filter(ride => ride.status === 'DRAFT'),
        [drafts]
    );

    const activeRideKeyExtractor = useCallback((item: Ride) => item.id, []);
    const draftRideKeyExtractor = useCallback((item: Ride) => item.id, []);

    const renderActiveRideItem = useCallback(({ item }: { item: Ride }) => (
        <Pressable
            style={styles.groupCard}
            onPress={() => navigateToScreen('MapScreen', { rideCode: item.code })}
        >
            <LinearGradient
                colors={theme === 'dark'
                    ? ['rgba(40,40,40,0.7)', 'rgba(20,20,20,0.8)']
                    : ['rgba(255,255,255,0.9)', 'rgba(255,255,255,0.7)']}
                style={StyleSheet.absoluteFill}
            />

            <View style={styles.groupContent}>
                <View style={styles.groupIconContainer}>
                    <LinearGradient
                        colors={['#2563EB', '#1D4ED8']}
                        style={StyleSheet.absoluteFill}
                    />
                    <Users size={20} color="#FFF" />
                </View>

                <View style={styles.groupInfo}>
                    <Text style={styles.groupName}>{item.name}</Text>
                    <View style={styles.codeContainer}>
                        <Text style={styles.codeLabel}>CODE:</Text>
                        <Text style={styles.codeValue}>{item.code}</Text>
                    </View>
                </View>

                <View style={styles.statusBadge}>
                    <View style={[styles.statusDot, { backgroundColor: '#10B981' }]} />
                    <Text style={styles.statusText}>{item.status}</Text>
                </View>
            </View>

            <View style={styles.cardFooter}>
                <View style={styles.ridersInfo}>
                    <Users size={14} color={colors.textSecondary} />
                    <Text style={styles.ridersText}>{item.participants?.length || 1} Riders</Text>
                </View>

                <Pressable
                    onPress={() => handleDelete(item)}
                    style={styles.deleteBtn}
                >
                    <Trash2 size={16} color={colors.error} />
                </Pressable>
            </View>
        </Pressable>
    ), [styles, theme, colors.textSecondary, colors.error, handleDelete]);

    const renderDraftRideItem = useCallback(({ item }: { item: Ride }) => (
        <Pressable
            style={[styles.groupCard, { borderColor: colors.border }]}
            onPress={() => navigateToScreen('CreateRide', { draft: item })}
        >
            <View style={[styles.groupContent, { backgroundColor: colors.surface }]}>
                <View style={[styles.groupIconContainer, { backgroundColor: colors.surfaceVariant }]}>
                    <Save size={20} color={colors.primary} />
                </View>

                <View style={styles.groupInfo}>
                    <Text style={styles.groupName}>{item.name}</Text>
                    <Text style={styles.codeLabel}>DRAFT • {item.vehicleType}</Text>
                </View>

                <Pressable
                    onPress={() => handleDeleteDraft(item.id)}
                    style={styles.deleteBtn}
                >
                    <Trash2 size={16} color={colors.textSecondary} />
                </Pressable>

                <Pressable
                    onPress={() => navigateToScreen('RideChat', { rideId: item.id, rideCode: item.code })}
                    style={[styles.deleteBtn, { marginRight: 8, backgroundColor: colors.surfaceVariant }]}
                >
                    <MessageSquare size={16} color={colors.primary} />
                </Pressable>
            </View>
        </Pressable>
    ), [styles, colors.border, colors.surface, colors.surfaceVariant, colors.primary, colors.textSecondary, handleDeleteDraft]);

    const loadGroups = async () => {
        if (!user) return;
        setLoading(true);

        // Load Rides
        try {
            const { rides: allRides } = await getRideHistory(user.id);
            const activeRides = allRides.filter(r =>
                ['active', 'WAITING', 'IN_PROGRESS'].includes(r.status)
            );
            setGroups(activeRides);

            // Load Server Drafts
            const draftRides = allRides.filter(r => r.status === 'DRAFT');
            setDrafts(draftRides);

        } catch (error) {
            console.error("Failed to load rides:", error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadGroups();
        const unsubscribe = navigation.addListener('focus', loadGroups);
        return unsubscribe;
    }, [user, navigation]);

    async function handleDelete(group: any) {
        if (!user) return;

        const isHost = group.hostId === user.id;
        const title = isHost ? "Delete Group?" : "Leave Group?";
        const message = isHost
            ? "This will end the ride for all participants."
            : "Are you sure you want to leave this group?";

        Alert.alert(title, message, [
            { text: "Cancel", style: "cancel" },
            {
                text: isHost ? "Delete" : "Leave",
                style: "destructive",
                onPress: async () => {
                    try {
                        if (isHost) {
                            await deleteRide(group.id);
                        } else {
                            await leaveRide(group.id, user.id);
                        }
                        setGroups(prev => prev.filter(g => g.id !== group.id));
                    } catch (error) {
                        console.error("Failed to delete/leave group", error);
                        Alert.alert("Error", "Failed to update group status.");
                    }
                }
            }
        ]);
    }

    async function handleDeleteDraft(draftId: string) {
        Alert.alert("Delete Draft?", "This action cannot be undone.", [
            { text: "Cancel", style: "cancel" },
            {
                text: "Delete",
                style: "destructive",
                onPress: async () => {
                    try {
                        await deleteRide(draftId);
                        setDrafts(prev => prev.filter(d => d.id !== draftId));
                    } catch (error) {
                        console.error("Failed to delete draft ride:", error);
                        Alert.alert("Error", "Failed to delete draft.");
                    }
                }
            }
        ]);
    }

    function navigateToScreen(screenName: string, params?: any) {
        const parentNav = navigation.getParent();
        if (parentNav) {
            parentNav.navigate(screenName, params);
        } else {
            navigation.navigate(screenName, params);
        }
    }

    return (
        <View style={styles.container}>
            <LinearGradient
                colors={theme === 'dark'
                    ? [colors.background, '#1A1A1A', '#000']
                    : ['#FFFFFF', '#F0F2F5', '#E1E5EA']}
                style={StyleSheet.absoluteFill}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
            />

            <View style={[styles.content, { paddingTop: insets.top + 20 }]}>
                {/* Header */}
                <View style={styles.header}>
                    <View>
                        <Text style={styles.subtitle}>RIDE TOGETHER</Text>
                        <Text style={styles.title}>Your Groups</Text>
                    </View>
                    <Pressable style={styles.addBtn} onPress={() => navigateToScreen("CreateRide")}>
                        <LinearGradient
                            colors={[colors.primary, '#2563EB']} // Primary to slightly darker blue
                            style={StyleSheet.absoluteFill}
                        />
                        <Plus size={24} color="#FFF" />
                    </Pressable>
                </View>

                {/* Quick Actions */}
                <View style={styles.quickActions}>
                    <Pressable style={styles.actionCard} onPress={() => navigateToScreen("CreateRide")}>
                        <View style={[styles.actionIcon, { backgroundColor: 'rgba(37, 99, 235, 0.1)' }]}>
                            <Plus size={24} color={colors.primary} />
                        </View>
                        <Text style={styles.actionText}>CREATE</Text>
                    </Pressable>

                    <Pressable style={styles.actionCard} onPress={() => navigateToScreen("JoinRide")}>
                        <View style={[styles.actionIcon, { backgroundColor: 'rgba(16, 185, 129, 0.1)' }]}>
                            <UserPlus size={24} color="#10B981" />
                        </View>
                        <Text style={styles.actionText}>JOIN</Text>
                    </Pressable>

                    <Pressable style={styles.actionCard} onPress={() => navigateToScreen("ScanRide")}>
                        <View style={[styles.actionIcon, { backgroundColor: 'rgba(245, 158, 11, 0.1)' }]}>
                            <QrCode size={24} color="#F59E0B" />
                        </View>
                        <Text style={styles.actionText}>SCAN</Text>
                    </Pressable>
                </View>

                <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>ACTIVE RIDES</Text>
                    <View style={styles.badge}>
                        <Text style={styles.badgeText}>{viewMode === 'ACTIVE' ? groups.length : drafts.length}</Text>
                    </View>

                    <View style={{ flex: 1 }} />

                    {/* Toggle */}
                    <View style={styles.toggleContainer}>
                        <Pressable
                            style={[styles.toggleBtn, viewMode === 'ACTIVE' && styles.toggleBtnActive]}
                            onPress={() => setViewMode('ACTIVE')}
                        >
                            <Text style={[styles.toggleText, viewMode === 'ACTIVE' && styles.toggleTextActive]}>ACTIVE</Text>
                        </Pressable>
                        <Pressable
                            style={[styles.toggleBtn, viewMode === 'DRAFTS' && styles.toggleBtnActive]}
                            onPress={() => setViewMode('DRAFTS')}
                        >
                            <Text style={[styles.toggleText, viewMode === 'DRAFTS' && styles.toggleTextActive]}>DRAFTS</Text>
                        </Pressable>
                    </View>
                </View>

                {loading ? (
                    <View style={{ gap: 16 }}>
                        {[1, 2, 3, 4].map(i => (
                            <View key={i} style={[styles.groupCard, { padding: 16, flexDirection: 'row', alignItems: 'center', gap: 16 }]}>
                                <SkeletonLoader width={48} height={48} borderRadius={16} />
                                <View style={{ flex: 1, gap: 8 }}>
                                    <SkeletonLoader width={150} height={20} />
                                    <SkeletonLoader width={80} height={14} />
                                </View>
                                <SkeletonLoader width={60} height={24} borderRadius={12} />
                            </View>
                        ))}
                    </View>
                ) : viewMode === 'ACTIVE' ? (
                    activeRides.length > 0 ? (
                        <FlatList
                            data={activeRides}
                            keyExtractor={activeRideKeyExtractor}
                            renderItem={renderActiveRideItem}
                            showsVerticalScrollIndicator={false}
                            contentContainerStyle={{ paddingBottom: 100, gap: 16 }}
                            initialNumToRender={6}
                            maxToRenderPerBatch={6}
                            windowSize={7}
                            removeClippedSubviews
                        />
                    ) : (
                        <View style={styles.emptyState}>
                            <LinearGradient
                                colors={theme === 'dark' ? ['rgba(37, 99, 235, 0.2)', 'transparent'] : ['rgba(37, 99, 235, 0.1)', 'transparent']}
                                style={styles.emptyCircle}
                            >
                                <Users size={40} color={colors.primary} />
                            </LinearGradient>
                            <Text style={styles.emptyTitle}>No Active Groups</Text>
                            <Text style={styles.emptyText}>Create a new group or join a friend's ride comfortably.</Text>
                            <Pressable style={styles.createBtn} onPress={() => navigateToScreen("CreateRide")}>
                                <LinearGradient
                                    colors={[colors.primary, '#2563EB']}
                                    start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                                    style={StyleSheet.absoluteFill}
                                />
                                <Text style={styles.createBtnText}>START NEW GROUP</Text>
                            </Pressable>
                        </View>
                    )
                ) : (
                    draftRides.length > 0 ? (
                        <FlatList
                            data={draftRides}
                            keyExtractor={draftRideKeyExtractor}
                            renderItem={renderDraftRideItem}
                            showsVerticalScrollIndicator={false}
                            contentContainerStyle={{ paddingBottom: 100, gap: 16 }}
                            refreshControl={<RefreshControl refreshing={loading} onRefresh={loadGroups} />}
                            initialNumToRender={6}
                            maxToRenderPerBatch={6}
                            windowSize={7}
                            removeClippedSubviews
                        />
                    ) : (
                        <View style={styles.emptyState}>
                            <Save size={40} color={colors.textSecondary} style={{ marginBottom: 16 }} />
                            <Text style={styles.emptyTitle}>No Drafts</Text>
                            <Text style={styles.emptyText}>Save incomplete ride setups to resume later.</Text>
                        </View>
                    )
                )}
            </View>
        </View>
    );
}

const createStyles = (colors: any) => StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { flex: 1, paddingHorizontal: 24 },

    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 32 },
    subtitle: { fontSize: 12, fontWeight: '700', color: colors.primary, letterSpacing: 1.5, marginBottom: 4, textTransform: 'uppercase' },
    title: { fontSize: 32, fontWeight: '900', color: colors.text, letterSpacing: -1 },

    addBtn: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', elevation: 8, shadowColor: colors.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 8 },

    quickActions: { flexDirection: 'row', gap: 12, marginBottom: 32 },
    actionCard: {
        flex: 1, height: 110, borderRadius: 24, padding: 12, alignItems: 'center', justifyContent: 'center',
        backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, gap: 12
    },
    actionIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
    actionText: { fontSize: 11, fontWeight: '800', color: colors.text, letterSpacing: 0.5 },

    sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 },
    sectionTitle: { fontSize: 12, fontWeight: '800', color: colors.textSecondary, letterSpacing: 1.5 },
    badge: { backgroundColor: colors.surfaceVariant, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
    badgeText: { fontSize: 12, fontWeight: '700', color: colors.text },

    list: { flex: 1 },
    loadingText: { textAlign: 'center', color: colors.textSecondary, marginTop: 20 },

    groupCard: {
        borderRadius: 24, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)'
    },
    groupContent: { flexDirection: 'row', padding: 16, gap: 16, alignItems: 'center' },
    groupIconContainer: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
    groupInfo: { flex: 1 },
    groupName: { fontSize: 18, fontWeight: '800', color: colors.text, marginBottom: 4 },
    codeContainer: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    codeLabel: { fontSize: 10, fontWeight: '700', color: colors.textSecondary },
    codeValue: { fontSize: 14, fontWeight: '900', color: colors.primary, letterSpacing: 1 },

    statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: 'rgba(16, 185, 129, 0.1)', flexDirection: 'row', alignItems: 'center', gap: 6 },
    statusDot: { width: 6, height: 6, borderRadius: 3 },
    statusText: { fontSize: 10, fontWeight: '800', color: '#10B981' },

    cardFooter: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.border
    },
    ridersInfo: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    ridersText: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
    deleteBtn: { padding: 6 },

    emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 100, paddingTop: 40 },
    emptyCircle: { width: 100, height: 100, borderRadius: 50, alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
    emptyTitle: { fontSize: 20, fontWeight: '800', color: colors.text, marginBottom: 8 },
    emptyText: { textAlign: 'center', color: colors.textSecondary, width: '70%', marginBottom: 32, lineHeight: 20 },
    createBtn: { width: '80%', height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', elevation: 4 },
    createBtnText: { color: '#FFF', fontSize: 14, fontWeight: '900', letterSpacing: 1 },

    toggleContainer: { flexDirection: 'row', backgroundColor: colors.surfaceVariant, borderRadius: 12, padding: 4 },
    toggleBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
    toggleBtnActive: { backgroundColor: colors.background, elevation: 2 },
    toggleText: { fontSize: 10, fontWeight: '700', color: colors.textSecondary },
    toggleTextActive: { color: colors.text }
});
