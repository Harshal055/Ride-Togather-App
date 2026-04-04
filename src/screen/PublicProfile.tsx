import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Image, ScrollView, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { ArrowLeft, User, Bike, MapPin, Grid, Shield } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { db } from '../firebase/firebaseConfig'; // Corrected path
import { doc, getDoc } from 'firebase/firestore';

type RootStackParamList = {
  PublicProfile: { userId: string };
  // ... other screens
};

// Using 'any' for navigation and route to avoid strict type incompatibility with Stack.Screen
export default function PublicProfile({ navigation, route }: any) {
  const { userId } = route.params;
  const insets = useSafeAreaInsets();
  const { theme, colors } = useTheme();
  
  const [userProfile, setUserProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  
  const styles = React.useMemo(() => createStyles(colors), [colors]);

  // Mock Trip Images for UI Demo
  const tripImages = [
    'https://images.unsplash.com/photo-1558981403-c5f9899a28bc?q=80&w=400&auto=format&fit=crop', // Bike on road
    'https://images.unsplash.com/photo-1568772585407-9361f9bf3a87?q=80&w=400&auto=format&fit=crop', // Rider
    'https://images.unsplash.com/photo-1622185135505-2d795003994a?q=80&w=400&auto=format&fit=crop', // Group ride
    'https://images.unsplash.com/photo-1609630875171-b1321377ee65?q=80&w=400&auto=format&fit=crop'  // Scenic view
  ];

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const userDoc = await getDoc(doc(db, 'users', userId));
        if (userDoc.exists()) {
            setUserProfile(userDoc.data());
        }
      } catch (error) {
        console.error("Error fetching user:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchUser();
  }, [userId]);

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
                        <Text style={styles.detailValue}>{userProfile.bikeDetails?.plate || "HIDDEN"}</Text>
                    </View>
                </View>

                 {/* Stats / Trips (Placeholder for now) */}
                 <View style={styles.glassCard}>
                    <View style={styles.cardTitleRow}>
                         <Grid size={18} color={colors.primary} />
                         <Text style={styles.cardTitle}>RIDE STATS</Text>
                    </View>
                     <View style={styles.statsRow}>
                        <View style={styles.statItem}>
                            <Text style={styles.statValue}>124</Text>
                            <Text style={styles.statLabel}>RIDES</Text>
                        </View>
                         <View style={styles.statDivider} />
                        <View style={styles.statItem}>
                            <Text style={styles.statValue}>4.8k</Text>
                            <Text style={styles.statLabel}>KM</Text>
                        </View>
                         <View style={styles.statDivider} />
                         <View style={styles.statItem}>
                            <Text style={styles.statValue}>Gold</Text>
                            <Text style={styles.statLabel}>LEVEL</Text>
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

