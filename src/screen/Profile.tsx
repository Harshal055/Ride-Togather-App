import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, TextInput, Image, ActivityIndicator, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { Bike, User, LogOut, Camera, ArrowLeft, Shield, Phone, Edit2, Check, X, Users } from 'lucide-react-native';
import * as ImagePicker from 'expo-image-picker';
import { Alert } from '../utils/Alert';
import { LinearGradient } from 'expo-linear-gradient';

type ProfileProps = {
    navigation: NativeStackNavigationProp<any>;
};

export default function Profile({ navigation }: ProfileProps) {
    const insets = useSafeAreaInsets();
    const { user, logout, updateUserProfile, checkUsernameAvailable } = useAuth();
    const { theme, colors } = useTheme();

    const [editing, setEditing] = useState(false);
    const [fullName, setFullName] = useState(user?.fullName || '');
    const [username, setUsername] = useState(user?.username || '');
    const [gender, setGender] = useState<'male' | 'female'>((user?.gender as 'male' | 'female') || 'male');
    const [loading, setLoading] = useState(false);
    const [usernameAvailable, setUsernameAvailable] = useState<boolean | null>(null);
    const [checkingUsername, setCheckingUsername] = useState(false);
    const [bikeModel, setBikeModel] = useState(user?.bikeDetails?.model || '');
    const [plate, setPlate] = useState(user?.bikeDetails?.plate || '');
    const [ecName, setEcName] = useState(user?.emergencyContact?.name || '');
    const [ecPhone, setEcPhone] = useState(user?.emergencyContact?.phone || '');

    const usernameCheckTimeout = useRef<NodeJS.Timeout | null>(null);
    const styles = useMemo(() => createStyles(colors), [colors]);

    const resetForm = useCallback(() => {
        setFullName(user?.fullName || '');
        setUsername(user?.username || '');
        setGender((user?.gender as 'male' | 'female') || 'male');
        setBikeModel(user?.bikeDetails?.model || '');
        setPlate(user?.bikeDetails?.plate || '');
        setEcName(user?.emergencyContact?.name || '');
        setEcPhone(user?.emergencyContact?.phone || '');
        setUsernameAvailable(null);
        setCheckingUsername(false);
    }, [user]);

    useEffect(() => {
        if (!editing) {
            resetForm();
        }
    }, [user, editing, resetForm]);

    const handleUsernameChange = (text: string) => {
        setUsername(text);
        setUsernameAvailable(null);

        if (usernameCheckTimeout.current) clearTimeout(usernameCheckTimeout.current);

        if (text === user?.username || text.length < 3) {
            setCheckingUsername(false);
            return;
        }

        setCheckingUsername(true);
        usernameCheckTimeout.current = setTimeout(async () => {
            try {
                const available = await checkUsernameAvailable(text);
                setUsernameAvailable(available);
            } catch {
                setUsernameAvailable(null);
            } finally {
                setCheckingUsername(false);
            }
        }, 500);
    };

    const handleUpdateProfile = async () => {
        if (!user) return;

        if (checkingUsername) {
            Alert.alert('Please Wait', 'Still checking username availability...');
            return;
        }

        if (username !== user.username && usernameAvailable === false) {
            Alert.alert('Error', 'Username is already taken');
            return;
        }

        setLoading(true);
        try {
            await updateUserProfile({
                fullName,
                username,
                displayName: fullName || username,
                gender,
                bikeDetails: { model: bikeModel, plate },
                emergencyContact: { name: ecName, phone: ecPhone },
            });
            Alert.alert('Success', 'Profile updated successfully');
            setEditing(false);
        } catch (error: any) {
            Alert.alert('Error', 'Error updating profile: ' + error.message);
        } finally {
            setLoading(false);
        }
    };

    const pickImage = async () => {
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.5,
            base64: true,
        });

        if (!result.canceled && result.assets[0].base64) {
            const base64Img = `data:image/jpeg;base64,${result.assets[0].base64}`;
            await uploadImage(base64Img);
        }
    };

    const uploadImage = async (base64Img: string) => {
        if (!user) return;
        setLoading(true);
        try {
            await updateUserProfile({ photoURL: base64Img });
            Alert.alert('Success', 'Image updated');
        } catch (error: any) {
            Alert.alert('Error', 'Error uploading image: ' + error.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <View style={styles.container}>
            <LinearGradient
                colors={theme === 'dark' ? [colors.background, '#121722', '#090B0F'] : ['#FFFFFF', '#F3F6FB', '#E8EDF5']}
                style={StyleSheet.absoluteFill}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
            />

            <View style={styles.heroContainer}>
                <LinearGradient
                    colors={theme === 'dark' ? [colors.primary + '66', 'transparent'] : [colors.primary + '4D', 'transparent']}
                    style={StyleSheet.absoluteFill}
                    start={{ x: 0.5, y: 0 }}
                    end={{ x: 0.5, y: 1 }}
                />
            </View>

            <ScrollView
                contentContainerStyle={{ paddingBottom: 120, paddingTop: insets.top + 60 }}
                showsVerticalScrollIndicator={false}
                style={{ flex: 1 }}
            >
                <View style={styles.profileCard}>
                    <View style={styles.avatarWrapper}>
                        <Pressable onPress={editing ? pickImage : undefined} disabled={!editing}>
                            <Image
                                source={user?.photoURL ? { uri: user.photoURL } : (theme === 'dark' ? require('../../assets/default_avatar_dark.png') : require('../../assets/default_avatar_light.png'))}
                                style={[styles.avatar, editing && styles.avatarEditable]}
                            />
                            {editing && (
                                <View style={styles.editBadge}>
                                    <Camera size={14} color="#FFF" />
                                </View>
                            )}
                        </Pressable>
                    </View>

                    <View style={styles.identitySection}>
                        <Text style={styles.fullName}>{fullName || 'Rider'}</Text>
                        <View style={styles.usernameTag}>
                            <Text style={styles.username}>@{username || 'username'}</Text>
                        </View>

                        {!editing && (
                            <View style={styles.rankBadge}>
                                <Shield size={12} color={colors.primary} />
                                <Text style={styles.rankBadgeText}>ROAD CAPTAIN</Text>
                            </View>
                        )}

                        {!editing && (
                            <View style={styles.statsRow}>
                                <LinearGradient
                                    colors={theme === 'dark' ? ['rgba(212,255,0,0.18)', 'rgba(212,255,0,0.04)'] : ['rgba(101,163,13,0.18)', 'rgba(101,163,13,0.05)']}
                                    style={styles.statCard}
                                >
                                    <Text style={styles.statValue}>{user?.stats?.totalRides || 0}</Text>
                                    <Text style={styles.statLabel}>RIDES</Text>
                                </LinearGradient>
                                <LinearGradient
                                    colors={theme === 'dark' ? ['rgba(56,189,248,0.18)', 'rgba(56,189,248,0.04)'] : ['rgba(14,165,233,0.16)', 'rgba(14,165,233,0.05)']}
                                    style={styles.statCard}
                                >
                                    <Text style={styles.statValue}>{Math.round(user?.stats?.totalDistance || 0)}</Text>
                                    <Text style={styles.statLabel}>KM</Text>
                                </LinearGradient>
                                <LinearGradient
                                    colors={theme === 'dark' ? ['rgba(251,191,36,0.18)', 'rgba(251,191,36,0.04)'] : ['rgba(245,158,11,0.16)', 'rgba(245,158,11,0.05)']}
                                    style={styles.statCard}
                                >
                                    <Text style={styles.statValue}>{Math.round(user?.stats?.topSpeed || 0)}</Text>
                                    <Text style={styles.statLabel}>MAX KM/H</Text>
                                </LinearGradient>
                            </View>
                        )}

                        {!editing && (
                            <View style={styles.quickActions}>
                                <Pressable style={styles.actionItem} onPress={() => navigation.navigate('Friends')}>
                                    <LinearGradient
                                        colors={theme === 'dark' ? ['#10B98140', '#10B98110'] : ['#10B98120', '#10B98105']}
                                        style={styles.actionIcon}
                                    >
                                        <Users size={24} color="#10B981" />
                                    </LinearGradient>
                                    <Text style={styles.actionLabel}>Friends</Text>
                                </Pressable>

                                <Pressable style={styles.actionItem} onPress={() => navigation.navigate('RideHistory')}>
                                    <LinearGradient
                                        colors={theme === 'dark' ? ['#38BDF840', '#38BDF810'] : ['#38BDF820', '#38BDF805']}
                                        style={styles.actionIcon}
                                    >
                                        <Bike size={24} color="#38BDF8" />
                                    </LinearGradient>
                                    <Text style={styles.actionLabel}>History</Text>
                                </Pressable>
                            </View>
                        )}
                    </View>

                    {!editing && (
                        <Pressable style={styles.editFab} onPress={() => setEditing(true)}>
                            <Edit2 size={16} color="#FFF" />
                            <Text style={styles.editFabText}>EDIT PROFILE</Text>
                        </Pressable>
                    )}

                    <View style={styles.infoSection}>
                        <View style={styles.sectionCard}>
                            <Text style={styles.sectionTitle}>PERSONAL DETAILS</Text>
                            <View style={styles.infoGrid}>
                                <View style={styles.fieldContainer}>
                                    <Text style={styles.fieldLabel}>FULL NAME</Text>
                                    <TextInput value={fullName} onChangeText={setFullName} editable={editing} style={[styles.input, editing && styles.inputActive]} />
                                </View>

                                <View style={styles.fieldContainer}>
                                    <Text style={styles.fieldLabel}>USERNAME</Text>
                                    <View>
                                        <TextInput value={username} onChangeText={handleUsernameChange} editable={editing} autoCapitalize="none" style={[styles.input, editing && styles.inputActive]} />
                                        {editing && username !== user?.username && (
                                            <View style={{ position: 'absolute', right: 10, top: 12 }}>
                                                {checkingUsername && <ActivityIndicator size="small" color={colors.primary} />}
                                                {!checkingUsername && usernameAvailable === true && <Check size={18} color={colors.success} />}
                                                {!checkingUsername && usernameAvailable === false && <X size={18} color={colors.error} />}
                                            </View>
                                        )}
                                    </View>
                                </View>

                                <View style={styles.fieldContainer}>
                                    <Text style={styles.fieldLabel}>GENDER</Text>
                                    {editing ? (
                                        <View style={{ flexDirection: 'row', gap: 10 }}>
                                            {['male', 'female'].map((g) => (
                                                <Pressable key={g} style={[styles.genderChip, gender === g && styles.genderChipActive]} onPress={() => setGender(g as 'male' | 'female')}>
                                                    <Text style={[styles.genderChipText, gender === g && { color: '#FFF' }]}>{g.toUpperCase()}</Text>
                                                    {gender === g && <Check size={14} color="#FFF" />}
                                                </Pressable>
                                            ))}
                                        </View>
                                    ) : (
                                        <View style={styles.readOnlyBox}>
                                            <User size={16} color={colors.textSecondary} />
                                            <Text style={styles.readOnlyText}>{(gender || 'MALE').toUpperCase()}</Text>
                                        </View>
                                    )}
                                </View>
                            </View>
                        </View>

                        <View style={styles.sectionCard}>
                            <Text style={styles.sectionTitle}>MY GARAGE</Text>
                            <View style={styles.infoGrid}>
                                <View style={styles.fieldContainer}>
                                    <Text style={styles.fieldLabel}>BIKE MODEL</Text>
                                    <View style={[styles.iconInput, editing && styles.inputActive]}>
                                        <Bike size={18} color={colors.primary} />
                                        <TextInput
                                            value={bikeModel}
                                            onChangeText={setBikeModel}
                                            editable={editing}
                                            placeholder={editing ? 'Ex: Yamaha R1' : 'Not Set'}
                                            placeholderTextColor={colors.textSecondary}
                                            style={styles.flexInput}
                                        />
                                    </View>
                                </View>
                                <View style={styles.fieldContainer}>
                                    <Text style={styles.fieldLabel}>PLATE NUMBER</Text>
                                    <View style={[styles.iconInput, editing && styles.inputActive]}>
                                        <Text style={{ fontWeight: '900', color: colors.textSecondary, fontSize: 12 }}>#</Text>
                                        <TextInput
                                            value={plate}
                                            onChangeText={setPlate}
                                            editable={editing}
                                            placeholder={editing ? 'XX-0000' : 'Not Set'}
                                            placeholderTextColor={colors.textSecondary}
                                            style={styles.flexInput}
                                        />
                                    </View>
                                </View>
                            </View>
                        </View>

                        <View style={styles.emergencySectionCard}>
                            <Text style={[styles.sectionTitle, { color: colors.error }]}>EMERGENCY CONTACT</Text>
                            <View style={[styles.infoGrid, styles.emergencyInnerCard]}>
                                <View style={styles.fieldContainer}>
                                    <Text style={styles.fieldLabel}>CONTACT NAME</Text>
                                    <TextInput
                                        value={ecName}
                                        onChangeText={setEcName}
                                        editable={editing}
                                        placeholder={editing ? 'Name' : 'Not Configured'}
                                        placeholderTextColor={colors.textSecondary}
                                        style={[styles.input, editing && styles.inputActive]}
                                    />
                                </View>
                                <View style={styles.fieldContainer}>
                                    <Text style={styles.fieldLabel}>PHONE NUMBER</Text>
                                    <View style={[styles.iconInput, editing && styles.inputActive]}>
                                        <Phone size={18} color={colors.error} />
                                        <TextInput
                                            value={ecPhone}
                                            onChangeText={setEcPhone}
                                            editable={editing}
                                            placeholder={editing ? '+1 234...' : 'Not Configured'}
                                            placeholderTextColor={colors.textSecondary}
                                            keyboardType="phone-pad"
                                            style={styles.flexInput}
                                        />
                                    </View>
                                </View>
                            </View>
                        </View>
                    </View>
                </View>
            </ScrollView>

            <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
                <Pressable onPress={() => navigation.goBack()} style={styles.iconBtn}>
                    <ArrowLeft size={24} color={colors.text} />
                </Pressable>
                <Pressable onPress={logout} style={[styles.iconBtn, styles.logoutBtn]}>
                    <LogOut size={20} color={colors.error} />
                </Pressable>
            </View>

            {editing && (
                <View style={[styles.footer, { paddingBottom: insets.bottom + 20 }]}>
                    <Pressable style={styles.cancelBtn} onPress={() => { setEditing(false); resetForm(); }}>
                        <X size={20} color={colors.textSecondary} />
                        <Text style={styles.cancelText}>CANCEL</Text>
                    </Pressable>
                    <Pressable style={styles.saveBtn} onPress={handleUpdateProfile} disabled={loading}>
                        {loading ? <ActivityIndicator color="#FFF" /> : (
                            <>
                                <Check size={20} color="#FFF" />
                                <Text style={styles.saveText}>SAVE CHANGES</Text>
                            </>
                        )}
                    </Pressable>
                </View>
            )}
        </View>
    );
}

const createStyles = (colors: any) => StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    heroContainer: { height: 250, width: '100%', position: 'absolute', top: 0 },
    header: {
        position: 'absolute', top: 0, left: 0, right: 0, zIndex: 100,
        flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20,
    },
    iconBtn: {
        width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface,
        alignItems: 'center', justifyContent: 'center', elevation: 2,
        shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4,
    },
    logoutBtn: { backgroundColor: colors.surface },

    profileCard: {
        marginTop: 60,
        marginHorizontal: 18,
        backgroundColor: colors.surface,
        borderRadius: 30,
        paddingTop: 62,
        paddingHorizontal: 20,
        paddingBottom: 28,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: themeBorder(colors),
        shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.18, shadowRadius: 20, elevation: 8,
    },
    avatarWrapper: {
        position: 'absolute', top: -50, alignSelf: 'center',
        shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.3, shadowRadius: 16, elevation: 12,
    },
    avatar: {
        width: 104, height: 104, borderRadius: 52, borderWidth: 4,
        borderColor: colors.surface, backgroundColor: colors.surface,
    },
    avatarEditable: { borderColor: colors.primary, opacity: 0.9 },
    editBadge: {
        position: 'absolute', bottom: 0, right: 0, width: 32, height: 32, borderRadius: 16,
        backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: colors.surface,
    },

    identitySection: { alignItems: 'center', width: '100%', marginBottom: 24 },
    fullName: { fontSize: 29, fontWeight: '900', color: colors.text, marginBottom: 4, textAlign: 'center', letterSpacing: -0.5 },
    usernameTag: { backgroundColor: colors.surfaceVariant, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12, marginBottom: 10 },
    username: { fontSize: 14, color: colors.primary, fontWeight: '700' },
    rankBadge: {
        flexDirection: 'row', alignItems: 'center', gap: 6,
        backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border,
        paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, marginBottom: 14,
    },
    rankBadgeText: { color: colors.textSecondary, fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },

    statsRow: { flexDirection: 'row', gap: 10, width: '100%', marginBottom: 14 },
    statCard: {
        flex: 1, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 10,
        borderWidth: 1, borderColor: colors.border, alignItems: 'center',
    },
    statValue: { fontSize: 20, fontWeight: '900', color: colors.primary },
    statLabel: { fontSize: 10, fontWeight: '800', color: colors.textSecondary, letterSpacing: 0.5, marginTop: 2 },

    quickActions: { flexDirection: 'row', justifyContent: 'center', gap: 26, marginTop: 8, width: '100%' },
    actionItem: { alignItems: 'center', gap: 8 },
    actionIcon: {
        width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center',
        borderWidth: 1, borderColor: themeBorder(colors),
    },
    actionLabel: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },

    editFab: {
        flexDirection: 'row', alignItems: 'center', backgroundColor: colors.primary,
        paddingVertical: 9, paddingHorizontal: 16, borderRadius: 20, gap: 6,
        position: 'absolute', top: 18, right: 18, elevation: 0,
    },
    editFabText: { color: '#FFF', fontWeight: '800', fontSize: 10, letterSpacing: 0.9 },

    infoSection: { width: '100%', gap: 14 },
    sectionCard: {
        backgroundColor: colors.background,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 16,
        padding: 14,
        gap: 12,
    },
    emergencySectionCard: {
        backgroundColor: colors.background,
        borderWidth: 1,
        borderColor: 'rgba(239, 68, 68, 0.25)',
        borderRadius: 16,
        padding: 14,
        gap: 12,
    },
    emergencyInnerCard: {
        borderColor: 'rgba(239, 68, 68, 0.2)',
        borderWidth: 1,
        padding: 16,
        borderRadius: 14,
        backgroundColor: 'rgba(239, 68, 68, 0.05)',
    },
    sectionTitle: { fontSize: 11, fontWeight: '800', color: colors.textSecondary, letterSpacing: 1.4, marginBottom: 6, marginLeft: 2 },
    infoGrid: { gap: 14 },

    fieldContainer: { width: '100%' },
    fieldLabel: { fontSize: 10, fontWeight: '800', color: colors.textSecondary, marginBottom: 8, marginLeft: 4 },
    input: {
        fontSize: 16, fontWeight: '600', color: colors.text,
        padding: 12, borderRadius: 12, backgroundColor: colors.surfaceVariant, width: '100%',
        borderWidth: 1, borderColor: 'transparent',
    },
    inputActive: { borderColor: colors.primary, backgroundColor: colors.surface },
    readOnlyBox: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, backgroundColor: colors.surfaceVariant, borderRadius: 12 },
    readOnlyText: { fontSize: 15, color: colors.text, fontWeight: '700' },

    genderChip: { paddingVertical: 8, paddingHorizontal: 16, borderRadius: 12, backgroundColor: colors.surfaceVariant, flexDirection: 'row', alignItems: 'center', gap: 6 },
    genderChipActive: { backgroundColor: colors.primary },
    genderChipText: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },

    iconInput: { flexDirection: 'row', alignItems: 'center', gap: 12, width: '100%', padding: 12, backgroundColor: colors.surfaceVariant, borderRadius: 12 },
    flexInput: { flex: 1, fontSize: 16, color: colors.text, fontWeight: '600' },

    footer: {
        position: 'absolute', bottom: 0, left: 0, right: 0,
        backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border,
        flexDirection: 'row', padding: 20, gap: 12, elevation: 20,
        shadowColor: '#000', shadowOffset: { width: 0, height: -4 }, shadowOpacity: 0.1, shadowRadius: 10,
    },
    cancelBtn: {
        flex: 1, height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
        gap: 8, borderRadius: 28, borderWidth: 1, borderColor: colors.border,
    },
    cancelText: { color: colors.textSecondary, fontWeight: '800', letterSpacing: 0.5 },
    saveBtn: {
        flex: 2, height: 56, backgroundColor: colors.primary, borderRadius: 28,
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    },
    saveText: { color: '#FFF', fontWeight: '900', fontSize: 14, letterSpacing: 0.8 },
});

function themeBorder(colors: any) {
    return colors.border + '66';
}
