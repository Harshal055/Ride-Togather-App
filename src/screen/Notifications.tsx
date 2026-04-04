import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable, RefreshControl, Image, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { db } from '../firebase/firebaseConfig';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { ArrowLeft, Bell, Check, X, User } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { FriendRequest, getPendingRequests, acceptFriendRequest, rejectFriendRequest } from '../services/FriendService';
import { Alert } from '../utils/Alert';
import { useNotifications } from '../context/NotificationContext';

type AppNotificationItem = {
    id: string;
    title?: string;
    body?: string;
    type?: 'info' | 'warning' | 'promo';
    priority?: 'high' | 'normal';
    targetType?: 'all' | 'user' | 'drivers' | 'riders';
    targetUserId?: string | null;
    createdAt?: { seconds?: number };
    readBy?: Record<string, string>;
};

export default function Notifications({ navigation }: any) {
    const insets = useSafeAreaInsets();
    const { colors, theme } = useTheme();
    const { user } = useAuth();
    const { markNotificationsRead, markNotificationRead } = useNotifications();
    const [requests, setRequests] = useState<FriendRequest[]>([]);
    const [systemNotifications, setSystemNotifications] = useState<AppNotificationItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const styles = React.useMemo(() => createStyles(colors), [colors]);

    const loadData = async () => {
        if (!user) return;
        setLoading(true);
        try {
            // 1. Load Friend Requests
            const pending = await getPendingRequests(user.id);
            setRequests(pending);

            // 2. Listener for System Notifications (Real-time)
             // We'll set up the listener in useEffect, but for pull-to-refresh we might want to just re-check or let the listener handle it.
             // For simplicity, we just rely on the listener below for system notifs, and this function for friend requests.
        } catch (error) {
            console.error("Failed to load notifications", error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => {
        loadData();
        markNotificationsRead();
    }, [user]);

    // Separate useEffect for System Notifications Real-time Listener
    useEffect(() => {
        if (!user) return;

        // Query for notifications targeting 'all' OR this specific user
        // complex queries with OR are hard in Firestore without multiple queries, 
        // so we'll fetch 'all' and 'user' separately or use client-side filtering if volume is low.
        // Better approach: separate listeners or one listener for each.
        
        // Listener 1: Broadcasts
        const qBroadcast = db.collection('notifications')
            .where('targetType', '==', 'all')
            .orderBy('createdAt', 'desc')
            .limit(20);

        const unsubscribeBroadcast = qBroadcast.onSnapshot(snapshot => {
             const broadcasts = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
             setSystemNotifications(prev => {
                 // Improve: merge with existing user-specific ones if we had them
                 // For now, let's just show broadcasts + user specific ones
                 const userNotifs = prev.filter(n => n.targetType === 'user');
                 return [...broadcasts, ...userNotifs].sort((a: any, b: any) => b.createdAt?.seconds - a.createdAt?.seconds);
             });
        });

        // Listener 2: User Specific
        const qUser = db.collection('notifications')
            .where('targetType', '==', 'user')
            .where('targetUserId', '==', user.id)
            .orderBy('createdAt', 'desc')
            .limit(20);

        const unsubscribeUser = qUser.onSnapshot(snapshot => {
            const userSpecific = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            setSystemNotifications(prev => {
                 const broadcasts = prev.filter(n => n.targetType === 'all');
                 // De-duplicate in case of overlap (unlikely with this logic but good practice)
                 const combined = [...broadcasts, ...userSpecific];
                 // Remove duplicates by ID
                 const unique = Array.from(new Map(combined.map(item => [item.id, item])).values());
                 return unique.sort((a: any, b: any) => b.createdAt?.seconds - a.createdAt?.seconds);
            });
        });

        return () => {
            unsubscribeBroadcast();
            unsubscribeUser();
        };
    }, [user]);


    const handleAccept = async (request: FriendRequest) => {
        try {
            await acceptFriendRequest(request.id, request.fromUserId, user!.id);
            Alert.alert("Success", `You are now friends with ${request.fromUser?.displayName}`);
            loadData();
        } catch (error) {
            Alert.alert("Error", "Failed to accept request");
        }
    };

    const handleReject = async (requestId: string) => {
        try {
            await rejectFriendRequest(requestId);
            loadData();
        } catch (error) {
            Alert.alert("Error", "Failed to reject request");
        }
    };

    const renderFriendRequest = ({ item }: { item: FriendRequest }) => (
        <View style={styles.card}>
            <View style={styles.cardContent}>
                <View style={styles.avatarContainer}>
                    {item.fromUser?.photoURL ? (
                        <Image source={{ uri: item.fromUser.photoURL }} style={styles.avatar} />
                    ) : (
                        <User size={24} color={colors.textSecondary} />
                    )}
                </View>
                <View style={{ flex: 1 }}>
                    <Text style={styles.title}>Friend Request</Text>
                    <Text style={styles.message}>
                        <Text style={styles.highlight}>{item.fromUser?.displayName}</Text> wants to be your friend.
                    </Text>
                    <Text style={styles.time}>{new Date(item.createdAt?.seconds * 1000).toLocaleDateString()}</Text>
                </View>
            </View>
            <View style={styles.actions}>
                <Pressable style={[styles.btn, styles.rejectBtn]} onPress={() => handleReject(item.id)}>
                    <X size={20} color={colors.text} />
                    <Text style={[styles.btnText, { color: colors.text }]}>Decline</Text>
                </Pressable>
                <Pressable style={[styles.btn, styles.acceptBtn]} onPress={() => handleAccept(item)}>
                    <Check size={20} color="#FFF" />
                    <Text style={[styles.btnText, { color: '#FFF' }]}>Accept</Text>
                </Pressable>
            </View>
        </View>
    );

    const renderSystemNotification = ({ item }: { item: AppNotificationItem }) => {
        const isRead = Boolean(item.readBy?.[user?.id || '']);

        return (
         <Pressable
            onPress={() => markNotificationRead(item.id)}
            style={[
                styles.card,
                {
                    borderColor: item.type === 'warning' ? '#F59E0B' : 'rgba(255,255,255,0.05)',
                    opacity: isRead ? 0.78 : 1,
                },
            ]}
         >
            <View style={styles.cardContent}>
                <View style={[styles.avatarContainer, { backgroundColor: item.type === 'warning' ? '#F59E0B20' : colors.primary + '20' }]}>
                    <Bell size={24} color={item.type === 'warning' ? '#F59E0B' : colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                    <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                         <Text style={[styles.title, { color: item.type === 'warning' ? '#F59E0B' : colors.primary }]}>
                            {item.title}
                        </Text>
                        <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
                            {!isRead && <View style={{width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary}} />}
                            {item.priority === 'high' && <View style={{backgroundColor: '#EF4444', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4}}><Text style={{color: '#FFF', fontSize: 8, fontWeight: '900'}}>URGENT</Text></View>}
                        </View>
                    </View>
                   
                    <Text style={styles.message}>
                        {item.body}
                    </Text>
                    <Text style={styles.time}>
                        {item.createdAt?.seconds ? new Date(item.createdAt.seconds * 1000).toLocaleDateString() + ' ' + new Date(item.createdAt.seconds * 1000).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : 'Just now'}
                    </Text>
                </View>
            </View>
        </Pressable>
        );
    };

    return (
        <View style={styles.container}>
            <LinearGradient
                colors={theme === 'dark' ? [colors.surface, colors.background] : [colors.surfaceVariant, colors.background]}
                style={StyleSheet.absoluteFill}
            />
            
            <View style={[styles.header, { paddingTop: insets.top + 20 }]}>
                <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <ArrowLeft size={24} color={colors.text} />
                </Pressable>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Bell size={24} color={colors.primary} />
                    <Text style={styles.headerTitle}>NOTIFICATIONS</Text>
                </View>
                <View style={{ width: 40 }} /> 
            </View>

            <ScrollView 
                contentContainerStyle={styles.list}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadData(); }} tintColor={colors.primary} />}
            >
                {/* System Notifications Section */}
                {systemNotifications.length > 0 && (
                    <View style={{marginBottom: 24}}>
                        <Text style={styles.sectionHeader}>ANNOUNCEMENTS</Text>
                        <View style={{gap: 16}}>
                            {systemNotifications.map(item => (
                                <View key={item.id}>{renderSystemNotification({item})}</View>
                            ))}
                        </View>
                    </View>
                )}

                {/* Friend Requests Section */}
                {requests.length > 0 && (
                     <View style={{marginBottom: 24}}>
                        <Text style={styles.sectionHeader}>FRIEND REQUESTS</Text>
                        <View style={{gap: 16}}>
                            {requests.map(item => (
                                <View key={item.id}>{renderFriendRequest({item})}</View>
                            ))}
                        </View>
                    </View>
                )}

                {/* Empty State */}
                {!loading && requests.length === 0 && systemNotifications.length === 0 && (
                    <View style={styles.empty}>
                        <Bell size={48} color={colors.surfaceVariant} />
                        <Text style={styles.emptyText}>No new notifications</Text>
                    </View>
                )}
            </ScrollView>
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
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingBottom: 20,
    },
    backBtn: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerTitle: {
        fontSize: 20,
        fontWeight: '900',
        color: colors.text,
        letterSpacing: 1,
    },
    list: {
        padding: 20,
        gap: 16,
    },
    card: {
        backgroundColor: colors.surface,
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.05)',
    },
    cardContent: {
        flexDirection: 'row',
        gap: 12,
        marginBottom: 16,
    },
    avatarContainer: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: colors.surfaceVariant,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
    },
    avatar: {
        width: '100%',
        height: '100%',
    },
    title: {
        color: colors.primary,
        fontSize: 12,
        fontWeight: '700',
        marginBottom: 4,
        textTransform: 'uppercase',
    },
    message: {
        color: colors.textSecondary,
        fontSize: 14,
        lineHeight: 20,
    },
    highlight: {
        color: colors.text,
        fontWeight: '700',
    },
    time: {
        color: colors.textSecondary,
        fontSize: 10,
        marginTop: 4,
        opacity: 0.6,
    },
    actions: {
        flexDirection: 'row',
        gap: 12,
    },
    btn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 10,
        borderRadius: 12,
        gap: 8,
    },
    acceptBtn: {
        backgroundColor: colors.primary,
    },
    rejectBtn: {
        backgroundColor: colors.surfaceVariant,
        borderWidth: 1,
        borderColor: colors.border || 'rgba(255,255,255,0.1)',
    },
    btnText: {
        fontSize: 14,
        fontWeight: '700',
    },
    empty: {
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 100,
        gap: 16,
    },
    emptyText: {
        color: colors.textSecondary,
        fontSize: 16,
    },
    sectionHeader: {
        fontSize: 14,
        fontWeight: '800',
        color: colors.textSecondary,
        marginBottom: 12,
        letterSpacing: 1,
        textTransform: 'uppercase',
    },
});
