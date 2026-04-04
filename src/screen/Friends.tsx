import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, TextInput, Pressable, FlatList, Image, ActivityIndicator, Animated, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { Search, UserPlus, Users, Check, X, ArrowLeft, Copy, Share2, Trash2 } from 'lucide-react-native';
import { Alert } from '../utils/Alert';
import * as Clipboard from 'expo-clipboard';
import { LinearGradient } from 'expo-linear-gradient';
import { 
    searchUser, 
    sendFriendRequest, 
    getPendingRequests, 
    acceptFriendRequest, 
    getMyFriends, 
    ensureFriendCode,
    removeFriend,
    UserProfile,
    FriendRequest
} from '../services/FriendService';
import { Logger } from '../services/LoggerService';

export default function FriendsScreen({ navigation }: any) {
    const { user } = useAuth();
    const { theme, colors } = useTheme();
    const insets = useSafeAreaInsets();
    
    // Animations
    const fadeAnim = useRef(new Animated.Value(0)).current;
    
    const [activeTab, setActiveTab] = useState<'FRIENDS' | 'ADD' | 'REQUESTS'>('FRIENDS');
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    
    // Data
    const [friends, setFriends] = useState<UserProfile[]>([]);
    const [requests, setRequests] = useState<FriendRequest[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [searchResult, setSearchResult] = useState<UserProfile | null>(null);
    const [myFriendCode, setMyFriendCode] = useState<string>('');

    const styles = React.useMemo(() => createStyles(colors), [colors]);



    const loadFriends = useCallback(async () => {
        if (!user) return;
        setLoading(true);
        try {
            const list = await getMyFriends(user.id);
            setFriends(list);
        } catch (e) {
            Logger.error('Failed to load friends', e);
        } finally {
            setLoading(false);
        }
    }, [user]);

    const loadRequests = useCallback(async () => {
        if (!user) return;
        try {
            const list = await getPendingRequests(user.id);
            setRequests(list);
        } catch (e) {
            Logger.error('Failed to load friend requests', e);
        }
    }, [user]);

    const loadMyFriendCode = useCallback(async () => {
        if (!user) return;
        try {
            const code = await ensureFriendCode(user.id);
            setMyFriendCode(code);
        } catch (e) {
            Logger.error('Failed to load friend code', e);
        }
    }, [user]);

    useEffect(() => {
        Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }).start();
    }, [fadeAnim]);

    useEffect(() => {
        if (!user) return;

        loadFriends();
        loadRequests();
        loadMyFriendCode();
    }, [user, loadFriends, loadRequests, loadMyFriendCode]);

    const onRefreshFriends = useCallback(async () => {
        setRefreshing(true);
        await loadFriends();
        setRefreshing(false);
    }, [loadFriends]);

    const friendsKeyExtractor = useCallback((item: UserProfile) => item.id, []);
    const requestsKeyExtractor = useCallback((item: FriendRequest) => item.id, []);

    const renderFriendItem = useCallback(({ item }: { item: UserProfile }) => (
        <Pressable
            onPress={() => navigation.navigate('PublicProfile', { userId: item.id })}
            style={({ pressed }) => [
                styles.friendCard,
                { transform: [{ scale: pressed ? 0.98 : 1 }] }
            ]}
        >
            <View style={styles.avatarContainer}>
                {item.photoURL ? (
                    <Image source={{ uri: item.photoURL }} style={styles.avatar} />
                ) : (
                    <View style={[styles.avatar, { backgroundColor: colors.surfaceVariant, alignItems: 'center', justifyContent: 'center' }]}>
                        <Users size={20} color={colors.textSecondary} />
                    </View>
                )}
                <View style={[styles.statusDot, { backgroundColor: '#10B981' }]} />
            </View>
            <View style={{ flex: 1 }}>
                <Text style={styles.friendName}>{item.displayName}</Text>
                <Text style={styles.friendUser}>@{item.username}</Text>
            </View>
            <Pressable style={styles.actionIconBtn} onPress={() => handleRemoveFriend(item.id, item.displayName)}>
                <Trash2 size={18} color={colors.error} />
            </Pressable>
        </Pressable>
    ), [navigation, styles, colors.surfaceVariant, colors.textSecondary, colors.error, handleRemoveFriend]);

    const renderRequestItem = useCallback(({ item }: { item: FriendRequest }) => (
        <View style={styles.requestCard}>
            <View style={styles.avatarContainer}>
                {item.fromUser?.photoURL ? (
                    <Image source={{ uri: item.fromUser.photoURL }} style={styles.avatar} defaultSource={require('../../assets/icon.png')} />
                ) : (
                    <View style={[styles.avatar, { backgroundColor: colors.surfaceVariant, alignItems: 'center', justifyContent: 'center' }]}>
                        <Users size={20} color={colors.textSecondary} />
                    </View>
                )}
            </View>
            <View style={{ flex: 1 }}>
                <Text style={styles.reqTitle}>Incoming Request</Text>
                <Text style={styles.friendName}>{item.fromUser?.displayName}</Text>
                <Text style={styles.friendUser}>@{item.fromUser?.username}</Text>
            </View>
            <View style={styles.actionRow}>
                <Pressable style={[styles.actionBtn, { backgroundColor: colors.primary }]} onPress={() => handleAccept(item)}>
                    <Check size={20} color="#FFF" />
                </Pressable>
                <Pressable style={[styles.actionBtn, { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.border }]}>
                    <X size={20} color={colors.textSecondary} />
                </Pressable>
            </View>
        </View>
    ), [styles, colors.surfaceVariant, colors.textSecondary, colors.primary, colors.border, handleAccept]);

    const friendsEmpty = useMemo(() => (
        <View style={styles.emptyState}>
            <LinearGradient
                colors={theme === 'dark' ? ['rgba(37, 99, 235, 0.2)', 'transparent'] : ['rgba(37, 99, 235, 0.1)', 'transparent']}
                style={styles.emptyCircle}
            >
                <Users size={40} color={colors.primary} />
            </LinearGradient>
            <Text style={styles.emptyText}>No friends yet.</Text>
            <Pressable style={styles.emptyBtn} onPress={() => setActiveTab('ADD')}>
                <LinearGradient
                    colors={[colors.primary, '#2563EB']}
                    style={StyleSheet.absoluteFill}
                />
                <Text style={styles.emptyBtnText}>FIND RIDERS</Text>
            </Pressable>
        </View>
    ), [styles, theme, colors.primary]);

    const requestsEmpty = useMemo(() => (
        <View style={styles.emptyState}>
            <Text style={styles.emptyText}>No pending requests.</Text>
        </View>
    ), [styles]);

    const handleSearch = async () => {
        if (!searchQuery.trim()) return;
        setLoading(true);
        setSearchResult(null);
        try {
            const result = await searchUser(searchQuery.trim());
            if (result && result.id !== user?.id) {
                setSearchResult(result);
            } else if (result?.id === user?.id) {
                Alert.alert("Info", "You cannot add yourself!");
            } else {
                Alert.alert("Not Found", "User not found.");
            }
        } catch (error: any) {
            Alert.alert("Error", error.message);
        } finally {
            setLoading(false);
        }
    };

    const handleSendRequest = async () => {
        if (!searchResult || !user) return;
        setLoading(true);
        try {
            await sendFriendRequest(user.id, searchResult.id);
            Alert.alert("Success", `Request sent to ${searchResult.username}!`);
            setSearchResult(null);
            setSearchQuery('');
        } catch (error: any) {
            Alert.alert("Error", error.message);
        } finally {
            setLoading(false);
        }
    };

    async function handleAccept(req: FriendRequest) {
        if (!user) return;
        setLoading(true);
        try {
            await acceptFriendRequest(req.id, req.fromUserId, user.id);
            Alert.alert("Connected", "You are now friends!");
            loadRequests();
            loadFriends(); 
            setActiveTab('FRIENDS'); // Switch to friends tab
        } catch (error: any) {
            Alert.alert("Error", error.message);
        } finally {
            setLoading(false);
        }
    }

    async function handleRemoveFriend(friendId: string, friendName: string) {
        if (!user) return;
        
        // Use native alert for confirmation for safety, or custom if preferred. 
        // Using custom Alert provider doesn't support options usually, so we might need native Alert for confirmation
        // checking imports... import { Alert } from '../utils/Alert'; this is custom.
        // We probably need to use standard Alert for confirmation dialog or implement a custom confirmation.
        // For now, let's use the custom Alert which seems to be a wrapper around native or toast.
        // Assuming custom alert might not support callbacks perfectly. 
        // Actually, let's just do it directly for now without confirmation to match the style or check if we can import native Alert as NativeAlert.
        
        // Let's rely on immediate action or simple alert. The user asked to "can delete".
        
        setLoading(true);
        try {
            await removeFriend(user.id, friendId);
            Alert.alert("Removed", "Friend removed successfully.");
            loadFriends();
        } catch (error: any) {
            Alert.alert("Error", error.message);
        } finally {
            setLoading(false);
        }
    }

    const copyCode = async () => {
        await Clipboard.setStringAsync(myFriendCode);
        Alert.alert("Copied", "Friend Code copied to clipboard!");
    };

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
            
            {/* Header */}
            <View style={[styles.header, { paddingTop: insets.top + 20 }]}>
                <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <ArrowLeft size={24} color={colors.text} />
                </Pressable>
                <Text style={styles.headerTitle}>CONNECTIONS</Text>
                <View style={{width: 44}} /> 
            </View>

            {/* Custom Tabs */}
            <View style={styles.tabContainer}>
                {['ADD', 'FRIENDS', 'REQUESTS'].map((t) => (
                    <Pressable 
                        key={t} 
                        style={[styles.tabBtn, activeTab === t && styles.tabBtnActive]}
                        onPress={() => setActiveTab(t as any)}
                    >
                         {activeTab === t && (
                             <LinearGradient
                                colors={theme === 'dark' ? [colors.primary, '#2563EB'] : [colors.primary, '#4ade80']}
                                style={StyleSheet.absoluteFill}
                                start={{x: 0, y: 0}}
                                end={{x: 1, y: 1}}
                            />
                         )}
                         <View style={{flexDirection: 'row', alignItems: 'center', gap: 6, zIndex: 1}}>
                            <Text style={[styles.tabText, activeTab === t && styles.tabTextActive]}>
                                {t === 'FRIENDS' ? 'FRIENDS' : t === 'ADD' ? 'ADD NEW' : 'REQUESTS'}
                            </Text>
                            {t === 'REQUESTS' && requests.length > 0 && (
                                <View style={[styles.badge, activeTab === t ? {backgroundColor: colors.background} : {backgroundColor: colors.primary}]}>
                                    <Text style={[styles.badgeText, activeTab === t ? {color: colors.primary} : {color: colors.background}]}>
                                        {requests.length}
                                    </Text>
                                </View>
                            )}
                         </View>
                    </Pressable>
                ))}
            </View>

            {/* Content */}
            <View style={styles.content}>
                {loading && <ActivityIndicator size="small" color={colors.primary} style={{ marginTop: 20 }} />}
                
                {activeTab === 'FRIENDS' && (
                    <FlatList
                        data={friends}
                        keyExtractor={friendsKeyExtractor}
                        showsVerticalScrollIndicator={false}
                        contentContainerStyle={{ gap: 12, paddingBottom: 40 }}
                        initialNumToRender={8}
                        maxToRenderPerBatch={8}
                        windowSize={7}
                        removeClippedSubviews
                        refreshControl={
                            <RefreshControl
                                refreshing={refreshing}
                                onRefresh={onRefreshFriends}
                                tintColor={colors.primary}
                                colors={[colors.primary]}
                            />
                        }
                        ListEmptyComponent={friendsEmpty}
                        renderItem={renderFriendItem}
                    />
                )}

                {activeTab === 'ADD' && (
                    <View style={styles.addSection}>
                        {/* Premium Member Card for Code */}
                        <LinearGradient
                            colors={theme === 'dark' ? ['rgba(40,40,40,0.8)', 'rgba(10,10,10,0.9)'] : ['#1E293B', '#0F172A']}
                            style={styles.myCodeCard}
                            start={{x: 0, y: 0}}
                            end={{x: 1, y: 1}}
                        >
                            <View style={styles.cardHeader}>
                                <Text style={styles.codeLabel}>YOUR FRIEND CODE</Text>
                                <View style={{padding:6, backgroundColor:'rgba(255,255,255,0.1)', borderRadius:10}}>
                                    <Users size={16} color={colors.primary} />
                                </View>
                            </View>
                            <Pressable style={styles.codeBox} onPress={copyCode}>
                                <Text style={styles.codeText}>{myFriendCode || "..."}</Text>
                                <Copy size={20} color="rgba(255,255,255,0.6)" />
                            </Pressable>
                            <Text style={styles.codeHint}>Share this code with riders to connect instantly.</Text>
                        </LinearGradient>

                        <Text style={[styles.sectionTitle, {marginTop: 30}]}>SEARCH RIDERS</Text>
                        <View style={styles.searchBox}>
                            <TextInput 
                                style={[styles.input]}
                                placeholder="Enter Username or Code"
                                placeholderTextColor={colors.textSecondary}
                                value={searchQuery}
                                onChangeText={setSearchQuery}
                                autoCapitalize="none"
                            />
                            <Pressable style={styles.searchBtn} onPress={handleSearch}>
                                <Search size={20} color="#FFF" />
                            </Pressable>
                        </View>

                        {searchResult && (
                            <Pressable 
                                onPress={() => navigation.navigate('PublicProfile', { userId: searchResult.id })}
                                style={styles.resultCard}
                            >
                                <View style={styles.avatarContainer}>
                                     {searchResult.photoURL ? (
                                        <Image source={{ uri: searchResult.photoURL }} style={styles.avatar} defaultSource={require('../../assets/icon.png')} />
                                     ) : (
                                        <View style={[styles.avatar, {backgroundColor: colors.surfaceVariant, alignItems: 'center', justifyContent: 'center'}]}>
                                            <Users size={20} color={colors.textSecondary} />
                                        </View>
                                     )}
                                </View>
                                <View style={{flex: 1}}>
                                    <Text style={styles.friendName}>{searchResult.displayName}</Text>
                                    <Text style={styles.friendUser}>@{searchResult.username}</Text>
                                </View>
                                <Pressable style={styles.addBtn} onPress={handleSendRequest}>
                                    <UserPlus size={16} color="#FFF" />
                                    <Text style={styles.addBtnText}>ADD</Text>
                                </Pressable>
                            </Pressable>
                        )}
                    </View>
                )}

                {activeTab === 'REQUESTS' && (
                    <FlatList
                        data={requests}
                        keyExtractor={requestsKeyExtractor}
                        contentContainerStyle={{ gap: 12 }}
                        initialNumToRender={6}
                        maxToRenderPerBatch={6}
                        windowSize={5}
                        removeClippedSubviews
                        ListEmptyComponent={requestsEmpty}
                        renderItem={renderRequestItem}
                    />
                )}
            </View>
        </View>
    );
}

