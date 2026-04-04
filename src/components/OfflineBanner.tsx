import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import NetInfo from '@react-native-community/netinfo';

type OfflineBannerProps = {
    rideActive: boolean;
};

export default function OfflineBanner({ rideActive }: OfflineBannerProps) {
    const [isOnline, setIsOnline] = useState(true);
    const slideAnim = React.useRef(new Animated.Value(-60)).current;

    useEffect(() => {
        if (!rideActive) return;

        const unsubscribe = NetInfo.addEventListener(state => {
            setIsOnline(state.isConnected ?? true);
        });

        return () => unsubscribe();
    }, [rideActive]);

    useEffect(() => {
        Animated.spring(slideAnim, {
            toValue: isOnline ? -60 : 0,
            useNativeDriver: true,
            speed: 12,
            bounciness: 4,
        }).start();
    }, [isOnline]);

    if (!rideActive) return null;

    return (
        <Animated.View style={[styles.banner, { transform: [{ translateY: slideAnim }] }]}>
            <Text style={styles.icon}>📡</Text>
            <Text style={styles.text}>Offline — Your location updates are paused</Text>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    banner: {
        position: 'absolute', top: 0, left: 0, right: 0,
        backgroundColor: '#E65100',
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
        paddingVertical: 10, paddingHorizontal: 16,
        zIndex: 300, elevation: 10,
        gap: 8,
    },
    icon: { fontSize: 16 },
    text: { color: '#fff', fontWeight: '700', fontSize: 13 },
});
