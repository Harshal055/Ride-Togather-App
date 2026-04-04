import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { TriangleAlert } from 'lucide-react-native';

type HazardType = 'POLICE' | 'ACCIDENT' | 'HAZARD';

type HazardReportMenuProps = {
    visible: boolean;
    onReport: (type: HazardType) => void;
    onClose: () => void;
};

export default function HazardReportMenu({ visible, onReport, onClose }: HazardReportMenuProps) {
    if (!visible) return null;

    return (
        <View style={styles.overlay}>
            <Text style={styles.title}>REPORT HAZARD</Text>
            <View style={styles.grid}>
                <TouchableOpacity style={[styles.item, {backgroundColor: '#0047AB'}]} onPress={() => onReport('POLICE')}>
                    <TriangleAlert size={32} color="white" />
                    <Text style={styles.label}>POLICE</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.item, {backgroundColor: '#D32F2F'}]} onPress={() => onReport('ACCIDENT')}>
                    <TriangleAlert size={32} color="white" />
                    <Text style={styles.label}>CRASH</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.item, {backgroundColor: '#FFA000'}]} onPress={() => onReport('HAZARD')}>
                    <TriangleAlert size={32} color="black" />
                    <Text style={styles.label}>HAZARD</Text>
                </TouchableOpacity>
            </View>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
                <Text style={{color: 'white', fontWeight: 'bold'}}>CANCEL</Text>
            </TouchableOpacity>
        </View>
    );
}

const styles = StyleSheet.create({
    overlay: {
        position: 'absolute', bottom: 0, left: 0, right: 0,
        backgroundColor: 'rgba(0,0,0,0.9)', padding: 30,
        borderTopLeftRadius: 24, borderTopRightRadius: 24,
        alignItems: 'center', zIndex: 200
    },
    title: { color: 'white', fontSize: 24, fontWeight: '900', marginBottom: 30 },
    grid: { flexDirection: 'row', gap: 20, marginBottom: 30 },
    item: {
        width: 80, height: 80, borderRadius: 40,
        alignItems: 'center', justifyContent: 'center', gap: 5
    },
    label: { color: 'white', fontSize: 10, fontWeight: 'bold' },
    cancelBtn: {
        padding: 15, width: '100%', alignItems: 'center',
        backgroundColor: '#333', borderRadius: 12
    },
});
