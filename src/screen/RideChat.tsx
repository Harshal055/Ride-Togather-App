import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, TextInput, Pressable, FlatList, KeyboardAvoidingView, Platform, Image, LayoutAnimation, UIManager, Animated, Linking } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Send, ArrowLeft, User, MoreVertical, MapPin, ChevronDown, X } from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { db } from '../firebase/firebaseConfig';
import firebase from '../firebase/firebaseConfig';
import { LinearGradient } from 'expo-linear-gradient';
import * as Location from 'expo-location';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

if (Platform.OS === 'android') {
    if (UIManager.setLayoutAnimationEnabledExperimental) {
        UIManager.setLayoutAnimationEnabledExperimental(true);
    }
}

type Props = {
    navigation: NativeStackNavigationProp<any>;
    route: any;
};

type Message = {
    id: string;
    senderId: string;
    senderName: string;
    senderPhoto?: string;
    text: string;
    timestamp: any;
    type: 'text' | 'alert' | 'location';
    status?: 'sent' | 'delivered' | 'read';
    location?: { latitude: number; longitude: number };
    replyTo?: { id: string; senderName: string; text: string };
};

export default function RideChat({ navigation, route }: Props) {
    const insets = useSafeAreaInsets();
    const { user } = useAuth();
    const { theme, colors } = useTheme();
    const { rideCode, rideId } = route.params || {}; 
    const [messages, setMessages] = useState<Message[]>([]);
    const [inputText, setInputText] = useState("");
    const [typingUsersWithTime, setTypingUsersWithTime] = useState<{userId: string, userName: string, timestamp: number}[]>([]);
    const typingUsers = useMemo(() => {
        return [...new Set(typingUsersWithTime.map(t => t.userName))];
    }, [typingUsersWithTime]);
    const [replyingTo, setReplyingTo] = useState<Message | null>(null);
    const [showScrollBtn, setShowScrollBtn] = useState(false);
    const [unreadCount, setUnreadCount] = useState(0);
    const flatListRef = useRef<FlatList>(null);
    const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    const isAtBottomRef = useRef(true);
    const styles = React.useMemo(() => createStyles(colors, theme), [colors, theme]);
    
    // Header Data
    const [rideName, setRideName] = useState("Group Chat");
    const [participantCount, setParticipantCount] = useState(0);
    const [participants, setParticipants] = useState<any[]>([]);

    const messagesLengthRef = useRef(0);

    useEffect(() => {
        messagesLengthRef.current = messages.length;
    }, [messages]);

    // Active client-side pruning of typing status every 1 second
    useEffect(() => {
        const interval = setInterval(() => {
            const now = Date.now();
            setTypingUsersWithTime(prev => {
                const filtered = prev.filter(t => (now - t.timestamp) < 5000);
                if (filtered.length !== prev.length) {
                    return filtered;
                }
                return prev;
            });
        }, 1000);
        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        if (!rideId) return;

        // Fetch Ride Details for Header
        const loadRideDetails = async () => {
            try {
                const doc = await db.collection('rides').doc(rideId).get();
                if (doc.exists) {
                    const data = doc.data();
                    setRideName(data?.name || "Group Chat");
                    setParticipants(data?.participants || []);
                    setParticipantCount(data?.participants?.length || 0);
                }
            } catch (e) {
                console.log("Error fetching ride details", e);
            }
        };
        loadRideDetails();

        // Listen to messages
        const unsubscribe = db.collection('rides').doc(rideId).collection('messages')
            .orderBy('timestamp', 'asc')
            .onSnapshot((snapshot) => {
                const newMessages = snapshot.docs.map(doc => ({
                    id: doc.id,
                    ...doc.data()
                })) as Message[];

                const hadMore = newMessages.length > messagesLengthRef.current;
                const addedCount = newMessages.length - messagesLengthRef.current;
                setMessages(newMessages);
                if (isAtBottomRef.current) {
                    setTimeout(() => flatListRef.current?.scrollToEnd({ animated: false }), 50);
                } else if (hadMore) {
                    setUnreadCount(prev => prev + addedCount);
                }
            });

        // Listen for typing status
        const typingUnsubscribe = db.collection('rides').doc(rideId).collection('typing')
            .where('isTyping', '==', true)
            .onSnapshot(snapshot => {
                const now = Date.now();
                const typers = snapshot.docs
                    .map(doc => {
                        const data = doc.data();
                        const ts = data.timestamp?.toMillis ? data.timestamp.toMillis() : (data.timestamp ? new Date(data.timestamp).getTime() : now);
                        return {
                            userId: data.userId,
                            userName: data.userName,
                            timestamp: ts
                        };
                    })
                    .filter(data => data.userId !== user?.id && (now - data.timestamp) < 5000);
                setTypingUsersWithTime(typers);
            });

        return () => {
            unsubscribe();
            typingUnsubscribe();
        };
    }, [rideId]);

    const handleTyping = (text: string) => {
        setInputText(text);
        
        if (!user || !rideId) return;

        if (!typingTimeoutRef.current) {
             db.collection('rides').doc(rideId).collection('typing').doc(user.id).set({
                userId: user.id,
                userName: user.displayName || user.username || "Someone",
                isTyping: true,
                timestamp: firebase.firestore.FieldValue.serverTimestamp()
            });
        }
        
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
        
        typingTimeoutRef.current = setTimeout(() => {
             db.collection('rides').doc(rideId).collection('typing').doc(user.id).update({
                isTyping: false
            });
            typingTimeoutRef.current = null;
        }, 3000);
    };

    const handleSend = async () => {
        if (!inputText.trim() || !user || !rideId) return;

        const textToSend = inputText.trim();
        const replyData = replyingTo ? { id: replyingTo.id, senderName: replyingTo.senderName, text: replyingTo.text.substring(0, 100) } : undefined;
        setInputText("");
        setReplyingTo(null);

        const tempId = Math.random().toString(36).substring(7);
        const optimisticMsg: Message = {
            id: tempId,
            senderId: user.id,
            senderName: user.displayName || user.username || "Rider",
            senderPhoto: user.photoURL,
            text: textToSend,
            timestamp: { toDate: () => new Date() },
            type: 'text',
            status: 'sent',
            replyTo: replyData,
        };

        setMessages(prev => [...prev, optimisticMsg]);
        setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 50);

        try {
            await db.collection('rides').doc(rideId).collection('messages').add({
                ...optimisticMsg,
                timestamp: firebase.firestore.FieldValue.serverTimestamp()
            });
            if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
            db.collection('rides').doc(rideId).collection('typing').doc(user.id).update({ isTyping: false });
        } catch (error) {
            console.error("Error sending message:", error);
            setMessages(prev => prev.filter(m => m.id !== tempId));
        }
    };

    const handleShareLocation = async () => {
        if (!user || !rideId) return;
        try {
            const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
            const tempId = Math.random().toString(36).substring(7);
            const locMsg: Message = {
                id: tempId,
                senderId: user.id,
                senderName: user.displayName || user.username || "Rider",
                senderPhoto: user.photoURL,
                text: '📍 Shared location',
                timestamp: { toDate: () => new Date() },
                type: 'location',
                status: 'sent',
                location: { latitude: loc.coords.latitude, longitude: loc.coords.longitude },
            };
            setMessages(prev => [...prev, locMsg]);
            setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 50);
            await db.collection('rides').doc(rideId).collection('messages').add({
                ...locMsg,
                timestamp: firebase.firestore.FieldValue.serverTimestamp()
            });
        } catch (e) {
            console.warn('Location share failed:', e);
        }
    };

    const handleScroll = useCallback((event: any) => {
        const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
        const distanceFromBottom = contentSize.height - layoutMeasurement.height - contentOffset.y;
        const atBottom = distanceFromBottom < 80;
        isAtBottomRef.current = atBottom;
        setShowScrollBtn(!atBottom);
        if (atBottom) setUnreadCount(0);
    }, []);

    const renderItem = useCallback(({ item, index }: { item: Message, index: number }) => {
        const isMe = item.senderId === user?.id;
        const prevMsg = messages[index - 1];
        const isFirstInSequence = !prevMsg || prevMsg.senderId !== item.senderId;
        
        return (
            <MessageItem 
                item={item} 
                prevItem={prevMsg}
                isMe={isMe} 
                isFirst={isFirstInSequence}
                styles={styles} 
                colors={colors}
                theme={theme}
                onReply={() => setReplyingTo(item)}
                onLocationTap={item.location ? () => {
                    const url = Platform.select({
                        ios: `maps:0,0?q=${item.location!.latitude},${item.location!.longitude}`,
                        android: `geo:0,0?q=${item.location!.latitude},${item.location!.longitude}`
                    });
                    if (url) Linking.openURL(url);
                } : undefined}
            />
        );
    }, [user?.id, messages, styles, colors, theme]);

    if (!rideId && !rideCode) {
        return (
            <View style={[styles.container, {paddingTop: insets.top + 20, justifyContent: 'center', alignItems: 'center'}]}>
                <Text style={{color: colors.text, fontSize: 18}}>No Active Ride Chat</Text>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            {/* Header - WhatsApp Style */}
            <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
                <View style={styles.headerContent}>
                     <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
                         <ArrowLeft size={24} color={colors.text} />
                         <View style={styles.headerAvatarContainer}>
                             <User size={20} color={colors.textSecondary} />
                         </View>
                     </Pressable>
                     
                     <View style={styles.headerInfo}>
                        <Text style={styles.headerTitle} numberOfLines={1}>{rideName}</Text>
                        <Text style={styles.headerSubtitle} numberOfLines={1}>
                            {typingUsers.length > 0 
                                ? `${typingUsers.join(', ')} typing...`
                                : participants.map(p => p.displayName || 'User').join(', ')
                            }
                        </Text>
                     </View>

                     <Pressable style={styles.headerMenuBtn}>
                         <MoreVertical size={20} color={colors.textSecondary} />
                     </Pressable>
                </View>
            </View>

            {/* Background Pattern Placeholder - Solid for now */}
            <View style={styles.chatBackground} />

            <KeyboardAvoidingView 
                style={{ flex: 1 }}
                behavior="padding" 
                keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 80}
            >
                <FlatList
                    ref={flatListRef}
                    data={messages}
                    renderItem={renderItem}
                    keyExtractor={item => item.id}
                    contentContainerStyle={messages.length === 0 ? styles.emptyListContent : styles.listContent}
                    showsVerticalScrollIndicator={false}
                    initialNumToRender={20}
                    maxToRenderPerBatch={20}
                    windowSize={21}
                    removeClippedSubviews={Platform.OS === 'android'}
                    onScroll={handleScroll}
                    scrollEventThrottle={100}
                    ListEmptyComponent={
                        <View style={styles.emptyState}>
                            <Text style={styles.emptyEmoji}>🏍️</Text>
                            <Text style={styles.emptyTitle}>Start the conversation!</Text>
                            <Text style={styles.emptySubtitle}>Send a message to your ride group</Text>
                        </View>
                    }
                />

                {/* Scroll-to-bottom FAB */}
                {showScrollBtn && (
                    <Pressable
                        style={styles.scrollDownBtn}
                        onPress={() => {
                            flatListRef.current?.scrollToEnd({ animated: true });
                            setShowScrollBtn(false);
                            setUnreadCount(0);
                        }}
                    >
                        <ChevronDown size={20} color={colors.primary} />
                        {unreadCount > 0 && (
                            <View style={styles.unreadBadge}>
                                <Text style={styles.unreadBadgeText}>{unreadCount}</Text>
                            </View>
                        )}
                    </Pressable>
                )}

                {/* Typing Indicator */}
                {typingUsers.length > 0 && (
                    <View style={styles.typingBar}>
                        <View style={styles.typingDots}>
                            <TypingDots colors={colors} />
                        </View>
                        <Text style={styles.typingText}>
                            {typingUsers.join(', ')} typing
                        </Text>
                    </View>
                )}

                {/* Quick Reply Chips */}
                {messages.length > 0 && !inputText.trim() && !replyingTo && (
                    <View style={styles.quickReplies}>
                        {["I'm here", 'Wait for me', 'Go ahead', 'Need fuel'].map((text) => (
                            <Pressable
                                key={text}
                                style={styles.quickChip}
                                onPress={() => {
                                    const tempId = Math.random().toString(36).substring(7);
                                    const msg: Message = {
                                        id: tempId,
                                        senderId: user?.id || '',
                                        senderName: user?.displayName || user?.username || 'Rider',
                                        senderPhoto: user?.photoURL,
                                        text,
                                        timestamp: { toDate: () => new Date() },
                                        type: 'text',
                                        status: 'sent'
                                    };
                                    setMessages(prev => [...prev, msg]);
                                    flatListRef.current?.scrollToEnd({ animated: true });
                                    if (rideId) {
                                        db.collection('rides').doc(rideId).collection('messages').add({
                                            ...msg,
                                            timestamp: firebase.firestore.FieldValue.serverTimestamp()
                                        }).catch(console.error);
                                    }
                                }}
                            >
                                <Text style={styles.quickChipText}>{text}</Text>
                            </Pressable>
                        ))}
                    </View>
                )}

                {/* Reply Bar */}
                {replyingTo && (
                    <View style={styles.replyBar}>
                        <View style={styles.replyBarContent}>
                            <View style={styles.replyBarAccent} />
                            <View style={{ flex: 1 }}>
                                <Text style={styles.replyBarName}>{replyingTo.senderName}</Text>
                                <Text style={styles.replyBarText} numberOfLines={1}>{replyingTo.text}</Text>
                            </View>
                        </View>
                        <Pressable onPress={() => setReplyingTo(null)} style={styles.replyBarClose}>
                            <X size={18} color={colors.textSecondary} />
                        </Pressable>
                    </View>
                )}

                <View style={[styles.inputWrapper, { paddingBottom: Math.max(insets.bottom, 10) }]}>
                    <Pressable style={styles.locationBtn} onPress={handleShareLocation}>
                        <MapPin size={20} color={colors.primary} />
                    </Pressable>
                    <View style={styles.inputContainer}>
                        <TextInput
                            style={styles.input}
                            placeholder="Message"
                            placeholderTextColor={colors.textSecondary}
                            value={inputText}
                            onChangeText={handleTyping}
                            onSubmitEditing={handleSend}
                            returnKeyType="send"
                            multiline
                        />
                    </View>
                    <Pressable 
                        style={[styles.sendBtn, !inputText.trim() && { opacity: 0.8, backgroundColor: colors.surfaceVariant }]} 
                        onPress={handleSend}
                        disabled={!inputText.trim()}
                    >
                        {inputText.trim() ? (
                            <Send size={20} color={'#000'} style={{marginLeft: 2}} /> 
                        ) : (
                             <Send size={20} color={colors.textSecondary} /> 
                        )}
                    </Pressable>
                </View>
            </KeyboardAvoidingView>
        </View>
    );
}

