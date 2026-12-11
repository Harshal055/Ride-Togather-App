import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { ArrowUp, ArrowRight, ArrowLeft, ArrowUpRight, ArrowUpLeft } from 'lucide-react-native';

interface TurnBannerProps {
    currentStep: any;
    nextStep?: any;
    distanceToTurn: number; // in meters
}

const getIconForManeuver = (instruction: string) => {
    const lower = instruction.toLowerCase();
    if (lower.includes('left')) {
        if (lower.includes('slight')) return <ArrowUpLeft size={48} color="#000" />;
        return <ArrowLeft size={48} color="#000" />;
    }
    if (lower.includes('right')) {
        if (lower.includes('slight')) return <ArrowUpRight size={48} color="#000" />;
        return <ArrowRight size={48} color="#000" />;
    }
    return <ArrowUp size={48} color="#000" />;
};

const formatDistance = (meters: number) => {
    if (meters > 1000) return `${(meters / 1000).toFixed(1)} km`;
    return `${Math.round(meters / 10) * 10} m`; // Round to nearest 10
};

const TurnBanner: React.FC<TurnBannerProps> = ({ currentStep, nextStep, distanceToTurn }) => {
    if (!currentStep) return null;

    const instruction = currentStep.html_instructions || 'Continue straight';
    const streetName = currentStep.name ? `onto ${currentStep.name}` : '';
    
    // Capitalize instruction
    const mainText = instruction.charAt(0).toUpperCase() + instruction.slice(1);

    return (
        <View style={styles.container}>
            <View style={styles.mainRow}>
                <View style={styles.iconBox}>
                    {getIconForManeuver(instruction)}
                </View>
                <View style={styles.infoCol}>
                    <Text style={styles.distanceText}>{formatDistance(distanceToTurn)}</Text>
                    <Text style={styles.streetText}>{mainText} {streetName}</Text>
                </View>
            </View>
            
            {nextStep && (
                <View style={styles.secondaryRow}>
                    <ArrowUp size={16} color="#888" style={{ marginRight: 8 }} />
                    <Text style={styles.secondaryText}>
                        Then in {formatDistance(nextStep.distance?.value || 0)}, {nextStep.html_instructions} {nextStep.name ? `onto ${nextStep.name}` : ''}
                    </Text>
                </View>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        backgroundColor: '#1E232E',
        borderRadius: 16,
        padding: 16,
        marginHorizontal: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 6,
        elevation: 8,
    },
    mainRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    iconBox: {
        width: 72,
        height: 72,
        borderRadius: 16,
        backgroundColor: '#B5D829', // Mockup yellow-green
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 16,
    },
    infoCol: {
        flex: 1,
        justifyContent: 'center',
    },
    distanceText: {
        fontSize: 32,
        fontWeight: '900',
        color: '#FFFFFF',
        marginBottom: 4,
    },
    streetText: {
        fontSize: 18,
        color: '#AAAAAA',
        fontWeight: '500',
    },
    secondaryRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 16,
        paddingTop: 16,
        borderTopWidth: 1,
        borderTopColor: '#2C3341',
    },
    secondaryText: {
        fontSize: 14,
        color: '#888888',
        fontWeight: '600',
        flex: 1,
    }
});

export default TurnBanner;
