import React from 'react';
import { View, Text, StyleSheet, Modal, Pressable, ScrollView, Platform } from 'react-native';
import { X } from 'lucide-react-native';
import { useTheme } from '../context/ThemeContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';

interface TermsModalProps {
    visible: boolean;
    onClose: () => void;
    onAccept?: () => void;
    acceptLabel?: string;
}

export const TermsModal = ({ visible, onClose, onAccept, acceptLabel }: TermsModalProps) => {
    const { colors, theme } = useTheme();
    const insets = useSafeAreaInsets();
    
    // Create styles with theme
    const styles = React.useMemo(() => createStyles(colors), [colors]);

    return (
        <Modal
            visible={visible}
            animationType="slide"
            transparent={true}
            onRequestClose={onClose}
        >
            <View style={styles.modalOverlay}>
                <View style={[styles.modalContent, { marginTop: insets.top + 20, marginBottom: insets.bottom + 20 }]}>
                    
                    {/* Header */}
                    <View style={styles.header}>
                        <Text style={styles.headerTitle}>Terms & Conditions</Text>
                        <Pressable onPress={onClose} style={styles.closeBtn}>
                            <X size={24} color={colors.text} />
                        </Pressable>
                    </View>

                    {/* Scrollable Content */}
                    <ScrollView 
                        style={styles.scrollContainer}
                        contentContainerStyle={styles.scrollContent}
                        showsVerticalScrollIndicator={false}
                    >
                        <Text style={styles.sectionTitle}>1. Introduction</Text>
                        <Text style={styles.text}>
                            Welcome to MotoTrack ("we", "our", "us"). By accessing or using our mobile application, you agree to be bound by these Terms and Conditions ("Terms"). If you do not agree to these Terms, please do not use our Services.
                        </Text>

                        <Text style={styles.sectionTitle}>2. Use of Services</Text>
                        <Text style={styles.text}>
                            You must be at least 18 years old to use our Services. You agree to use the App only for lawful purposes and in accordance with these Terms.
                        </Text>
                        
                        <Text style={styles.sectionTitle}>3. User Accounts</Text>
                        <Text style={styles.text}>
                            To access certain features, you may be required to create an account. You are responsible for maintaining the confidentiality of your account credentials and for all activities that occur under your account.
                        </Text>

                        <Text style={styles.sectionTitle}>4. Location Data</Text>
                        <Text style={styles.text}>
                            Our App collects and uses location data to provide core functionality, such as real-time tracking during rides. By using the App, you consent to the collection and use of your location data as described in our Privacy Policy.
                        </Text>

                         <Text style={styles.sectionTitle}>5. Safety Disclaimer</Text>
                        <Text style={styles.text}>
                            Riding motorcycles involves inherent risks. You acknowledge that you use this App at your own risk. We are not responsible for any accidents, injuries, or damages that may occur while using the App. Always prioritize safety and obey traffic laws.
                        </Text>

                        <Text style={styles.sectionTitle}>6. Privacy Policy</Text>
                        <Text style={styles.text}>
                            Your privacy is important to us. Please review our Privacy Policy to understand how we collect, use, and protect your information.
                        </Text>
                        
                        <Text style={styles.sectionTitle}>7. Changes to Terms</Text>
                        <Text style={styles.text}>
                            We reserve the right to modify these Terms at any time. We will notify you of any significant changes. Your continued use of the App after such changes constitutes your acceptance of the new Terms.
                        </Text>

                         <Text style={styles.sectionTitle}>8. Contact Us</Text>
                        <Text style={styles.text}>
                            If you have any questions about these Terms, please contact us at support@mototrack.app.
                        </Text>
                        
                        <View style={{height: 40}} /> 
                    </ScrollView>

                    {/* Footer Button */}
                    <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 20) }]}>
                        <Pressable style={styles.acceptBtn} onPress={() => {
                            if (onAccept) onAccept();
                            else onClose();
                        }}>
                            <LinearGradient
                                colors={[colors.primary, '#A3E635']}
                                style={StyleSheet.absoluteFill}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 1 }}
                            />
                            <Text style={styles.acceptBtnText}>{acceptLabel || 'I UNDERSTAND'}</Text>
                        </Pressable>
                    </View>
                </View>
            </View>
        </Modal>
    );
};

const createStyles = (colors: any) => StyleSheet.create({
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.85)',
        justifyContent: 'center',
        paddingHorizontal: 20
    },
    modalContent: {
        backgroundColor: colors.surface,
        borderRadius: 24,
        flex: 1,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: colors.border
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 20,
        borderBottomWidth: 1,
        borderBottomColor: colors.border
    },
    headerTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        color: colors.text
    },
    closeBtn: {
        padding: 8
    },
    scrollContainer: {
        flex: 1
    },
    scrollContent: {
        padding: 24
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: 'bold',
        color: colors.primary,
        marginBottom: 8,
        marginTop: 16
    },
    text: {
        fontSize: 14,
        color: colors.textSecondary,
        lineHeight: 22
    },
    footer: {
        padding: 20,
        borderTopWidth: 1,
        borderTopColor: colors.border,
        backgroundColor: colors.surface
    },
    acceptBtn: {
        height: 50,
        borderRadius: 25,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center'
    },
    acceptBtnText: {
        fontSize: 16,
        fontWeight: 'bold',
        color: '#000',
        letterSpacing: 1
    }
});
