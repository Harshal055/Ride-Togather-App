import React from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Bell, X, ArrowRight } from 'lucide-react-native';
import { useTheme } from '../context/ThemeContext';
import { useNotifications } from '../context/NotificationContext';

type Props = {
    onPressViewAll?: () => void;
};

export default function InAppNotificationBanner({ onPressViewAll }: Props) {
    const { colors } = useTheme();
    const { inAppBanner, markNotificationsRead, dismissInAppBanner } = useNotifications();
    const [visible, setVisible] = React.useState(false);
    const slideAnim = React.useRef(new Animated.Value(-80)).current;
    const lastBannerIdRef = React.useRef<string | null>(null);

    const styles = React.useMemo(() => createStyles(colors), [colors]);

    React.useEffect(() => {
        const nextBannerId = inAppBanner?.id || null;
        if (!inAppBanner || nextBannerId === lastBannerIdRef.current) {
            return;
        }

        lastBannerIdRef.current = nextBannerId;
        setVisible(true);
        Animated.spring(slideAnim, {
            toValue: 0,
            useNativeDriver: true,
            tension: 70,
            friction: 10,
        }).start();

        const timer = setTimeout(() => {
            setVisible(false);
            dismissInAppBanner();
            markNotificationsRead();
        }, 5000);

        return () => clearTimeout(timer);
    }, [inAppBanner, slideAnim, markNotificationsRead, dismissInAppBanner]);

    const handleClose = () => {
        setVisible(false);
        dismissInAppBanner();
        markNotificationsRead();
    };

    if (!visible || !inAppBanner) return null;

    const title = inAppBanner.title || 'Notification';
    const body = inAppBanner.body || 'You have a new update.';

    return (
        <Animated.View style={[styles.container, { transform: [{ translateY: slideAnim }] }]}>
            <Pressable style={styles.card} onPress={onPressViewAll || handleClose}>
                <View style={styles.iconWrap}>
                    <Bell size={18} color={colors.primary} />
                </View>
                <View style={styles.content}>
                    <Text style={styles.title} numberOfLines={1}>{title}</Text>
                    <Text style={styles.body} numberOfLines={2}>{body}</Text>
                </View>
                {onPressViewAll ? (
                    <View style={styles.actionWrap}>
                        <ArrowRight size={16} color={colors.primary} />
                    </View>
                ) : (
                    <Pressable onPress={handleClose} hitSlop={10} style={styles.actionWrap}>
                        <X size={16} color={colors.textSecondary} />
                    </Pressable>
                )}
            </Pressable>
        </Animated.View>
    );
}

const createStyles = (colors: any) => StyleSheet.create({
    container: {
        position: 'absolute',
        top: 54,
        left: 16,
        right: 16,
        zIndex: 999,
        elevation: 999,
    },
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: 18,
        padding: 14,
        gap: 12,
        shadowColor: '#000',
        shadowOpacity: 0.18,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 8 },
    },
    iconWrap: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.surfaceVariant,
    },
    content: {
        flex: 1,
    },
    title: {
        color: colors.text,
        fontSize: 14,
        fontWeight: '900',
        marginBottom: 2,
    },
    body: {
        color: colors.textSecondary,
        fontSize: 12,
        lineHeight: 17,
    },
    actionWrap: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingLeft: 4,
    },
});
