import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Button, ActivityIndicator, Pressable } from 'react-native';
import { Alert } from '../utils/Alert';
import { CameraView, Camera } from 'expo-camera';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { joinRide } from '../services/RideService';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';

export default function ScanRide({ navigation }: any) {
    const [hasPermission, setHasPermission] = useState<boolean | null>(null);
    const [scanned, setScanned] = useState(false);
    const { user } = useAuth();
    const { theme, colors } = useTheme();
    const insets = useSafeAreaInsets();

    const styles = React.useMemo(() => createStyles(colors), [colors]);

    useEffect(() => {
        const getCameraPermissions = async () => {
            const { status } = await Camera.requestCameraPermissionsAsync();
            setHasPermission(status === 'granted');
        };

        getCameraPermissions();
    }, []);

    const handleBarCodeScanned = async ({ type, data }: any) => {
        if (scanned) return;
        setScanned(true);

        // Data might be just the code "ABC123" or deep link "myapp://join?code=ABC123"
        // For MVP assuming just code or JSON
        let code = data;
        try {
            // If JSON
            const parsed = JSON.parse(data);
            if (parsed.rideCode) code = parsed.rideCode;
        } catch (e) {
            // raw string
        }

        const isValidCode = /^[A-Z0-9]{6}$/.test(code.toUpperCase());
        if (!isValidCode) {
            Alert.alert("Invalid QR", "This QR code does not appear to be a valid ride code format.", [
                {
                    text: 'Scan Again', onPress: () => {
                        setScanned(false);
                    }
                }
            ]);
            return;
        }

        try {
            const { rideCode, rideId } = await joinRide(
                code,
                user?.id || 'unknown',
                user?.displayName || user?.username || 'Rider',
                user?.photoURL
            );
            navigation.replace('MapScreen', { rideCode, rideId });
        } catch (error: any) {
            Alert.alert("Error", "Could not join ride: " + error.message, [
                { text: 'OK', onPress: () => navigation.goBack() }
            ]);
        }
    };

    if (hasPermission === null) {
        return <View style={styles.container}><Text>Requesting for camera permission</Text></View>;
    }
    if (hasPermission === false) {
        return <View style={styles.container}><Text>No access to camera</Text></View>;
    }

    return (
        <View style={styles.container}>
            <CameraView
                style={StyleSheet.absoluteFillObject}
                onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
                barcodeScannerSettings={{
                    barcodeTypes: ["qr"],
                }}
            />
            <View style={[styles.overlay, { paddingTop: insets.top + 20 }]}>
                <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <ArrowLeft size={24} color={colors.text} />
                </Pressable>
                <Text style={styles.text}>SCAN RIDE QR</Text>

                <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                    <View style={styles.target} />
                    <Text style={{ color: colors.primary, marginTop: 20, fontWeight: 'bold', letterSpacing: 1 }}>ALIGN CODE WITHIN FRAME</Text>
                </View>
            </View>
        </View>
    );
}

const createStyles = (colors: any) => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
        alignItems: 'center',
        justifyContent: 'center',
    },
    overlay: {
        ...StyleSheet.absoluteFillObject,
        alignItems: 'center',
        justifyContent: 'space-between', // Spread out content
        paddingBottom: 50
    },
    backBtn: {
        position: 'absolute',
        left: 20,
        top: 60,
        backgroundColor: colors.surface,
        padding: 12,
        borderRadius: 14,
        borderWidth: 1, borderColor: colors.border,
        zIndex: 50
    },
    text: {
        color: colors.text,
        fontSize: 16,
        fontWeight: 'bold',
        marginTop: 60,
        backgroundColor: colors.surface,
        paddingVertical: 12,
        paddingHorizontal: 20,
        borderRadius: 20,
        overflow: 'hidden',
        borderWidth: 1, borderColor: colors.border,
        letterSpacing: 1
    },
    target: {
        marginTop: 0, // Centered via flex
        width: 260,
        height: 260,
        borderWidth: 4,
        borderColor: colors.primary,
        borderRadius: 30,
        backgroundColor: 'transparent',
        shadowColor: colors.primary, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.5, shadowRadius: 20, elevation: 10
    }
});
