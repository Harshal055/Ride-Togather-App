import React, { memo } from 'react';
import { View, Image, Text, StyleSheet } from 'react-native';
import { Bike, Navigation } from 'lucide-react-native';

interface RiderMarkerProps {
    rider: any;
    colors: any;
}

const RiderMarker = ({ rider, colors }: RiderMarkerProps) => {
    const getBatteryColor = (level: number) => {
        const percentage = level * 100;
        if (percentage <= 20) return '#FF4444'; // Red
        if (percentage <= 50) return '#FFAA00'; // Orange
        return colors.primary; // Green/Primary
    };

    const getStatusIcon = (status: string) => {
        switch (status) {
            case 'FUEL': return '⛽';
            case 'FOOD': return '🍔';
            case 'REST': return '💤';
            case 'BIKE_TROUBLE': return '🔧';
            case 'POLICE': return '👮';
            case 'SOS': return '🚨';
            default: return null;
        }
    };

    const statusIcon = rider.status ? getStatusIcon(rider.status) : null;

    // Use a unique ID for the annotation. Fallback to a random string if no ID is present (though rider objects should have IDs)
    const annotationId = rider.id || rider.uid || `rider-${Math.random()}`;

    return (
        <View style={{ alignItems: 'center', justifyContent: 'center' }}>
            {statusIcon && (
                <View style={styles.statusBubble}>
                    <Text style={{ fontSize: 14 }}>{statusIcon}</Text>
                </View>
            )}
            <View style={[styles.riderMarker, { borderColor: rider.role === 'host' ? '#34A853' : '#FF9F0A', backgroundColor: colors.surface }]}>
                {rider.heading !== undefined && (
                    <View style={[styles.headingArrow, { transform: [{ rotate: `${rider.heading}deg` }] }]}>
                        <Navigation size={14} color={colors.primary} fill={colors.primary} />
                    </View>
                )}
                {rider.photoURL ? (
                    <Image source={{ uri: rider.photoURL }} style={styles.markerImage} />
                ) : (
                    <Bike size={20} color={colors.text} />
                )}
                {rider.batteryLevel !== undefined && (
                    <View style={[
                        styles.batBadge,
                        { backgroundColor: rider.isCharging ? '#FFD700' : getBatteryColor(rider.batteryLevel) }
                    ]}>
                        {rider.isCharging && <View style={styles.boltIcon}><Text style={{ fontSize: 8 }}>⚡</Text></View>}
                        <Text style={[styles.batText, { color: rider.isCharging ? '#000' : '#FFF' }]}>
                            {Math.round(rider.batteryLevel * 100)}%
                        </Text>
                    </View>
                )}
            </View>
            <View style={styles.nameLabel}>
                <Text style={styles.nameText} numberOfLines={1}>{rider.displayName || 'Rider'}</Text>
            </View>
            {/* Distance Badge */}
            {rider.distanceFromMe !== undefined && (
                <View style={styles.distBadge}>
                    <Text style={styles.distText}>{rider.distanceFromMe < 1000 ? `${Math.round(rider.distanceFromMe)}m` : `${(rider.distanceFromMe / 1000).toFixed(1)}km`}</Text>
                </View>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    riderMarker: {
        padding: 3, borderRadius: 30,
        borderWidth: 2,
        elevation: 4,
        alignItems: 'center', justifyContent: 'center'
    },
    markerImage: { width: 34, height: 34, borderRadius: 17 },
    batBadge: {
        position: 'absolute', bottom: -8, alignSelf: 'center',
        paddingHorizontal: 4, paddingVertical: 1, borderRadius: 6,
        flexDirection: 'row', alignItems: 'center', gap: 1,
        borderWidth: 1, borderColor: 'rgba(0,0,0,0.1)'
    },
    batText: { fontSize: 8, fontWeight: '900' },
    boltIcon: { marginRight: 1 },
    statusBubble: {
        position: 'absolute', top: -25, alignSelf: 'center',
        backgroundColor: '#FFF', padding: 2, borderRadius: 12,
        elevation: 5, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3,
        zIndex: 50
    },
    nameLabel: {
        position: 'absolute', bottom: -22, alignSelf: 'center',
        backgroundColor: 'rgba(0,0,0,0.7)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8,
        elevation: 2, zIndex: 40, marginTop: 4
    },
    nameText: { color: '#FFF', fontSize: 10, fontWeight: 'bold' },
    distBadge: {
        position: 'absolute', bottom: -38, alignSelf: 'center',
        backgroundColor: '#fff', paddingHorizontal: 4, paddingVertical: 1, borderRadius: 6,
        elevation: 2, zIndex: 39, borderWidth: 1, borderColor: 'rgba(0,0,0,0.1)'
    },
    distText: { color: '#333', fontSize: 9, fontWeight: 'bold' },
    headingArrow: {
        position: 'absolute',
        top: -10,
        zIndex: 50,
        backgroundColor: 'rgba(255,255,255,0.8)',
        borderRadius: 10,
        padding: 1
    }
});

export default memo(RiderMarker, (prev, next) => {
    return (
        prev.rider.latitude === next.rider.latitude &&
        prev.rider.longitude === next.rider.longitude &&
        prev.rider.heading === next.rider.heading &&
        prev.rider.speed === next.rider.speed &&
        prev.rider.status === next.rider.status &&
        prev.rider.batteryLevel === next.rider.batteryLevel &&
        prev.rider.isCharging === next.rider.isCharging &&
        prev.rider.photoURL === next.rider.photoURL &&
        prev.rider.displayName === next.rider.displayName &&
        prev.rider.role === next.rider.role &&
        prev.colors.primary === next.colors.primary // Theme check
    );
});