// Helpers
const isSameDay = (d1: Date, d2: Date) => {
    return d1.getFullYear() === d2.getFullYear() &&
           d1.getMonth() === d2.getMonth() &&
           d1.getDate() === d2.getDate();
};

const formatDate = (date: Date) => {
    const today = new Date();
    if (isSameDay(date, today)) return "Today";
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    if (isSameDay(date, yesterday)) return "Yesterday";
    return date.toLocaleDateString();
};

const MessageItem = React.memo(({ item, prevItem, isMe, isFirst, styles, colors, theme, onReply, onLocationTap }: any) => {
    const date = item.timestamp?.toDate?.() ? new Date(item.timestamp.toDate()) : new Date();
    const prevDate = prevItem?.timestamp?.toDate?.() ? new Date(prevItem.timestamp.toDate()) : null;
    const showDateSeparator = !prevDate || !isSameDay(date, prevDate);

    const bubbleStyle = isMe ? {
        borderTopRightRadius: isFirst ? 0 : 16,
        borderBottomRightRadius: 16,
        borderTopLeftRadius: 16,
        borderBottomLeftRadius: 16,
        marginTop: 2
    } : {
        borderTopLeftRadius: isFirst ? 0 : 16,
        borderBottomLeftRadius: 16,
        borderTopRightRadius: 16,
        borderBottomRightRadius: 16,
        marginTop: 2
    };

    return (
        <View>
            {showDateSeparator && (
                <View style={styles.dateSeparator}>
                    <Text style={styles.dateText}>{formatDate(date)}</Text>
                </View>
            )}
            
            <Pressable 
                style={[styles.msgRow, isMe ? styles.msgRowMe : styles.msgRowOther]}
                onLongPress={onReply}
                delayLongPress={300}
            >
                <View style={[styles.msgBubble, isMe ? styles.bubbleMe : styles.bubbleOther, bubbleStyle]}>
                    {!isMe && isFirst && <Text style={styles.senderName}>{item.senderName}</Text>}
                    
                    {/* Reply Quote */}
                    {item.replyTo && (
                        <View style={styles.replyQuote}>
                            <View style={styles.replyQuoteAccent} />
                            <View style={{ flex: 1 }}>
                                <Text style={styles.replyQuoteName}>{item.replyTo.senderName}</Text>
                                <Text style={styles.replyQuoteText} numberOfLines={1}>{item.replyTo.text}</Text>
                            </View>
                        </View>
                    )}

                    {/* Location Bubble */}
                    {item.type === 'location' && item.location ? (
                        <Pressable onPress={onLocationTap} style={styles.locationBubble}>
                            <View style={styles.locationRow}>
                                <View style={styles.locationIcon}>
                                    <MapPin size={18} color={colors.primary} />
                                </View>
                                <Text style={[styles.locationTitle, isMe ? styles.textMe : styles.textOther]}>Shared Location</Text>
                            </View>
                            <Text style={styles.locationSubtext}>Tap to open in Maps →</Text>
                        </Pressable>
                    ) : (
                        <View style={styles.textContainer}>
                            <Text style={[styles.msgText, isMe ? styles.textMe : styles.textOther]}>
                                {item.text}
                                <Text style={{ color: 'transparent', fontSize: 10 }}>           </Text>
                            </Text>
                        </View>
                    )}

                    <View style={styles.metaContainer}>
                         <Text style={[styles.time, isMe ? styles.timeMe : styles.timeOther]}>
                            {date.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                        </Text>
                    </View>
                </View>
            </Pressable>
        </View>
    );
});

// Typing dots animation component
const TypingDots = ({ colors }: { colors: any }) => {
    const dot1 = useRef(new Animated.Value(0)).current;
    const dot2 = useRef(new Animated.Value(0)).current;
    const dot3 = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        const animate = (dot: Animated.Value, delay: number) => {
            return Animated.loop(
                Animated.sequence([
                    Animated.delay(delay),
                    Animated.timing(dot, { toValue: 1, duration: 300, useNativeDriver: true }),
                    Animated.timing(dot, { toValue: 0, duration: 300, useNativeDriver: true }),
                ])
            );
        };
        const a1 = animate(dot1, 0);
        const a2 = animate(dot2, 150);
        const a3 = animate(dot3, 300);
        a1.start(); a2.start(); a3.start();
        return () => { a1.stop(); a2.stop(); a3.stop(); };
    }, []);

    const dotStyle = (anim: Animated.Value) => ({
        width: 6, height: 6, borderRadius: 3,
        backgroundColor: colors.primary,
        marginHorizontal: 2,
        opacity: anim.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }),
        transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) }]
    });

    return (
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Animated.View style={dotStyle(dot1)} />
            <Animated.View style={dotStyle(dot2)} />
            <Animated.View style={dotStyle(dot3)} />
        </View>
    );
};