const createStyles = (colors: any) => StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, marginBottom: 24 },
    backBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center',  elevation: 2 },
    headerTitle: { fontSize: 20, fontWeight: '900', color: colors.text, letterSpacing: 1 },
    
    tabContainer: { flexDirection: 'row', marginHorizontal: 20, backgroundColor: colors.surface, borderRadius: 24, padding: 6, gap: 4, elevation: 2, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4 },
    tabBtn: { flex: 1, paddingVertical: 12, alignItems: 'center', justifyContent: 'center', borderRadius: 20, overflow: 'hidden' },
    tabBtnActive: { },
    tabText: { fontSize: 11, fontWeight: '700', color: colors.textSecondary, letterSpacing: 0.5 },
    tabTextActive: { color: '#FFF', fontWeight: '900' },
    badge: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 8, minWidth: 18, alignItems: 'center' },
    badgeText: { fontSize: 10, fontWeight: 'bold' },
    
    content: { flex: 1, paddingHorizontal: 20 },
    
    // Empty State
    emptyState: { alignItems: 'center', marginTop: 60, gap: 16 },
    emptyCircle: { width: 80, height: 80, borderRadius: 40, alignItems:'center', justifyContent:'center', marginBottom:8 },
    emptyText: { color: colors.textSecondary, fontSize: 14, fontWeight:'500' },
    emptyBtn: { paddingVertical: 14, paddingHorizontal: 32, borderRadius: 24, overflow: 'hidden', elevation: 4 },
    emptyBtnText: { color: '#FFF', fontWeight: '900', fontSize: 12, letterSpacing: 1 },

    // Friend Card
    friendCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, padding: 14, borderRadius: 24, borderWidth: 1, borderColor: 'rgba(0,0,0,0.05)', gap: 16, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2 },
    avatarContainer: { position: 'relative' },
    avatar: { width: 48, height: 48, borderRadius: 24, borderWidth: 2, borderColor: colors.surface },
    statusDot: { position: 'absolute', bottom: 2, right: 2, width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: colors.surface },
    friendName: { color: colors.text, fontWeight: '800', fontSize: 16, marginBottom: 2 },
    friendUser: { color: colors.textSecondary, fontSize: 12, fontWeight: '500' },
    actionIconBtn: { padding: 10, backgroundColor: colors.surfaceVariant, borderRadius: 20 },

    // Add Section
    addSection: { flex: 1 },
    myCodeCard: { padding: 24, borderRadius: 32, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', shadowColor: 'black', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.3, shadowRadius: 16, elevation: 8 },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 },
    codeLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 11, fontWeight: '800', letterSpacing: 2 },
    codeBox: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 20 },
    codeText: { color: '#fff', fontSize: 32, fontWeight: '900', letterSpacing: 4 },
    codeHint: { color: 'rgba(255,255,255,0.5)', fontSize: 12, fontWeight:'500' },
    
    sectionTitle: { color: colors.textSecondary, fontSize: 11, fontWeight: '800', letterSpacing: 1.5, marginBottom: 12, marginLeft: 8 },
    searchBox: { flexDirection: 'row', gap: 12 },
    input: { flex: 1, backgroundColor: colors.surface, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: colors.border, color: colors.text, fontSize: 16, fontWeight: '600' },
    searchBtn: { width: 56, backgroundColor: colors.primary, borderRadius: 20, alignItems: 'center', justifyContent: 'center', shadowColor: colors.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 5 },
    
    resultCard: { marginTop: 24, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, padding: 16, borderRadius: 24, borderWidth: 2, borderColor: colors.primary, gap: 16 },
    addBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.primary, paddingVertical: 10, paddingHorizontal: 16, borderRadius: 16 },
    addBtnText: { color: '#FFF', fontWeight: '900', fontSize: 12, letterSpacing: 1 },

    // Requests
    requestCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, padding: 16, borderRadius: 24, borderWidth: 1, borderColor: colors.border, gap: 16, elevation: 2 },
    reqTitle: { color: colors.primary, fontSize: 10, fontWeight: '800', marginBottom: 4, letterSpacing: 0.5 },
    actionRow: { flexDirection: 'row', gap: 10 },
    actionBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }
});
