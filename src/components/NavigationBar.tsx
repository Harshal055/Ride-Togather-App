import React, { memo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform, Linking } from 'react-native';
import { Check, Navigation } from 'lucide-react-native';

type NavigationBarProps = {
    destination: any;
    hasArrived: boolean;
    rideCode: string | null;
    colors: any;
    insets: any;
    isHost?: boolean;
    distanceLeft?: number;
    rideName?: string;
    onShowQR: () => void;
    onLeaveRide: () => void;
};

function NavigationBar({ destination, hasArrived, rideCode, colors, insets, isHost, distanceLeft, rideName, onShowQR, onLeaveRide }: NavigationBarProps) {
    if (!destination) return null;

    const styles = React.useMemo(() => createStyles(colors), [colors]);

    return (
        <View style={[styles.navBar, { top: insets.top + 10 }, hasArrived && styles.navBarArrived]}>
            <View style={styles.navBox}>
                {hasArrived ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                        <Check size={28} color={colors.primary} />
                        <Text style={[styles.navTitle, { marginLeft: 10 }]}>ARRIVED</Text>
                    </View>
                ) : (
                    <View style={{ flex: 1 }}>
                        <Text style={[styles.navTitle, { fontSize: 18, fontWeight: '900' }]} numberOfLines={2}>
                            🚀 {rideName || destination.name || destination.address}
                        </Text>
                        <Text style={styles.navSub}>
                            {isHost ? `Total distance: ${Math.round((destination.distance || 0) / 1000)} km` : `You have ${Math.round((distanceLeft || destination.distance || 0) / 1000)} km left`}
                        </Text>
                    </View>
                )}
                {rideCode && (
                    <TouchableOpacity style={[styles.actionBtn, { marginRight: 6, backgroundColor: colors.primary }]} onPress={onShowQR}>
                        <Text style={{ color: colors.background, fontWeight: '900', fontSize: 12 }}>QR</Text>
                    </TouchableOpacity>
                )}

                <TouchableOpacity
                    style={[styles.actionBtn, { marginRight: 6, backgroundColor: '#34A853', borderColor: '#34A853', flexDirection: 'row', gap: 4, alignItems: 'center' }]}
                    onPress={() => {
                        const scheme = Platform.select({ ios: 'maps:0,0?q=', android: 'geo:0,0?q=' });
                        const latLng = `${destination.latitude},${destination.longitude}`;
                        const label = destination.address || "Destination";
                        const url = Platform.select({
                            ios: `${scheme}${label}@${latLng}`,
                            android: `${scheme}${latLng}(${label})`
                        });
                        Linking.openURL(url!);
                    }}
                >
                    <Navigation size={14} color="#fff" />
                    <Text style={{ color: '#fff', fontWeight: '900', fontSize: 12 }}>MAPS</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.actionBtn} onPress={onLeaveRide}>
                    <Text style={styles.exitText}>EXIT</Text>
                </TouchableOpacity>
            </View>
        </View>
    );
}

const createStyles = (colors: any) => StyleSheet.create({
    navBar: {
        position: 'absolute', left: 16, right: 16,
        backgroundColor: colors.surface, borderRadius: 16, elevation: 5,
        borderWidth: 1, borderColor: colors.border, zIndex: 100
    },
    navBarArrived: { backgroundColor: colors.surface },
    navBox: {
        flexDirection: 'row', alignItems: 'center', padding: 10, gap: 10
    },
    navTitle: { color: colors.text, fontSize: 16, fontWeight: 'bold' },
    navSub: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
    actionBtn: {
        backgroundColor: colors.surfaceVariant, paddingVertical: 8,
        paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: colors.border
    },
    exitText: { color: colors.error, fontWeight: 'bold', fontSize: 12 },
});

export default memo(NavigationBar, (prev, next) => {
    return (
        prev.destination === next.destination &&
        prev.hasArrived === next.hasArrived &&
        prev.rideCode === next.rideCode &&
        prev.colors.primary === next.colors.primary &&
        prev.colors.surface === next.colors.surface &&
        prev.insets.top === next.insets.top &&
        prev.isHost === next.isHost &&
        prev.distanceLeft === next.distanceLeft &&
        prev.rideName === next.rideName
    );
});
