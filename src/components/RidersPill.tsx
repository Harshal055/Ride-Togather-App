import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

interface RidersPillProps {
    count: number;
}

const RidersPill: React.FC<RidersPillProps> = ({ count }) => {
    // Generate up to 4 colored dots based on mockup
    const colors = ['#B5D829', '#4285F4', '#9C27B0', '#EA4335'];
    const dotsToShow = Math.min(count, 4);

    return (
        <View style={styles.container}>
            <View style={styles.dotsContainer}>
                {Array.from({ length: dotsToShow }).map((_, i) => (
                    <View key={i} style={[styles.dot, { backgroundColor: colors[i] }]} />
                ))}
            </View>
            <Text style={styles.text}>{count} riders</Text>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#1E232E',
        borderRadius: 20,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderWidth: 1,
        borderColor: '#2C3341',
    },
    dotsContainer: {
        flexDirection: 'row',
        marginRight: 8,
    },
    dot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        marginHorizontal: 2,
    },
    text: {
        color: '#888888',
        fontSize: 12,
        fontWeight: '600',
    }
});

export default RidersPill;
