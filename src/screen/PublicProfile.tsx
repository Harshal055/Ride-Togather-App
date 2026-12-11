import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Image, ScrollView, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { ArrowLeft, User, Bike, MapPin, Grid, Shield, UserPlus } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { db } from '../firebase/firebaseConfig';
import { useAuth } from '../context/AuthContext';
import { Alert } from '../utils/Alert';
import { 
    sendFriendRequest, 
    acceptFriendRequest, 
    rejectFriendRequest, 
    removeFriend 
} from '../services/FriendService';

type RootStackParamList = {
  PublicProfile: { userId: string };
  // ... other screens
};

// Using 'any' for navigation and route to avoid strict type incompatibility with Stack.Screen
export default function PublicProfile({ navigation, route }: any) {
  const { userId } = route.params;
  const insets = useSafeAreaInsets();
  const { theme, colors } = useTheme();
  const { user } = useAuth();
  
  const [userProfile, setUserProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [friendStatus, setFriendStatus] = useState<'self' | 'friends' | 'request_sent' | 'request_received' | 'none' | 'loading'>('loading');
  const [incomingRequestId, setIncomingRequestId] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  
  const styles = React.useMemo(() => createStyles(colors), [colors]);

  // Mock Trip Images for UI Demo
  const tripImages = [
    'https://images.unsplash.com/photo-1558981403-c5f9899a28bc?q=80&w=400&auto=format&fit=crop', // Bike on road
    'https://images.unsplash.com/photo-1568772585407-9361f9bf3a87?q=80&w=400&auto=format&fit=crop', // Rider
    'https://images.unsplash.com/photo-1622185135505-2d795003994a?q=80&w=400&auto=format&fit=crop', // Group ride
    'https://images.unsplash.com/photo-1609630875171-b1321377ee65?q=80&w=400&auto=format&fit=crop'  // Scenic view
  ];

  const fetchUserAndFriendship = async () => {
    try {
      // Fetch user profile
      const userDoc = await db.collection('users').doc(userId).get();
      if (userDoc.exists) {
        setUserProfile(userDoc.data());
      }
      
      // Fetch friendship status
      if (!user || user.id === userId) {
        setFriendStatus('self');
        return;
      }
      
      const currentUserDoc = await db.collection('users').doc(user.id).get();
      const friendsList = currentUserDoc.data()?.friends || [];
      if (friendsList.includes(userId)) {
        setFriendStatus('friends');
        return;
      }
      
      const outgoingQuery = await db.collection('friend_requests')
        .where('fromUserId', '==', user.id)
        .where('toUserId', '==', userId)
        .where('status', '==', 'pending')
        .limit(1)
        .get();
        
      if (!outgoingQuery.empty) {
        setFriendStatus('request_sent');
        return;
      }
      
      const incomingQuery = await db.collection('friend_requests')
        .where('fromUserId', '==', userId)
        .where('toUserId', '==', user.id)
        .where('status', '==', 'pending')
        .limit(1)
        .get();
        
      if (!incomingQuery.empty) {
        setIncomingRequestId(incomingQuery.docs[0].id);
        setFriendStatus('request_received');
        return;
      }
      
      setFriendStatus('none');
    } catch (error) {
      console.error("Error fetching profile details:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUserAndFriendship();
  }, [userId, user?.id]);

  const handleSendRequest = async () => {
    if (!user || actionLoading) return;
    setActionLoading(true);
    try {
      await sendFriendRequest(user.id, userId);
      Alert.success("Sent", "Friend request sent!");
      setFriendStatus('request_sent');
    } catch (e: any) {
      Alert.error("Error", e.message || "Failed to send request.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleAcceptRequest = async () => {
    if (!user || !incomingRequestId || actionLoading) return;
    setActionLoading(true);
    try {
      await acceptFriendRequest(incomingRequestId, userId, user.id);
      Alert.success("Connected", "You are now friends!");
      setFriendStatus('friends');
    } catch (e: any) {
      Alert.error("Error", e.message || "Failed to accept request.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectRequest = async () => {
    if (!incomingRequestId || actionLoading) return;
    setActionLoading(true);
    try {
      await rejectFriendRequest(incomingRequestId);
      Alert.success("Ignored", "Friend request ignored.");
      setFriendStatus('none');
      setIncomingRequestId(null);
    } catch (e: any) {
      Alert.error("Error", e.message || "Failed to ignore request.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleRemoveFriend = async () => {
    if (!user || actionLoading) return;
    
    Alert.alert(
      "Remove Friend",
      `Are you sure you want to remove ${userProfile?.fullName || 'this rider'} from your friends list?`,
      [
        { text: "Cancel", style: "cancel" },
        { 
          text: "Remove", 
          style: "destructive",
          onPress: async () => {
            setActionLoading(true);
            try {
              await removeFriend(user.id, userId);
              Alert.success("Removed", "Friend removed successfully.");
              setFriendStatus('none');
            } catch (e: any) {
              Alert.error("Error", e.message || "Failed to remove friend.");
            } finally {
              setActionLoading(false);
            }
          }
        }
      ]
    );
  };

  if (loading) {
     return (
        <View style={[styles.container, { justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background }]}>
            <ActivityIndicator size="large" color={colors.primary} />
        </View>
     );
  }

  if (!userProfile) {
      return (
        <View style={[styles.container, { justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background }]}>
             <Text style={{color: colors.textSecondary}}>User not found</Text>
             <Pressable onPress={() => navigation.goBack()} style={{marginTop: 20}}>
                 <Text style={{color: colors.primary}}>Go Back</Text>
             </Pressable>
        </View>
      );
  }

  return (
    <View style={styles.container}>
         <LinearGradient
            colors={theme === 'dark' 
                ? [colors.surface, colors.background] 
                : [colors.surfaceVariant, colors.background]}
            style={StyleSheet.absoluteFill}
        />

        {/* Header */}
        <View style={[styles.header, { paddingTop: insets.top + 20 }]}>
            <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
                <ArrowLeft size={24} color={colors.text} />
            </Pressable>
            <Text style={styles.headerTitle}>RIDER PROFILE</Text>
            <View style={{width: 40}} /> 
        </View>

        <ScrollView contentContainerStyle={{paddingBottom: 100}} showsVerticalScrollIndicator={false}>
            {/* Profile Info */}
            <View style={styles.profileHeader}>
                <View style={styles.avatarContainer}>
                     {userProfile.photoURL ? (
                        <Image source={{ uri: userProfile.photoURL }} style={styles.avatar} />
                    ) : (
                        <View style={styles.placeholderAvatar}>
                            <User size={40} color={colors.textSecondary} />
                        </View>
                    )}
                </View>
                <Text style={styles.nameText}>{userProfile.fullName || "Rider"}</Text>
                
                {/* Friend Code Badge */}
                <LinearGradient
                    colors={[colors.primary, '#AACC00']}
                    start={{x:0, y:0}} end={{x:1, y:1}}
                    style={styles.codeBadge}
                >
                    <Text style={styles.codeText}>@{userProfile.username || "rider"}</Text>
                </LinearGradient>

                {/* Connection Status Buttons */}
                {friendStatus === 'self' && (
                    <View style={styles.selfBadge}>
                        <Text style={styles.selfBadgeText}>This is You</Text>
                    </View>
                )}

                {friendStatus === 'none' && (
                    <Pressable 
                        style={({ pressed }) => [styles.connectBtn, pressed && styles.btnPressed]}
                        onPress={handleSendRequest}
                        disabled={actionLoading}
                    >
                        {actionLoading ? <ActivityIndicator size="small" color="#000" /> : (
                            <>
                                <UserPlus size={16} color="#000" style={{ marginRight: 6 }} />
                                <Text style={styles.connectBtnText}>Add Friend</Text>
                            </>
                        )}
                    </Pressable>
                )}

                {friendStatus === 'request_sent' && (
                    <View style={styles.pendingBadge}>
                        <Text style={styles.pendingBadgeText}>Request Pending</Text>
                    </View>
                )}

                {friendStatus === 'request_received' && (
                    <View style={styles.actionButtonRow}>
                        <Pressable 
                            style={({ pressed }) => [styles.acceptBtn, pressed && styles.btnPressed]}
                            onPress={handleAcceptRequest}
                            disabled={actionLoading}
                        >
                            {actionLoading ? <ActivityIndicator size="small" color="#000" /> : (
                                <Text style={styles.acceptBtnText}>Accept</Text>
                            )}
                        </Pressable>
                        <Pressable 
                            style={({ pressed }) => [styles.rejectBtn, pressed && styles.btnPressed]}
                            onPress={handleRejectRequest}
                            disabled={actionLoading}
                        >
                            <Text style={styles.rejectBtnText}>Ignore</Text>
                        </Pressable>
                    </View>
                )}

                {friendStatus === 'friends' && (
                    <Pressable 
                        style={({ pressed }) => [styles.removeFriendBtn, pressed && styles.btnPressed]}
                        onPress={handleRemoveFriend}
                        disabled={actionLoading}
                    >
                        {actionLoading ? <ActivityIndicator size="small" color="#EF4444" /> : (
                            <Text style={styles.removeFriendBtnText}>Unfriend</Text>
                        )}
                    </Pressable>
                )}
            </View>

            <View style={styles.sectionContainer}>
                {/* Bike Details Card */}
                <View style={styles.glassCard}>
                    <View style={styles.cardTitleRow}>
                        <Bike size={18} color={colors.primary} />
                        <Text style={styles.cardTitle}>MACHINE</Text>
                    </View>
                    <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>MODEL</Text>
                        <Text style={styles.detailValue}>{userProfile.bikeDetails?.model || "Not specified"}</Text>
                    </View>
                     <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>PLATE</Text>
                        <Text style={styles.detailValue}>
                            {friendStatus === 'friends' || friendStatus === 'self' 
                                ? (userProfile.bikeDetails?.plate || "Not specified") 
                                : "Hidden (Friends Only)"}
                        </Text>
                    </View>
                </View>

                {/* Emergency Contact Card (Friends Only) */}
                {(friendStatus === 'friends' || friendStatus === 'self') && userProfile.emergencyContact?.name ? (
                    <View style={[styles.glassCard, { borderColor: 'rgba(239, 68, 68, 0.25)', backgroundColor: 'rgba(239, 68, 68, 0.03)' }]}>
                        <View style={styles.cardTitleRow}>
                            <Shield size={18} color="#EF4444" />
                            <Text style={[styles.cardTitle, { color: '#EF4444' }]}>EMERGENCY CONTACT</Text>
                        </View>
                        <View style={styles.detailRow}>
                            <Text style={styles.detailLabel}>CONTACT PERSON</Text>
                            <Text style={styles.detailValue}>{userProfile.emergencyContact.name}</Text>
                        </View>
                        <View style={styles.detailRow}>
                            <Text style={styles.detailLabel}>PHONE NUMBER</Text>
                            <Text style={styles.detailValue}>{userProfile.emergencyContact.phone}</Text>
                        </View>
                    </View>
                ) : null}

                 {/* Stats / Trips */}
                 <View style={styles.glassCard}>
                    <View style={styles.cardTitleRow}>
                         <Grid size={18} color={colors.primary} />
                         <Text style={styles.cardTitle}>RIDE STATS</Text>
                    </View>
                     <View style={styles.statsRow}>
                        <View style={styles.statItem}>
                            <Text style={styles.statValue}>{userProfile.stats?.totalRides || 0}</Text>
                            <Text style={styles.statLabel}>RIDES</Text>
                        </View>
                         <View style={styles.statDivider} />
                        <View style={styles.statItem}>
                            <Text style={styles.statValue}>{Math.round(userProfile.stats?.totalDistance || 0)}</Text>
                            <Text style={styles.statLabel}>KM</Text>
                        </View>
                         <View style={styles.statDivider} />
                          <View style={styles.statItem}>
                            <Text style={styles.statValue}>{Math.round(userProfile.stats?.topSpeed || 0)}</Text>
                            <Text style={styles.statLabel}>MAX KM/H</Text>
                        </View>
                     </View>
                 </View>

                {/* Trip Images */}
                <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>RECENT TRIPS</Text>
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.photosScroll}>
                    {tripImages.map((img, index) => (
                        <Image 
                            key={index} 
                            source={{ uri: img }} 
                            style={styles.tripImage} 
                        />
                    ))}
                </ScrollView>

            </View>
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
        paddingHorizontal: 24,
        marginBottom: 20,
    },
    backBtn: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1, 
        borderColor: colors.border
    },
    headerTitle: {
        fontSize: 16,
        fontWeight: '900',
        color: colors.text,
        letterSpacing: 1,
    },
    profileHeader: {
        alignItems: 'center',
        marginBottom: 32,
        paddingTop: 10
    },
    avatarContainer: {
        marginBottom: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.3,
        shadowRadius: 10,
        elevation: 10
    },
    avatar: {
        width: 120,
        height: 120,
        borderRadius: 60,
        borderWidth: 3,
        borderColor: colors.primary
    },
    placeholderAvatar: {
        width: 120,
        height: 120,
        borderRadius: 60,
        backgroundColor: colors.surfaceVariant,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 3,
        borderColor: colors.primary
    },
    nameText: {
        fontSize: 26,
        fontWeight: '900',
        color: colors.text,
        marginBottom: 12,
    },
    codeBadge: {
        paddingHorizontal: 16,
        paddingVertical: 6,
        borderRadius: 20,
    },
    codeText: {
        color: colors.background,
        fontWeight: '800',
        fontSize: 14,
        letterSpacing: 0.5
    },
    selfBadge: {
        backgroundColor: 'rgba(255,255,255,0.08)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.15)',
        paddingVertical: 8,
        paddingHorizontal: 16,
        borderRadius: 16,
        marginTop: 15,
    },
    selfBadgeText: {
        color: colors.textSecondary,
        fontWeight: '700',
        fontSize: 13,
    },
    connectBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.primary,
        paddingVertical: 10,
        paddingHorizontal: 20,
        borderRadius: 20,
        marginTop: 15,
        elevation: 2,
    },
    connectBtnText: {
        color: '#000',
        fontWeight: '900',
        fontSize: 14,
    },
    pendingBadge: {
        backgroundColor: 'rgba(251, 191, 36, 0.12)',
        borderWidth: 1,
        borderColor: 'rgba(251, 191, 36, 0.25)',
        paddingVertical: 10,
        paddingHorizontal: 20,
        borderRadius: 20,
        marginTop: 15,
    },
    pendingBadgeText: {
        color: '#F59E0B',
        fontWeight: '700',
        fontSize: 14,
    },
    actionButtonRow: {
        flexDirection: 'row',
        gap: 12,
        marginTop: 15,
    },
    acceptBtn: {
        backgroundColor: colors.primary,
        paddingVertical: 10,
        paddingHorizontal: 20,
        borderRadius: 20,
        justifyContent: 'center',
        alignItems: 'center',
        elevation: 2,
    },
    acceptBtnText: {
        color: '#000',
        fontWeight: '900',
        fontSize: 14,
    },
    rejectBtn: {
        borderWidth: 1,
        borderColor: colors.border,
        paddingVertical: 10,
        paddingHorizontal: 20,
        borderRadius: 20,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(255,255,255,0.03)',
    },
    rejectBtnText: {
        color: colors.textSecondary,
        fontWeight: '700',
        fontSize: 14,
    },
    removeFriendBtn: {
        borderWidth: 1,
        borderColor: 'rgba(239, 68, 68, 0.35)',
        backgroundColor: 'rgba(239, 68, 68, 0.05)',
        paddingVertical: 10,
        paddingHorizontal: 20,
        borderRadius: 20,
        marginTop: 15,
        justifyContent: 'center',
        alignItems: 'center',
    },
    removeFriendBtnText: {
        color: '#F87171',
        fontWeight: '800',
        fontSize: 14,
    },
    btnPressed: {
        transform: [{ scale: 0.98 }],
        opacity: 0.9,
    },
    sectionContainer: {
        paddingHorizontal: 24,
        gap: 20
    },
    glassCard: {
        backgroundColor: colors.surface,
        borderRadius: 20,
        padding: 20,
        borderWidth: 1,
        borderColor: colors.border,
        gap: 16
    },
    cardTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 4
    },
    cardTitle: {
        color: colors.text,
        fontSize: 12,
        fontWeight: '800',
        letterSpacing: 1.5
    },
    detailRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        paddingBottom: 8
    },
    detailLabel: {
        color: colors.textSecondary,
        fontSize: 12,
        fontWeight: '700'
    },
    detailValue: {
        color: colors.text,
        fontSize: 14,
        fontWeight: '600'
    },
    statsRow: {
        flexDirection: 'row',
        justifyContent: 'space-around',
        alignItems: 'center'
    },
    statItem: {
        alignItems: 'center',
    },
    statValue: {
        color: colors.primary,
        fontSize: 20,
        fontWeight: '900'
    },
    statLabel: {
        color: colors.textSecondary,
        fontSize: 10,
        fontWeight: '700',
        marginTop: 4
    },
    statDivider: {
        width: 1,
        height: 30,
        backgroundColor: colors.border
    },
    sectionHeader: {
        marginTop: 10,
        marginBottom: 5
    },
    sectionTitle: {
        color: colors.text,
        fontSize: 14,
        fontWeight: '800',
        letterSpacing: 1
    },
    photosScroll: {
        marginHorizontal: -24,
        paddingHorizontal: 24,
    },
    tripImage: {
        width: 140,
        height: 140,
        borderRadius: 16,
        marginRight: 12,
        backgroundColor: colors.surfaceVariant
    }
});

