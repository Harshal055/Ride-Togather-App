import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { MessageSquare, TriangleAlert, Locate } from 'lucide-react-native';

interface RightActionStackProps {
    onSOS: () => void;
    onChat: () => void;
    onHazard: () => void;
    onRecenter: () => void;
    showRecenter: boolean;
}

const RightActionStack: React.FC<RightActionStackProps> = ({ onSOS, onChat, onHazard, onRecenter, showRecenter }) => {
    return (
        <View style={styles.container}>
            {/* SOS Button - Always Red, Squircle */}
            <TouchableOpacity style={[styles.btn, styles.sosBtn]} onPress={onSOS}>
                <TriangleAlert size={20} color="#FFFFFF" fill="#FFFFFF" />
            </TouchableOpacity>

            {/* Chat Button */}
            <TouchableOpacity style={styles.btn} onPress={onChat}>
                <MessageSquare size={20} color="#888888" />
            </TouchableOpacity>

            {/* Hazard Button */}
            <TouchableOpacity style={styles.btn} onPress={onHazard}>
                <TriangleAlert size={20} color="#888888" />
            </TouchableOpacity>

            {/* Recenter Button */}
            {showRecenter && (
                <TouchableOpacity style={styles.btn} onPress={onRecenter}>
                    <Locate size={20} color="#888888" />
                </TouchableOpacity>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        alignItems: 'center',
        gap: 12,
    },
    btn: {
        width: 48,
        height: 48,
        borderRadius: 16, // Squircle look
        backgroundColor: '#1E232E',
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 4,
        elevation: 5,
        borderWidth: 1,
        borderColor: '#2C3341',
    },
    sosBtn: {
        backgroundColor: '#D32F2F',
        borderColor: '#D32F2F',
    }
});

export default RightActionStack;
