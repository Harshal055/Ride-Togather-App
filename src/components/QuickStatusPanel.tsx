import React from 'react';
import { View, Text, StyleSheet, Pressable, Animated, Easing } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { Fuel, Utensils, BedDouble, Wrench, ShieldAlert, Zap, X } from 'lucide-react-native';

interface Props {
    onUpdateStatus: (status: string) => void;
    currentStatus?: string;
}

const STATUS_OPTIONS = [
    { id: 'FUEL', label: 'Fuel', icon: Fuel, color: '#FFD700' }, // Gold
    { id: 'FOOD', label: 'Food', icon: Utensils, color: '#FF9F00' }, // Orange
    { id: 'REST', label: 'Rest', icon: BedDouble, color: '#4CAF50' }, // Green
    { id: 'BIKE_TROUBLE', label: 'Trouble', icon: Wrench, color: '#FF4444' }, // Red
    { id: 'POLICE', label: 'Police', icon: ShieldAlert, color: '#3366FF' }, // Blue
];

export default function QuickStatusPanel({ onUpdateStatus, currentStatus }: Props) {
    const { colors } = useTheme();
    const [expanded, setExpanded] = React.useState(false);
    const fadeAnim = React.useRef(new Animated.Value(0)).current;

    React.useEffect(() => {
        Animated.timing(fadeAnim, {
            toValue: expanded ? 1 : 0,
            duration: 200,
            useNativeDriver: true,
        }).start();
    }, [expanded]);

    // Update active icon based on status
    const ActiveIcon = STATUS_OPTIONS.find(o => o.id === currentStatus)?.icon || Zap;
    const activeColor = STATUS_OPTIONS.find(o => o.id === currentStatus)?.color || colors.primary;

    if (!expanded) {
        return (
            <Pressable 
                style={[styles.fab, { backgroundColor: colors.surface, borderColor: activeColor, borderWidth: currentStatus !== 'NORMAL' ? 2 : 0 }]} 
                onPress={() => setExpanded(true)}
            >
                <ActiveIcon size={24} color={currentStatus !== 'NORMAL' ? activeColor : colors.text} />
                <Text style={[styles.fabLabel, { color: colors.text }]}>STATUS</Text>
            </Pressable>
        );
    }

    return (
        <View style={{alignItems: 'flex-end'}}>
             <Pressable 
                style={[styles.fab, { backgroundColor: colors.error, marginBottom: 10 }]} 
                onPress={() => setExpanded(false)}
            >
                <X size={24} color="#FFF" />
            </Pressable>

            <Animated.View style={[styles.container, { backgroundColor: colors.surface, opacity: fadeAnim }]}>
                <Text style={[styles.title, { color: colors.textSecondary }]}>UPDATE STATUS</Text>
                <View style={styles.grid}>
                    {STATUS_OPTIONS.map((opt) => (
                        <Pressable
                            key={opt.id}
                            style={[
                                styles.btn, 
                                { backgroundColor: currentStatus === opt.id ? opt.color : 'rgba(128,128,128,0.1)' },
                                currentStatus === opt.id && { borderWidth: 2, borderColor: colors.text }
                            ]}
                            onPress={() => {
                                onUpdateStatus(currentStatus === opt.id ? 'NORMAL' : opt.id);
                                setExpanded(false); // Auto close after selection
                            }}
                        >
                            <opt.icon size={24} color={currentStatus === opt.id ? '#FFF' : colors.text} />
                            <Text style={[
                                styles.label, 
                                { color: currentStatus === opt.id ? '#FFF' : colors.text }
                            ]}>{opt.label}</Text>
                        </Pressable>
                    ))}
                </View>
            </Animated.View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        padding: 15,
        borderRadius: 20,
        width: 160, 
        elevation: 5,
        shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 3.84,
    },
    fab: {
        width: 50, height: 50, borderRadius: 25,
        alignItems: 'center', justifyContent: 'center',
        elevation: 5, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 3.84,
    },
    fabLabel: { fontSize: 8, fontWeight: 'bold', marginTop: 2 },
    title: { fontSize: 10, fontWeight: 'bold', marginBottom: 10, textAlign: 'center' },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
    btn: {
        width: 60, height: 60,
        borderRadius: 12,
        alignItems: 'center', justifyContent: 'center',
        gap: 4
    },
    label: { fontSize: 9, fontWeight: '600' }
});
