import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Sun } from 'lucide-react-native'; // Assuming clear weather for mockup

const WeatherPill: React.FC = () => {
    return (
        <View style={styles.container}>
            <Sun size={14} color="#B5D829" style={{ marginRight: 6 }} />
            <Text style={styles.temp}>28°</Text>
            <Text style={styles.desc}>Clear</Text>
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
    temp: {
        color: '#B5D829',
        fontWeight: 'bold',
        fontSize: 12,
        marginRight: 4,
    },
    desc: {
        color: '#888888',
        fontSize: 12,
        fontWeight: '600',
    }
});

export default WeatherPill;