const createStyles = (colors: any, theme: string) => StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background }, 
    
    header: { 
        backgroundColor: colors.surface, 
        paddingBottom: 12,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        zIndex: 10
    },
    headerContent: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10
    },
    backBtn: { 
        flexDirection: 'row',
        alignItems: 'center',
        marginRight: 10,
        borderRadius: 20
    },
    headerAvatarContainer: {
        width: 38, height: 38,
        borderRadius: 19,
        backgroundColor: colors.primary + '20',
        alignItems: 'center', justifyContent: 'center',
        marginLeft: 4,
        borderWidth: 1.5,
        borderColor: colors.primary
    },
    headerInfo: { flex: 1, justifyContent: 'center' },
    headerTitle: { fontSize: 17, fontWeight: '800', color: colors.text, letterSpacing: 0.3 },
    headerSubtitle: { fontSize: 12, color: colors.primary, fontWeight: '500', marginTop: 1 },
    headerMenuBtn: { padding: 8, borderRadius: 20 },

    chatBackground: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: colors.background,
        zIndex: -1
    },

    listContent: { paddingHorizontal: 16, paddingVertical: 16, paddingBottom: 20 },
    
    dateSeparator: { alignItems: 'center', marginVertical: 16 },
    dateText: {
        color: colors.textSecondary,
        fontSize: 11,
        fontWeight: '700',
        backgroundColor: colors.surface,
        paddingHorizontal: 14,
        paddingVertical: 6,
        borderRadius: 12,
        overflow: 'hidden',
        textAlign: 'center',
        letterSpacing: 0.5,
        borderWidth: 1,
        borderColor: colors.border
    },

    msgRow: { flexDirection: 'row', marginBottom: 2, maxWidth: '85%' },
    msgRowMe: { alignSelf: 'flex-end', justifyContent: 'flex-end' },
    msgRowOther: { alignSelf: 'flex-start', justifyContent: 'flex-start' },
    
    msgBubble: { 
        paddingHorizontal: 12, 
        paddingVertical: 8, 
        borderRadius: 16, 
        minWidth: 80,
        borderWidth: 1,
    },
    bubbleMe: { 
        backgroundColor: colors.primary + '18',
        borderColor: colors.primary + '40',
    },
    bubbleOther: { 
        backgroundColor: colors.surface,
        borderColor: colors.border,
    },
    
    senderName: { color: colors.primary, fontSize: 12, fontWeight: '800', marginBottom: 3, letterSpacing: 0.3 },
    
    textContainer: { flexDirection: 'row', flexWrap: 'wrap' },
    msgText: { fontSize: 15, lineHeight: 21 },
    textMe: { color: colors.text },
    textOther: { color: colors.text },
    
    metaContainer: {
        position: 'absolute',
        bottom: 4,
        right: 8,
        flexDirection: 'row',
        alignItems: 'center'
    },
    time: { fontSize: 10, fontWeight: '500' },
    timeMe: { color: colors.textSecondary },
    timeOther: { color: colors.textSecondary },
    
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        paddingHorizontal: 10,
        paddingTop: 8,
        backgroundColor: colors.surface,
        borderTopWidth: 1,
        borderTopColor: colors.border,
    },
    inputContainer: {
        flex: 1,
        backgroundColor: colors.surfaceVariant,
        borderRadius: 24,
        marginRight: 8,
        paddingHorizontal: 16,
        paddingVertical: 8,
        minHeight: 45,
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: colors.border,
    },
    input: {
        fontSize: 15,
        color: colors.text,
        maxHeight: 120,
        paddingTop: 0, 
        paddingBottom: 0,
        fontWeight: '500',
    },
    sendBtn: {
        width: 45, height: 45,
        borderRadius: 22.5,
        backgroundColor: colors.primary,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: colors.primary, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.4, shadowRadius: 6, elevation: 4
    },
    quickReplies: {
        flexDirection: 'row', flexWrap: 'wrap', gap: 8,
        paddingHorizontal: 12, paddingVertical: 10,
        backgroundColor: colors.surface,
        borderTopWidth: 1,
        borderTopColor: colors.border,
    },
    quickChip: {
        backgroundColor: colors.primary + '15',
        borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8,
        borderWidth: 1, borderColor: colors.primary + '40',
    },
    quickChipText: {
        color: colors.primary,
        fontSize: 13, fontWeight: '700'
    },

    // Empty state
    emptyListContent: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 40 },
    emptyState: { alignItems: 'center', justifyContent: 'center' },
    emptyEmoji: { fontSize: 48, marginBottom: 12 },
    emptyTitle: { fontSize: 18, fontWeight: '800', color: colors.text, letterSpacing: 0.3 },
    emptySubtitle: { fontSize: 14, color: colors.textSecondary, marginTop: 4 },

    // Scroll-to-bottom FAB
    scrollDownBtn: {
        position: 'absolute', right: 16, bottom: 10,
        width: 40, height: 40, borderRadius: 20,
        backgroundColor: colors.surface,
        alignItems: 'center', justifyContent: 'center',
        borderWidth: 1, borderColor: colors.border,
        shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.2, shadowRadius: 4, elevation: 4,
        zIndex: 10,
    },
    unreadBadge: {
        position: 'absolute', top: -6, right: -4,
        backgroundColor: colors.primary,
        borderRadius: 10, minWidth: 18, height: 18,
        alignItems: 'center', justifyContent: 'center',
        paddingHorizontal: 4,
    },
    unreadBadgeText: { fontSize: 10, fontWeight: '800', color: '#000' },

    // Typing indicator
    typingBar: {
        flexDirection: 'row', alignItems: 'center',
        paddingHorizontal: 16, paddingVertical: 6,
        backgroundColor: colors.surface,
        borderTopWidth: 1, borderTopColor: colors.border,
    },
    typingDots: { marginRight: 8 },
    typingText: { fontSize: 12, color: colors.textSecondary, fontWeight: '500', fontStyle: 'italic' },

    // Reply bar (above input)
    replyBar: {
        flexDirection: 'row', alignItems: 'center',
        paddingHorizontal: 12, paddingVertical: 8,
        backgroundColor: colors.surface,
        borderTopWidth: 1, borderTopColor: colors.border,
    },
    replyBarContent: { flex: 1, flexDirection: 'row', alignItems: 'center' },
    replyBarAccent: { width: 3, height: '100%', backgroundColor: colors.primary, borderRadius: 2, marginRight: 10 },
    replyBarName: { fontSize: 12, fontWeight: '800', color: colors.primary },
    replyBarText: { fontSize: 13, color: colors.textSecondary, marginTop: 1 },
    replyBarClose: { padding: 6, marginLeft: 8 },

    // Reply quote (inside message bubble)
    replyQuote: {
        flexDirection: 'row', alignItems: 'center',
        backgroundColor: colors.background + '80',
        borderRadius: 8, padding: 6, marginBottom: 4,
    },
    replyQuoteAccent: { width: 3, height: '100%', backgroundColor: colors.primary, borderRadius: 2, marginRight: 8 },
    replyQuoteName: { fontSize: 11, fontWeight: '800', color: colors.primary },
    replyQuoteText: { fontSize: 12, color: colors.textSecondary },

    // Location bubble
    locationBubble: {
        paddingVertical: 4,
        minWidth: 180,
    },
    locationRow: {
        flexDirection: 'row', alignItems: 'center',
        marginBottom: 2,
    },
    locationIcon: {
        width: 28, height: 28, borderRadius: 14,
        backgroundColor: colors.primary + '20',
        alignItems: 'center', justifyContent: 'center',
        marginRight: 8,
    },
    locationSubtext: { fontSize: 11, color: colors.primary, fontWeight: '600', marginTop: 2, letterSpacing: 0 },
    locationTitle: { fontSize: 14, fontWeight: '700', letterSpacing: 0 },

    // Location button
    locationBtn: {
        width: 40, height: 40, borderRadius: 20,
        backgroundColor: colors.primary + '15',
        alignItems: 'center', justifyContent: 'center',
        marginRight: 6,
        borderWidth: 1, borderColor: colors.primary + '30',
    },
});
