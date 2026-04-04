import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, Pressable, ActivityIndicator } from 'react-native';
import { Alert } from '../utils/Alert';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Users, QrCode, ArrowLeft } from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { joinRide } from '../services/RideService';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { LinearGradient } from 'expo-linear-gradient';

type Props = {
    navigation: NativeStackNavigationProp<any>;
};

export default function JoinRide({ navigation }: Props) {
    const insets = useSafeAreaInsets();
    const { user } = useAuth();
    const { theme, colors } = useTheme();
    const [code, setCode] = useState("");
    const [loading, setLoading] = useState(false);

    const styles = React.useMemo(() => createStyles(colors), [colors]);

    const normalizeRideCode = (value: string) => value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6);

    const handleJoin = async () => {
        const normalizedCode = normalizeRideCode(code);
        if (!/^[A-Z0-9]{6}$/.test(normalizedCode)) {
            return Alert.alert('Invalid Code', 'Code must be 6 characters (letters or numbers).');
        }
        if (!user) return;

        setLoading(true);
        try {
            const { rideCode, rideId } = await joinRide(
                normalizedCode,
                user.id,
                user.displayName || user.username || 'Rider',
                user.photoURL
            );
            navigation.replace('MapScreen', { rideCode, rideId });
        } catch (error: any) {
            Alert.alert("Error", error.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <View style={styles.container}>
             <LinearGradient
                colors={theme === 'dark' 
                    ? [colors.surface, colors.background] 
                    : [colors.surfaceVariant, colors.background]}
                style={StyleSheet.absoluteFill}
            />

            <View style={[styles.header, { paddingTop: insets.top + 20 }]}>
                 <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <ArrowLeft size={24} color={colors.text} />
                </Pressable>
                <Text style={styles.title}>JOIN RIDE</Text>
            </View>

            <View style={styles.content}>
                <View style={styles.qrSection}>
                    <Pressable style={styles.qrButton} onPress={() => navigation.navigate("ScanRide")}>
                         <View style={styles.iconCircle}>
                             <QrCode size={40} color={colors.primary} />
                         </View>
                        <Text style={styles.qrText}>TAP TO SCAN QR</Text>
                    </Pressable>
                </View>

                <View style={styles.divider}>
                    <View style={styles.line} />
                    <Text style={styles.orText}>OR ENTER CODE</Text>
                    <View style={styles.line} />
                </View>

                <View style={styles.inputSection}>
                    <Text style={styles.label}>RIDE CODE</Text>
                    <View style={styles.inputContainer}>
                        <TextInput 
                            style={styles.input} 
                            placeholder="ABC123" 
                            placeholderTextColor={colors.textSecondary}
                            keyboardType="default"
                            maxLength={6}
                            value={code}
                            onChangeText={(text) => setCode(normalizeRideCode(text))}
                            autoCapitalize="characters"
                            autoCorrect={false}
                        />
                    </View>
                </View>

                <Pressable style={styles.joinBtn} onPress={handleJoin} disabled={loading}>
                     <LinearGradient
                        colors={[colors.primary, '#AACC00']}
                        style={StyleSheet.absoluteFill}
                        start={{x: 0, y: 0}}
                        end={{x: 1, y: 1}}
                    />
                    {loading ? (
                        <ActivityIndicator color={colors.background} />
                    ) : (
                        <Text style={styles.joinBtnText}>JOIN RIDE</Text>
                    )}
                </Pressable>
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
        paddingHorizontal: 24,
        marginBottom: 40,
        gap: 16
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
    title: {
        fontSize: 24,
        fontWeight: '900',
        color: colors.text,
        letterSpacing: 0.5
    },
    content: {
        flex: 1,
        paddingHorizontal: 24,
    },
    qrSection: {
        alignItems: 'center',
        marginBottom: 40
    },
    qrButton: {
        width: 200,
        height: 200,
        borderRadius: 100,
        backgroundColor: colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: colors.border,
        gap: 16,
        shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.2, shadowRadius: 20, elevation: 10
    },
    iconCircle: {
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: colors.surfaceVariant,
        alignItems: 'center',
        justifyContent: 'center'
    },
    qrText: {
        color: colors.primary,
        fontWeight: '800',
        fontSize: 14,
        letterSpacing: 1
    },
    divider: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 40,
        gap: 16
    },
    line: {
        flex: 1,
        height: 1,
        backgroundColor: colors.border
    },
    orText: {
        color: colors.textSecondary,
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 1
    },
    inputSection: {
        marginBottom: 40
    },
    label: {
        color: colors.textSecondary,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 1.5,
        marginBottom: 12,
        marginLeft: 8
    },
    inputContainer: {
        backgroundColor: colors.surface,
        borderRadius: 20,
        paddingVertical: 24,
        paddingHorizontal: 32,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: colors.border,
    },
    input: {
        width: '100%',
        color: colors.text,
        fontSize: 32,
        fontWeight: '900',
        letterSpacing: 12,
        textAlign: 'center'
    },
    joinBtn: {
        height: 56,
        borderRadius: 28,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        shadowColor: colors.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 10, elevation: 6,
        marginTop: 'auto',
        marginBottom: 40
    },
    joinBtnText: {
        color: colors.background,
        fontWeight: '900',
        fontSize: 16,
        letterSpacing: 1.5,
        zIndex: 1
    }
});
