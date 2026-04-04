import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Modal, Pressable, ScrollView, Image, Animated } from 'react-native';
import { X, Crown, Battery, Zap, Users as UsersIcon } from 'lucide-react-native';
import { formatDistance, sortRidersByDistance, findLeader } from '../utils/geoUtils';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { db } from '../firebase/firebaseConfig';
import { doc, getDoc } from 'firebase/firestore';

interface Rider {
  userId: string;
  displayName: string;
  photoURL?: string;
  latitude: number;
  longitude: number;
  speed: number;
  batteryLevel?: number;
  heading: number;
  top3Streak?: number;
}

interface MemberDrawerProps {
  visible: boolean;
  onClose: () => void;
  riders: Rider[];
  participants?: any[]; // Full roster
  currentUserId: string;
  hostId?: string;
}

export default function MemberDrawer({ visible, onClose, riders, participants = [], currentUserId, hostId }: MemberDrawerProps) {
  const insets = useSafeAreaInsets();
  const { theme, colors } = useTheme();
  const slideAnim = React.useRef(new Animated.Value(600)).current;
  const styles = React.useMemo(() => createStyles(colors), [colors]);

  const [streaks, setStreaks] = useState<{ [key: string]: number }>({});

  // Fetch streaks
  useEffect(() => {
    if (visible && participants.length > 0) {
      participants.forEach(async (p) => {
        const userId = p.userId || p;
        if (!userId || typeof userId !== 'string') return;
        if (streaks[userId] !== undefined) return; // Already fetched

        try {
          const userDoc = await getDoc(doc(db, 'users', userId));
          if (userDoc.exists()) {
            const data = userDoc.data();
            setStreaks(prev => ({ ...prev, [userId]: data?.stats?.top3Streak || 0 }));
          }
        } catch (err) {
          console.warn("Error fetching streak for", userId, err);
        }
      });
    }
  }, [visible, participants]);

  // useMemo for derived state to avoiding double-renders
  const { sortedRiders, leader } = React.useMemo(() => {
    // MERGE LOGIC: Start with participants (roster)
    let allMembers = [];

    if (participants && participants.length > 0) {
      allMembers = participants.map(p => {
        const pUser = (typeof p.userId === 'object' && p.userId) ? p.userId : p;
        const userId = pUser.userId || p.userId;

        // Find live data
        const liveData = riders.find(r => r.userId === userId);

        if (liveData) {
          return {
            ...liveData,
            displayName: p.displayName || pUser.displayName || liveData.displayName || 'Rider',
            photoURL: p.photoURL || pUser.photoURL || liveData.photoURL,
            isOnline: true,
            top3Streak: streaks[userId] || 0
          };
        } else {
          return {
            userId: userId,
            displayName: p.displayName || pUser.displayName || 'Rider',
            photoURL: p.photoURL || pUser.photoURL,
            latitude: 0, longitude: 0, speed: 0, heading: 0,
            isOnline: false,
            top3Streak: streaks[userId] || 0
          };
        }
      });
    } else {
      allMembers = riders.map(r => ({ ...r, isOnline: true, top3Streak: streaks[r.userId] || 0 }));
    }

    const leaderRider = findLeader(allMembers, hostId);

    let sorted = [];
    if (leaderRider) {
      const online = allMembers.filter(m => m.isOnline);
      const offline = allMembers.filter(m => !m.isOnline);

      const sortedOnline = sortRidersByDistance(
        online,
        leaderRider.latitude,
        leaderRider.longitude
      );

      sorted = [...sortedOnline, ...offline];
    } else {
      sorted = allMembers;
    }

    return { sortedRiders: sorted, leader: leaderRider };

  }, [riders, participants, hostId, streaks]);

  // Slide animation
  useEffect(() => {
    if (visible) {
      Animated.spring(slideAnim, {
        toValue: 0,
        useNativeDriver: true,
        tension: 50,
        friction: 8,
      }).start();
    } else {
      Animated.timing(slideAnim, {
        toValue: 600,
        duration: 250,
        useNativeDriver: true,
      }).start();
    }
  }, [visible]);

  const isLeader = (riderId: string) => leader?.userId === riderId;
  const isCurrentUser = (riderId: string) => riderId === currentUserId;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Animated.View
          style={[
            styles.drawer,
            {
              paddingBottom: insets.bottom + 20,
              transform: [{ translateY: slideAnim }]
            }
          ]}
          onStartShouldSetResponder={() => true}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <UsersIcon size={24} color={colors.primary} />
              <Text style={styles.title}>RIDE MEMBERS</Text>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{riders.length}</Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable onPress={() => { onClose(); /* Trigger Share from parent? Or simple share here */ }} style={[styles.closeBtn, { backgroundColor: colors.primary }]}>
                <Text style={{ color: colors.background, fontWeight: 'bold', fontSize: 12 }}>INVITE</Text>
              </Pressable>
              <Pressable onPress={onClose} style={styles.closeBtn}>
                <X size={24} color={colors.text} />
              </Pressable>
            </View>
          </View>

          {/* Handle bar */}
          <View style={styles.handle} />

          {/* Members List */}
          <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
            {sortedRiders.map((rider, index) => (
              <View
                key={rider.userId}
                style={[
                  styles.memberCard,
                  isCurrentUser(rider.userId) && styles.memberCardHighlight,
                  isLeader(rider.userId) && styles.memberCardLeader
                ]}
              >
                {/* Position Badge */}
                {!isLeader(rider.userId) && (
                  <View style={styles.positionBadge}>
                    <Text style={styles.positionText}>#{index + 1}</Text>
                  </View>
                )}

                {/* Leader Crown */}
                {isLeader(rider.userId) && (
                  <View style={styles.crownBadge}>
                    <Crown size={16} color={colors.background} fill={colors.primary} />
                  </View>
                )}

                {/* Avatar */}
                <View style={styles.avatarContainer}>
                  {rider.photoURL ? (
                    <Image source={{ uri: rider.photoURL }} style={styles.avatar} />
                  ) : (
                    <View style={[styles.avatar, styles.avatarPlaceholder]}>
                      <Text style={styles.avatarText}>
                        {rider.displayName?.charAt(0).toUpperCase() || 'R'}
                      </Text>
                    </View>
                  )}

                  {/* Online indicator */}
                  <View style={[styles.onlineIndicator, { backgroundColor: rider.isOnline ? colors.success : colors.textSecondary }]} />
                </View>

                {/* Info */}
                <View style={styles.memberInfo}>
                  <View style={styles.nameRow}>
                    <Text style={styles.memberName} numberOfLines={1}>
                      {rider.displayName || 'Rider'}
                    </Text>

                    {/* Top 3 Streak Badge */}
                    {(rider.top3Streak || 0) > 0 && (
                      <View style={styles.streakBadge}>
                        <Text style={styles.streakText}>🔥 {rider.top3Streak}</Text>
                      </View>
                    )}

                    {isCurrentUser(rider.userId) && (
                      <View style={styles.youBadge}>
                        <Text style={styles.youText}>YOU</Text>
                      </View>
                    )}
                  </View>

                  {/* Stats Row */}
                  <View style={styles.statsRow}>
                    {rider.isOnline ? (
                      <>
                        {/* Distance from leader */}
                        {!isLeader(rider.userId) && rider.distanceFromLeader !== undefined && (
                          <View style={styles.stat}>
                            <Text style={styles.statLabel}>Distance:</Text>
                            <Text style={[styles.statValue, rider.distanceFromLeader > 1000 && { color: colors.error }]}>
                              {formatDistance(rider.distanceFromLeader)}
                              {rider.distanceFromLeader > 1000 && ' ⚠️'}
                            </Text>
                          </View>
                        )}

                        {isLeader(rider.userId) && (
                          <View style={styles.stat}>
                            <Text style={styles.leaderText}>🏁 LEADER</Text>
                          </View>
                        )}

                        {/* Speed */}
                        <View style={styles.stat}>
                          <Zap size={12} color={colors.primary} />
                          <Text style={styles.statValue}>
                            {Math.round((rider.speed || 0) * 3.6)} km/h
                          </Text>
                        </View>
                      </>
                    ) : (
                      <View style={styles.stat}>
                        <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Connecting / Offline...</Text>
                      </View>
                    )}
                  </View>
                </View>

                {/* Battery */}
                {rider.batteryLevel !== undefined && (
                  <View style={styles.batteryContainer}>
                    <Battery
                      size={20}
                      color={rider.batteryLevel < 20 ? colors.error : colors.primary}
                    />
                    <Text style={[
                      styles.batteryText,
                      rider.batteryLevel < 20 && styles.batteryLow
                    ]}>
                      {rider.batteryLevel}%
                    </Text>
                  </View>
                )}
              </View>
            ))}
          </ScrollView>

          {/* Footer Info */}
          <View style={styles.footer}>
            <Text style={styles.footerText}>
              Updates every 5 seconds • {riders.length} rider{riders.length !== 1 ? 's' : ''} active
            </Text>
          </View>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const createStyles = (colors: any) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'flex-end',
  },
  drawer: {
    backgroundColor: colors.background,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    maxHeight: '80%',
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 10,
  },
  handle: {
    width: 40,
    height: 4,
    backgroundColor: colors.border,
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
    color: colors.text,
    letterSpacing: 1,
  },
  badge: {
    backgroundColor: colors.primary,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  badgeText: {
    color: colors.background,
    fontSize: 12,
    fontWeight: 'bold',
  },
  closeBtn: {
    padding: 8,
    backgroundColor: colors.surface,
    borderRadius: 20,
  },
  list: {
    width: '100%',
    paddingHorizontal: 20,
  },
  memberCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: 15,
    borderRadius: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 12,
  },
  memberCardHighlight: {
    borderColor: colors.primary,
    borderWidth: 2,
    backgroundColor: colors.surfaceVariant,
  },
  memberCardLeader: {
    borderColor: colors.primary,
    borderWidth: 2,
    backgroundColor: colors.surfaceVariant,
  },
  positionBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.surfaceVariant,
    alignItems: 'center',
    justifyContent: 'center',
  },
  positionText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: 'bold',
  },
  crownBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarContainer: {
    position: 'relative',
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 2,
    borderColor: colors.border,
  },
  avatarPlaceholder: {
    backgroundColor: colors.surfaceVariant,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: colors.primary,
    fontSize: 20,
    fontWeight: 'bold',
  },
  onlineIndicator: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: colors.success,
    borderWidth: 2,
    borderColor: colors.surface,
  },
  memberInfo: {
    flex: 1,
    gap: 6,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  memberName: {
    color: colors.text,
    fontSize: 16,
    fontWeight: 'bold',
  },
  streakBadge: {
    backgroundColor: 'rgba(255, 153, 0, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 153, 0, 0.5)'
  },
  streakText: {
    color: '#FF9900',
    fontSize: 10,
    fontWeight: '900',
  },
  youBadge: {
    backgroundColor: colors.primary,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  youText: {
    color: colors.background,
    fontSize: 10,
    fontWeight: '900',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
    flexWrap: 'wrap',
  },
  stat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statLabel: {
    color: colors.textSecondary,
    fontSize: 11,
  },
  statValue: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: 'bold',
  },
  leaderText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1,
  },
  batteryContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surfaceVariant,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 10,
  },
  batteryText: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: 'bold',
  },
  batteryLow: {
    color: colors.error,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 15,
    paddingBottom: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  footerText: {
    color: colors.textSecondary,
    fontSize: 12,
    textAlign: 'center',
  },
});
