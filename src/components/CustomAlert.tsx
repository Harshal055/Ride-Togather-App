import React from 'react';
import { View, Text, StyleSheet, Modal, Pressable, Dimensions, Animated } from 'react-native';
import { CheckCircle, XCircle, AlertCircle, Info } from 'lucide-react-native';
import { useTheme } from '../context/ThemeContext';

type AlertType = 'success' | 'error' | 'warning' | 'info';

type ButtonConfig = {
    text: string;
    onPress?: () => void;
    style?: 'default' | 'cancel' | 'destructive';
};

type Props = {
    visible: boolean;
    title: string;
    message: string;
    type?: AlertType;
    buttons?: ButtonConfig[];
    onClose: () => void;
};

export default function CustomAlert({ visible, title, message, type = 'info', buttons = [], onClose }: Props) {
    const { theme, colors } = useTheme();
    const scaleAnim = React.useRef(new Animated.Value(0)).current;
    
    const styles = React.useMemo(() => createStyles(colors), [colors]);

    React.useEffect(() => {
        if (visible) {
            Animated.spring(scaleAnim, {
                toValue: 1,
                tension: 50,
                friction: 7,
                useNativeDriver: true,
            }).start();
        } else {
            scaleAnim.setValue(0);
        }
    }, [visible]);

    if (!visible) return null;

    // Default button if none provided
    const actions = buttons.length > 0 ? buttons : [{ text: 'OK', onPress: onClose, style: 'default' }];

    // Get icon and color based on type
    const getTypeConfig = () => {
        switch (type) {
            case 'success':
                return { Icon: CheckCircle, color: colors.success };
            case 'error':
                return { Icon: XCircle, color: colors.error };
            case 'warning':
                return { Icon: AlertCircle, color: '#FFA500' };
            default:
                return { Icon: Info, color: colors.primary };
        }
    };

    const { Icon, color } = getTypeConfig();

    return (
        <Modal
            transparent={true}
            visible={visible}
            animationType="fade"
            onRequestClose={onClose}
        >
            <Pressable style={styles.overlay} onPress={onClose}>
                <Animated.View 
                    style={[
                        styles.alertBox,
                        { transform: [{ scale: scaleAnim }] }
                    ]}
                    onStartShouldSetResponder={() => true}
                >
                    <View style={[styles.iconCircle, { backgroundColor: color + '20', borderColor: color }]}>
                        <Icon size={28} color={color} />
                    </View>

                    {/* Title */}
                    <Text style={styles.title}>{title}</Text>
                    
                    {/* Message */}
                    <Text style={styles.message}>{message}</Text>
                    
                    {/* Buttons */}
                    <View style={styles.buttonRow}>
                        {actions.map((btn, index) => (
                            <Pressable 
                                key={index}
                                style={({ pressed }) => [
                                    styles.button, 
                                    btn.style === 'cancel' && styles.btnCancel,
                                    btn.style === 'destructive' && styles.btnDestructive,
                                    index > 0 && { marginLeft: 10 },
                                    pressed && { opacity: 0.7, transform: [{ scale: 0.98 }] }
                                ]}
                                onPress={() => {
                                    if (btn.onPress) btn.onPress();
                                    onClose(); // Always close after press
                                }}
                            >
                                <Text style={[
                                    styles.btnText, 
                                    btn.style === 'cancel' && styles.textCancel,
                                    btn.style === 'destructive' && styles.textDestructive
                                ]}>
                                    {btn.text}
                                </Text>
                            </Pressable>
                        ))}
                    </View>
                </Animated.View>
            </Pressable>
        </Modal>
    );
}

const createStyles = (colors: any) => StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.85)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    alertBox: {
        backgroundColor: colors.surface,
        width: Dimensions.get('window').width * 0.8,
        maxWidth: 340,
        borderRadius: 24,
        padding: 24,
        borderWidth: 1,
        borderColor: colors.border,
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.2,
        shadowRadius: 20,
        elevation: 10,
        alignItems: 'center',
    },
    iconCircle: {
        width: 60,
        height: 60,
        borderRadius: 30,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 16,
        borderWidth: 2,
    },
    title: {
        fontSize: 20,
        fontWeight: '900',
        color: colors.text,
        marginBottom: 8,
        textAlign: 'center',
        letterSpacing: 0.5,
    },
    message: {
        fontSize: 14,
        color: colors.textSecondary,
        lineHeight: 20,
        marginBottom: 20,
        textAlign: 'center',
    },
    buttonRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        width: '100%',
        gap: 12,
    },
    button: {
        flex: 1,
        backgroundColor: colors.primary,
        paddingVertical: 12,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
        elevation: 3,
    },
    btnCancel: {
        backgroundColor: colors.surfaceVariant,
        shadowColor: '#000',
    },
    btnDestructive: {
        backgroundColor: colors.error,
        shadowColor: colors.error,
    },
    btnText: {
        color: colors.background,
        fontSize: 14,
        fontWeight: '900',
        letterSpacing: 0.5,
    },
    textCancel: {
        color: colors.text
    },
    textDestructive: {
        color: '#fff'
    }
});
