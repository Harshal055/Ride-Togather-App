import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

interface SpeedPillProps {
    currentSpeed: number; // km/h
    speedLimit?: number; // km/h
}

const SpeedPill: React.FC<SpeedPillProps> = ({ currentSpeed, speedLimit = 60 }) => {
    const isOverLimit = currentSpeed > speedLimit;

    return (
        <View style={styles.container}>
            <View style={styles.limitCircle}>
                <Text style={styles.limitTextSmall}>MAX</Text>
                <Text style={styles.limitTextBig}>{speedLimit}</Text>
            </View>
            <View style={styles.speedBox}>
                <Text style={[styles.speedValue, { color: isOverLimit ? '#FF4444' : '#B5D829' }]}>
                    {Math.round(currentSpeed)}
                </Text>
                <Text style={styles.speedLabel}>km/h</Text>
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    limitCircle: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: '#FFFFFF',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: '#000000',
        marginRight: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 4,
        elevation: 5,
    },
    limitTextSmall: {
        fontSize: 8,
        fontWeight: '900',
        color: '#000',
    },
    limitTextBig: {
        fontSize: 18,
        fontWeight: '900',
        color: '#000',
        marginTop: -2,
    },
    speedBox: {
        backgroundColor: '#1E232E',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 6,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 4,
        elevation: 5,
    },
    speedValue: {
        fontSize: 24,
        fontWeight: '900',
    },
    speedLabel: {
        fontSize: 10,
        color: '#888888',
        fontWeight: '600',
        marginTop: -4,
    }
});

export default SpeedPill;
