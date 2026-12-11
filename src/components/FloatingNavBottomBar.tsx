import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { X } from 'lucide-react-native';

interface FloatingNavBottomBarProps {
    etaMs: number; // Estimated time of arrival in timestamp ms
    timeLeftSec: number;
    distanceLeftMeters: number;
    onExit: () => void;
}

const formatTimeLeft = (sec: number) => {
    if (sec > 3600) {
        const h = Math.floor(sec / 3600);
        const m = Math.floor((sec % 3600) / 60);
        return `${h} hr ${m} min`;
    }
    return `${Math.ceil(sec / 60)} min`;
};

const formatDistance = (meters: number) => {
    if (meters > 1000) return `${(meters / 1000).toFixed(1)} km`;
    return `${Math.round(meters / 10) * 10} m`;
};

const FloatingNavBottomBar: React.FC<FloatingNavBottomBarProps> = ({ etaMs, timeLeftSec, distanceLeftMeters, onExit }) => {
    const etaDate = new Date(etaMs);
    const etaString = etaDate.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

    return (
        <View style={styles.container}>
            <View style={styles.statsContainer}>
                {/* ETA */}
                <View style={styles.statBox}>
                    <Text style={styles.valTextPrimary}>{etaString}</Text>
                    <Text style={styles.labelText}>Arrival</Text>
                </View>

                {/* Divider */}
                <View style={styles.divider} />

                {/* Time Left */}
                <View style={styles.statBox}>
                    <Text style={styles.valTextSecondary}>{formatTimeLeft(timeLeftSec)}</Text>
                    <Text style={styles.labelText}>Time left</Text>
                </View>

                {/* Divider */}
                <View style={styles.divider} />

                {/* Distance Left */}
                <View style={styles.statBox}>
                    <Text style={styles.valTextSecondary}>{formatDistance(distanceLeftMeters)}</Text>
                    <Text style={styles.labelText}>Distance</Text>
                </View>
            </View>

            <TouchableOpacity style={styles.exitBtn} onPress={onExit}>
                <X size={24} color="#FFF" />
            </TouchableOpacity>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        backgroundColor: '#1E232E',
        borderRadius: 30,
        paddingHorizontal: 20,
        paddingVertical: 12,
        alignItems: 'center',
        justifyContent: 'space-between',
        marginHorizontal: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.3,
        shadowRadius: 6,
        elevation: 8,
        borderWidth: 1,
        borderColor: '#2C3341',
    },
    statsContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
        justifyContent: 'space-between',
        paddingRight: 20,
    },
    statBox: {
        alignItems: 'center',
    },
    divider: {
        width: 1,
        height: 30,
        backgroundColor: '#2C3341',
    },
    valTextPrimary: {
        fontSize: 22,
        fontWeight: '900',
        color: '#FFFFFF',
    },
    valTextSecondary: {
        fontSize: 20,
        fontWeight: '800',
        color: '#FFFFFF',
    },
    labelText: {
        fontSize: 12,
        color: '#888888',
        fontWeight: '600',
        marginTop: 2,
    },
    exitBtn: {
        width: 50,
        height: 50,
        borderRadius: 25,
        backgroundColor: '#D32F2F',
        alignItems: 'center',
        justifyContent: 'center',
    }
});

export default FloatingNavBottomBar;
