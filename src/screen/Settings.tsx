import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Switch, ScrollView, Modal, TextInput, ActivityIndicator, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Bell, Navigation, Battery, Shield, Share2, LogOut, Moon, Sun, User, Trash2, Lock, AlertTriangle, ChevronRight, Clock } from 'lucide-react-native';
import * as Notifications from 'expo-notifications';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Alert } from '../utils/Alert';
import { LinearGradient } from 'expo-linear-gradient';
import { useNotifications } from '../context/NotificationContext';
import { schedulePushNotification } from '../services/NotificationService';
import { db } from '../firebase/firebaseConfig';
import {
    isBackgroundLocationTrackingEnabled,
    requestLocationPermissions,
    startBackgroundLocationTracking,
    stopBackgroundLocationTracking,
    openLocationSettings,
} from '../services/LocationService';

type Props = {
    navigation: NativeStackNavigationProp<any>;
};

export default function Settings({ navigation }: Props) {
    const insets = useSafeAreaInsets();
    const { logout, deleteAccount, isSuperAdmin } = useAuth();
    const { theme, toggleTheme, colors } = useTheme();
    const { expoPushToken, requestPermissions } = useNotifications();
    
    const [locEnabled, setLocEnabled] = useState(true);
    const [battOpt, setBattOpt] = useState(false);
    const [crashDet, setCrashDet] = useState(true);
    const [notificationPermission, setNotificationPermission] = useState<'granted' | 'denied' | 'undetermined'>('undetermined');
    
    // Delete Account Modal State
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [deletePassword, setDeletePassword] = useState('');
    const [deleting, setDeleting] = useState(false);
    const [superAdminTarget, setSuperAdminTarget] = useState('');
    const [promoting, setPromoting] = useState(false);

    const styles = React.useMemo(() => createStyles(colors), [colors]);

    useEffect(() => {
        let mounted = true;
        (async () => {
            try {
                const notifPermission = await Notifications.getPermissionsAsync();
                if (mounted) setNotificationPermission(notifPermission.status as 'granted' | 'denied' | 'undetermined');

                const enabled = await isBackgroundLocationTrackingEnabled();
                if (mounted) setLocEnabled(enabled);
            } catch {
                if (mounted) setLocEnabled(false);
            }
        })();
        return () => {
            mounted = false;
        };
    }, []);

    const handleDeleteAccount = async () => {
        if (!deletePassword.trim()) {
            Alert.alert('Password Required', 'Please enter your password to confirm deletion.');
            return;
        }
        
        setDeleting(true);
        try {
            await deleteAccount(deletePassword);
            setShowDeleteModal(false);
        } catch (error: any) {
            Alert.alert('Deletion Failed', error.message);
        } finally {
            setDeleting(false);
        }
    };

    const handleLogoutPress = () => {
        Alert.alert(
            'Log Out',
            'Do you want to log out?',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Log Out',
                    style: 'destructive',
                    onPress: () => {
                        logout();
                    }
                }
            ]
        );
    };

    const handlePromoteToSuperAdmin = async () => {
        if (!isSuperAdmin) {
            Alert.alert('Access Denied', 'Only super admin can promote another super admin.');
            return;
        }

        const target = superAdminTarget.trim();
        if (!target) {
            Alert.alert('Missing Target', 'Enter an admin email or UID.');
            return;
        }

        setPromoting(true);
        try {
            const { collection, doc, getDocs, setDoc } = await import('firebase/firestore');
            const usersSnap = await getDocs(collection(db, 'users'));
            const matchedUser = usersSnap.docs.find(d => d.id === target || String(d.data()?.email || '').toLowerCase() === target.toLowerCase());

            if (!matchedUser) {
                throw new Error('User not found');
            }

            await setDoc(doc(db, 'admins', matchedUser.id), {
                email: matchedUser.data()?.email || target,
                role: 'super_admin',
                isSuperAdmin: true,
                level: 'super',
                enabled: true,
                promotedAt: new Date().toISOString(),
            }, { merge: true });

            await db.collection('users').doc(matchedUser.id).set({
                role: 'admin',
                adminEnabled: true,
                superAdmin: true,
            }, { merge: true });

            setSuperAdminTarget('');
            Alert.alert('Success', `${matchedUser.data()?.email || matchedUser.id} is now a super admin.`);
        } catch (error: any) {
            Alert.alert('Promotion Failed', error.message || 'Unable to promote user.');
        } finally {
            setPromoting(false);
        }
    };

    const handleLocationToggle = async () => {
        if (locEnabled) {
            try {
                await stopBackgroundLocationTracking();
                setLocEnabled(false);
                Alert.alert('Background Location', 'Background tracking has been disabled.');
            } catch (error: any) {
                Alert.alert('Error', error?.message || 'Failed to disable background tracking.');
            }
            return;
        }

        try {
            const hasForeground = await requestLocationPermissions();
            if (!hasForeground) {
                Alert.alert('Permission Required', 'Allow location access first, then enable background tracking in Android settings if prompted.');
                setLocEnabled(false);
                return;
            }

            const started = await startBackgroundLocationTracking();
            if (!started) {
                Alert.alert(
                    'Background Location Needed',
                    'Android may require you to open app settings and set Location to Allow all the time before background tracking can start.',
                    [
                        { text: 'Cancel', style: 'cancel' },
                        {
                            text: 'Open Settings',
                            onPress: async () => {
                                await openLocationSettings();
                            }
                        }
                    ]
                );
                setLocEnabled(false);
                return;
            }

            setLocEnabled(true);
            Alert.alert('Background Location', 'Background tracking has been enabled.');
        } catch (error: any) {
            setLocEnabled(false);
            Alert.alert('Error', error?.message || 'Failed to enable background tracking.');
        }
    };

    const SettingRow = ({ icon: Icon, title, sub, value, onToggle, color = colors.primary }: any) => (
        <View style={styles.row}>
            <View style={[styles.iconBox, { backgroundColor: color + '20' }]}>
                <Icon size={20} color={color} />
            </View>
            <View style={styles.textCol}>
                <Text style={styles.rowTitle}>{title}</Text>
                {sub && <Text style={styles.rowSub}>{sub}</Text>}
            </View>
            <Switch 
                value={value} 
                onValueChange={() => onToggle()}
                trackColor={{ false: colors.surfaceVariant, true: color }}
                thumbColor={'#FFF'}
                style={{ transform: [{ scale: 0.8 }] }}
            />
        </View>
    );

    const LinkRow = ({ icon: Icon, title, onPress, color = colors.primary, destructive = false }: any) => (
        <Pressable style={styles.linkRow} onPress={onPress}>
            <View style={[styles.iconBox, { backgroundColor: destructive ? '#FF444420' : color + '20' }]}>
                <Icon size={20} color={destructive ? '#FF4444' : color} />
            </View>
            <Text style={[styles.linkText, destructive && { color: '#FF4444' }]}>{title}</Text>
            <ChevronRight size={20} color={colors.textSecondary} />
        </Pressable>
    );

    return (
        <View style={styles.container}>
            {/* Hero Background */}
            <View style={styles.heroContainer}>
                <LinearGradient
                    colors={theme === 'dark' 
                        ? [colors.primary + '80', colors.background] 
                        : [colors.primary, colors.background]}
                    style={StyleSheet.absoluteFill}
                    start={{x: 0.5, y: 0}}
                    end={{x: 0.5, y: 1}}
                />
            </View>

            <ScrollView 
                contentContainerStyle={{paddingBottom: 40, paddingTop: 100}}
                showsVerticalScrollIndicator={false}
                style={{flex: 1}}
            >
                <View style={styles.titleContainer}>
                    <Text style={styles.headerTitle}>SETTINGS</Text>
                </View>

                {/* Account Section */}
                <Text style={styles.sectionTitle}>ACCOUNT</Text>
                <View style={styles.card}>
                     <LinkRow icon={User} title="My Profile" onPress={() => navigation.navigate('Profile')} />
                     <View style={styles.divider} />
                     <LinkRow icon={Clock} title="Ride History" onPress={() => navigation.navigate('RideHistory')} />
                     <View style={styles.divider} />
                     <LinkRow icon={Share2} title="Share App" onPress={() => {}} color={'#4CAF50'} />
                     <View style={styles.divider} />
                     <LinkRow icon={LogOut} title="Log Out" onPress={handleLogoutPress} destructive />
                </View>

                {/* Preferences */}
                <Text style={styles.sectionTitle}>PREFERENCES</Text>
                <View style={styles.card}>
                    <SettingRow 
                        icon={theme === 'dark' ? Moon : Sun}
                        title="Dark Mode" 
                        sub={theme === 'dark' ? 'On' : 'Off'}
                        value={theme === 'dark'}
                        onToggle={toggleTheme}
                        color="#8B5CF6"
                    />
                    <View style={styles.divider} />
                    <SettingRow 
                        icon={Bell} 
                        title="Notifications" 
                        sub={notificationPermission === 'granted' ? (expoPushToken ? 'Enabled and synced' : 'Permission granted') : 'Tap to enable notifications'}
                        value={notificationPermission === 'granted'}
                        onToggle={requestPermissions}
                        color="#F59E0B"
                    />
                    <Text style={{ fontSize: 11, color: colors.textSecondary, marginLeft: 56, marginTop: 8 }}>
                        Android 13+ needs notification permission. If you deny it, reopen system settings to re-enable.
                    </Text>
                    {!!expoPushToken && isSuperAdmin && (
                        <>
                         <View style={styles.divider} />
                         <LinkRow 
                            icon={Bell} 
                            title="Test Notification" 
                            onPress={async () => {
                                await schedulePushNotification('Test Notification', 'This is a test message from MotoTrack!');
                                Alert.alert("Local Notification Scheduled", "If you don't see it immediately, check your notification shade.");
                            }} 
                            color="#F59E0B" 
                         />
                         <Text style={{fontSize: 9, color: colors.textSecondary, marginLeft: 56, marginTop: 8, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace'}}>
                            Token: {expoPushToken}
                         </Text>
                        </>
                    )}
                    <View style={styles.divider} />
                    <SettingRow 
                        icon={Navigation} 
                        title="Location" 
                        sub={locEnabled ? 'Background tracking enabled' : 'Tap to enable background tracking'}
                        value={locEnabled}
                        onToggle={handleLocationToggle}
                        color="#10B981"
                    />
                    <Text style={{ fontSize: 11, color: colors.textSecondary, marginLeft: 56, marginTop: 8 }}>
                        On Android, background tracking may require Allow all the time in system settings.
                    </Text>
                </View>

                {isSuperAdmin && (
                    <>
                        <Text style={styles.sectionTitle}>SUPER ADMIN</Text>
                        <View style={styles.card}>
                            <View style={{ marginBottom: 12 }}>
                                <Text style={styles.rowTitle}>Promote another admin</Text>
                                <Text style={styles.rowSub}>Use Firebase admins collection to elevate an existing admin.</Text>
                            </View>
                            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                                <View style={{ flex: 1, backgroundColor: colors.background, borderRadius: 16, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, height: 52, justifyContent: 'center' }}>
                                    <TextInput
                                        placeholder="Admin email or UID"
                                        placeholderTextColor={colors.textSecondary}
                                        value={superAdminTarget}
                                        onChangeText={setSuperAdminTarget}
                                        autoCapitalize="none"
                                        style={{ color: colors.text, fontSize: 15, fontWeight: '600' }}
                                    />
                                </View>
                                <Pressable
                                    onPress={handlePromoteToSuperAdmin}
                                    disabled={promoting}
                                    style={{ backgroundColor: colors.primary, paddingHorizontal: 16, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', opacity: promoting ? 0.7 : 1 }}
                                >
                                    <Text style={{ color: '#000', fontWeight: '900' }}>{promoting ? 'Promoting...' : 'Make Super'}</Text>
                                </Pressable>
                            </View>
                        </View>
                    </>
                )}

                {/* Safety */}
                <Text style={styles.sectionTitle}>SAFETY</Text>
                <View style={styles.card}>
                    <SettingRow 
                        icon={Shield} 
                        title="Crash Detection" 
                        sub="Auto-alert active"
                        value={crashDet}
                        onToggle={() => setCrashDet(prev => !prev)}
                        color="#EF4444" 
                    />
                    <View style={styles.divider} />
                    <SettingRow 
                        icon={Battery} 
                        title="Battery Saver" 
                        sub="Reduce GPS accuracy"
                        value={battOpt}
                        onToggle={() => setBattOpt(prev => !prev)}
                        color="#3B82F6"
                    />
                </View>
                
                {/* Danger Zone */}
                <Text style={[styles.sectionTitle, { color: '#FF4444' }]}>DANGER ZONE</Text>
                <View style={[styles.card, { borderColor: '#FF444440' }]}>
                    <Pressable style={styles.linkRow} onPress={() => setShowDeleteModal(true)}>
                        <View style={[styles.iconBox, { backgroundColor: '#FF444420' }]}>
                            <Trash2 size={20} color="#FF4444" />
                        </View>
                        <View style={{flex: 1}}>
                            <Text style={[styles.linkText, {color: '#FF4444'}]}>Delete Account</Text>
                            <Text style={styles.rowSub}>Permanently remove data</Text>
                        </View>
                        <ChevronRight size={20} color="#FF4444" />
                    </Pressable>
                </View>
                
                <Text style={styles.version}>Version 1.0.1 (Beta)</Text>

            </ScrollView>

            {/* Back Button Overlay */}
            <View style={[styles.headerActions, { paddingTop: insets.top + 10 }]}>
                <Pressable onPress={() => navigation.goBack()} style={styles.iconBtn}>
                    <ArrowLeft size={24} color={colors.text} />
                </Pressable>
            </View>
            
            {/* Delete Account Modal */}
            <Modal
                visible={showDeleteModal}
                transparent
                animationType="fade"
                onRequestClose={() => setShowDeleteModal(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalIconContainer}>
                            <AlertTriangle size={40} color="#FF4444" />
                        </View>
                        
                        <Text style={styles.modalTitle}>Delete Account?</Text>
                        <Text style={styles.modalSubtitle}>
                            This action is permanent and cannot be undone. All your data will be wiped.
                        </Text>
                        
                        <Text style={styles.modalLabel}>ENTER PASSWORD</Text>
                        <View style={styles.modalInputContainer}>
                            <Lock size={18} color={colors.textSecondary} />
                            <TextInput
                                style={styles.modalInput}
                                value={deletePassword}
                                onChangeText={setDeletePassword}
                                placeholder="Your password"
                                placeholderTextColor={colors.textSecondary}
                                secureTextEntry
                                autoCapitalize="none"
                            />
                        </View>
                        
                        <View style={styles.modalButtons}>
                            <Pressable 
                                style={styles.cancelBtn} 
                                onPress={() => { setShowDeleteModal(false); setDeletePassword(''); }}
                            >
                                <Text style={styles.cancelBtnText}>CANCEL</Text>
                            </Pressable>
                            <Pressable 
                                style={[styles.deleteBtn, deleting && { opacity: 0.6 }]} 
                                onPress={handleDeleteAccount}
                                disabled={deleting}
                            >
                                {deleting ? (
                                    <ActivityIndicator color="#FFF" size="small" />
                                ) : (
                                    <Text style={styles.deleteBtnText}>DELETE</Text>
                                )}
                            </Pressable>
                        </View>
                    </View>
                </View>
            </Modal>
        </View>
    );
}

const createStyles = (colors: any) => StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    
    heroContainer: { height: 250, width: '100%', position: 'absolute', top: 0 },
    headerActions: { position: 'absolute', top: 0, left: 20, right: 20, zIndex: 100 },
    iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.2)', alignItems: 'center', justifyContent: 'center' },
    
    titleContainer: { paddingHorizontal: 20, marginBottom: 20 },
    headerTitle: { fontSize: 36, fontWeight: '900', color: colors.text, letterSpacing: -1 },

    sectionTitle: { fontSize: 12, fontWeight: '800', color: colors.textSecondary, letterSpacing: 1, marginBottom: 12, marginLeft: 24, marginTop: 24, textTransform: 'uppercase' },
    
    card: {
        marginHorizontal: 16,
        backgroundColor: colors.surface,
        borderRadius: 24,
        padding: 16,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.05)',
        shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 10, elevation: 5
    },
    
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 },
    iconBox: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: 16 },
    textCol: { flex: 1, gap: 2 },
    rowTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
    rowSub: { color: colors.textSecondary, fontSize: 12, fontWeight: '500' },
    
    linkRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
    linkText: { flex: 1, color: colors.text, fontSize: 16, fontWeight: '700' },
    
    divider: { height: 1, backgroundColor: colors.border, marginVertical: 8, marginLeft: 56 }, // Indented divider
    
    version: { textAlign: 'center', color: colors.textSecondary, marginTop: 40, fontSize: 12, fontWeight: '600', opacity: 0.5 },

    // Modal
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'center', alignItems: 'center', padding: 24 },
    modalContent: { backgroundColor: colors.surface, borderRadius: 32, padding: 32, width: '100%', borderWidth: 1, borderColor: '#FF444440' },
    modalIconContainer: { alignItems: 'center', marginBottom: 24 },
    modalTitle: { fontSize: 24, fontWeight: '900', color: '#FF4444', textAlign: 'center', marginBottom: 12 },
    modalSubtitle: { fontSize: 14, color: colors.textSecondary, textAlign: 'center', lineHeight: 22, marginBottom: 32 },
    modalLabel: { fontSize: 10, fontWeight: '800', color: colors.textSecondary, letterSpacing: 1.5, marginBottom: 12 },
    modalInputContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.background, borderRadius: 16, height: 56, paddingHorizontal: 16, gap: 12, borderWidth: 1, borderColor: colors.border, marginBottom: 32 },
    modalInput: { flex: 1, color: colors.text, fontSize: 16, fontWeight: '600' },
    modalButtons: { flexDirection: 'row', gap: 16 },
    cancelBtn: { flex: 1, height: 56, borderRadius: 16, backgroundColor: colors.surfaceVariant, alignItems: 'center', justifyContent: 'center' },
    cancelBtnText: { color: colors.text, fontWeight: '800', fontSize: 14 },
    deleteBtn: { flex: 1, height: 56, borderRadius: 16, backgroundColor: '#FF4444', alignItems: 'center', justifyContent: 'center' },
    deleteBtnText: { color: '#FFF', fontWeight: '900', fontSize: 14, letterSpacing: 1 }
});
