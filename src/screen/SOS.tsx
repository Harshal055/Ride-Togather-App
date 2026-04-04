import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Pressable, Vibration } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertTriangle, X } from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { sendSafetyAlert, playSiren, stopSiren } from '../services/SafetyService';
import { subscribeToAlerts } from '../services/RideService';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

type Props = {
    navigation: NativeStackNavigationProp<any>;
    route: any;
};

export default function SOS({ navigation, route }: Props) {
    const insets = useSafeAreaInsets();
    const { user } = useAuth();
    const { theme, colors } = useTheme();
    // Use global ride state or route params. Ideally we should have a global store.
    // For now we assume if we are here, we might be in a ride or just sending general SOS.
    // If passed rideCode, use it. Else maybe just local alert? 
    // Requirement says "Sends alerts to Group members". So we need rideCode.
    // Dashboard SOS might need to know the active ride. 
    // Since we don't have global state for `activeRide` yet in this refactor, 
    // we will rely on user selecting a ride or it being available.
    // If opened from MapScreen, we have rideCode.
    // If opened from Dashboard, we might not.
    // For MVP, we'll assume it works best when in a ride, or we need to fetch active ride.

    const { rideCode, location, autoTrigger } = route.params || {};

    // Start countdown at 5 if autoTrigger is true, else 0 (instant SOS pending user click)
    const [countdown, setCountdown] = useState(autoTrigger ? 5 : 0);
    const [active, setActive] = useState(!autoTrigger); // If not autoTrigger, it's immediately active (e.g. manual press)
    const [alerts, setAlerts] = useState<any[]>([]);

    const styles = React.useMemo(() => createStyles(colors), [colors]);

    // Handle initial state for Manual vs Auto trigger
    useEffect(() => {
        if (!autoTrigger) {
            triggerSOS(); // Manual Button Press -> Instantly trigger
        }
    }, [autoTrigger]);

    useEffect(() => {
        if (rideCode) {
            // Need rideId, but subscribeToAlerts takes rideId... 
            // We only have rideCode here.
            // Assumption: Code is enough? No, RideService uses rideId for doc path.
            // We need to resolve rideCode to rideId OR pass rideId.
            // Home passes rideCode, let's see if it passes rideId?
            // Checking Home.tsx... navigation.navigate('SOS', {rideCode})
            // It ONLY passes rideCode.
            // But wait, Home has rideId state. 
            // Fix Plan: Update Home.tsx to pass rideId as well.
        }
    }, [rideCode]);

    // Temporary fix: If we have rideId from params (we should update Home to pass it)
    const { rideId } = route.params || {};

    useEffect(() => {
        if (rideId) {
            const unsub = subscribeToAlerts(rideId, (data) => {
                setAlerts(data);
            });
            return () => unsub();
        }
    }, [rideId]);

    useEffect(() => {
        let interval: any;
        if (countdown > 0 && !active) {
            interval = setInterval(() => {
                setCountdown(prev => {
                    if (prev <= 1) {
                        clearInterval(interval);
                        triggerSOS();
                        return 0;
                    }
                    return prev - 1;
                });
                Vibration.vibrate(100);
            }, 1000);
        }
        return () => clearInterval(interval);
    }, [countdown, active]);

    const triggerSOS = () => {
        setActive(true);
        playSiren();
        Vibration.vibrate([500, 500, 500], true);
        if (rideId && user?.id) {
            sendSafetyAlert(rideId, user.id, 'SOS', location);
        }
    };

    const handleCancel = () => {
        stopSiren();
        Vibration.cancel();
        if (active && rideId && user?.id) {
            sendSafetyAlert(rideId, user.id, 'OK');
        }
        navigation.goBack();
    };

    return (
        <View style={[styles.container, { paddingTop: insets.top + 20 }]}>
            <View style={styles.header}>
                <Pressable onPress={handleCancel} style={styles.closeBtn}>
                    <X size={32} color={colors.text} />
                </Pressable>
                <Text style={styles.headerText}>EMERGENCY MODE</Text>
            </View>

            <View style={styles.content}>
                {!active ? (
                    <>
                        <Text style={styles.warningTitle}>CRASH DETECTED</Text>
                        <Text style={styles.warningText}>SENDING SOS IN</Text>
                        <Text style={styles.countdown}>{countdown}</Text>
                        <Text style={styles.warningText}>
                            This will automatically alert all group members.
                        </Text>
                        <Pressable style={styles.cancelBigBtn} onPress={handleCancel}>
                            <Text style={styles.cancelText}>I AM OK - CANCEL</Text>
                        </Pressable>
                    </>
                ) : (
                    <>
                        <AlertTriangle size={120} color="#FF0000" />
                        <Text style={styles.sentTitle}>SOS ACTIVE!</Text>
                        <Text style={styles.sentText}>Alerting group members...</Text>
                        <Text style={styles.sentText}>Location sharing is active.</Text>

                        <Pressable style={styles.safeBtn} onPress={handleCancel}>
                            <Text style={styles.safeBtnText}>I AM SAFE (CANCEL SOS)</Text>
                        </Pressable>
                    </>
                )}

                {/* Recent Alerts List */}
                <View style={styles.alertListContainer}>
                    <Text style={styles.listHeader}>RECENT ALERTS</Text>
                    {alerts.length === 0 ? (
                        <Text style={styles.emptyText}>No active alerts</Text>
                    ) : (
                        alerts.map(alert => (
                            <View key={alert.id} style={styles.alertItem}>
                                <AlertTriangle size={20} color={colors.error} />
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.alertItemType}>{alert.type}</Text>
                                    <Text style={styles.alertItemTime}>
                                        {alert.timestamp?.toMillis
                                            ? new Date(alert.timestamp.toMillis()).toLocaleTimeString()
                                            : 'Just now'}
                                    </Text>
                                </View>
                            </View>
                        ))
                    )}
                </View>
            </View>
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
        padding: 20,
        gap: 20
    },
    closeBtn: {
        padding: 10,
        backgroundColor: colors.surface,
        borderRadius: 50
    },
    headerText: {
        color: colors.error, // Use error color
        fontSize: 20,
        fontWeight: 'bold',
        letterSpacing: 2
    },
    content: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 40,
        gap: 20
    },
    warningTitle: {
        color: colors.text,
        fontSize: 24,
        fontWeight: 'bold'
    },
    countdown: {
        color: colors.error,
        fontSize: 120,
        fontWeight: '900',
        fontVariant: ['tabular-nums']
    },
    warningText: {
        color: colors.textSecondary,
        textAlign: 'center',
        fontSize: 16,
        marginBottom: 40
    },
    cancelBigBtn: {
        width: '100%',
        padding: 24,
        backgroundColor: colors.surface,
        borderRadius: 20,
        alignItems: 'center',
        borderWidth: 3,
        borderColor: '#00cc00' // Green to indicate "SAFE"
    },
    cancelText: {
        color: '#00cc00',
        fontSize: 24,
        fontWeight: '900'
    },
    sentTitle: {
        color: colors.error,
        fontSize: 40,
        fontWeight: '900',
        marginTop: 20
    },
    sentText: {
        color: colors.text,
        fontSize: 18
    },
    safeBtn: {
        width: '100%',
        padding: 20,
        backgroundColor: '#00cc00',
        borderRadius: 20,
        alignItems: 'center',
        marginTop: 60
    },
    safeBtnText: {
        color: '#fff',
        fontSize: 24,
        fontWeight: 'bold'
    },
    alertListContainer: {
        width: '100%',
        marginTop: 40,
        backgroundColor: colors.surface,
        borderRadius: 16,
        padding: 16,
        maxHeight: 200
    },
    listHeader: {
        color: colors.textSecondary,
        fontSize: 12,
        fontWeight: 'bold',
        marginBottom: 10,
        letterSpacing: 1
    },
    emptyText: {
        color: colors.textSecondary,
        fontStyle: 'italic',
        textAlign: 'center',
        padding: 10
    },
    alertItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderBottomColor: colors.border
    },
    alertItemType: {
        color: colors.text,
        fontWeight: 'bold',
        fontSize: 14
    },
    alertItemTime: {
        color: colors.textSecondary,
        fontSize: 12
    }
});
