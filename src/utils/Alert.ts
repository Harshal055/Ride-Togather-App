import { Alert as RNAlert } from 'react-native';

// Store for custom alert state
let alertCallback: ((config: AlertConfig) => void) | null = null;

type AlertConfig = {
    title: string;
    message: string;
    type?: 'success' | 'error' | 'warning' | 'info';
    buttons?: Array<{
        text: string;
        onPress?: () => void;
        style?: 'default' | 'cancel' | 'destructive';
    }>;
};

export const Alert = {
    /**
     * Show a custom alert
     */
    alert: (
        title: string,
        message?: string,
        buttons?: Array<{
            text: string;
            onPress?: () => void;
            style?: 'default' | 'cancel' | 'destructive';
        }>,
        type?: 'success' | 'error' | 'warning' | 'info'
    ) => {
        if (alertCallback) {
            alertCallback({
                title,
                message: message || '',
                type: type || 'info',
                buttons: buttons || [{ text: 'OK', style: 'default' }],
            });
        } else {
            // Fallback to native alert
            RNAlert.alert(title, message, buttons || [{ text: 'OK' }]);
        }
    },

    /**
     * Show success alert
     */
    success: (title: string, message?: string, onPress?: () => void) => {
        Alert.alert(title, message, [{ text: 'OK', onPress, style: 'default' }], 'success');
    },

    /**
     * Show error alert
     */
    error: (title: string, message?: string, onPress?: () => void) => {
        Alert.alert(title, message, [{ text: 'OK', onPress, style: 'default' }], 'error');
    },

    /**
     * Show warning alert
     */
    warning: (title: string, message?: string, onPress?: () => void) => {
        Alert.alert(title, message, [{ text: 'OK', onPress, style: 'default' }], 'warning');
    },

    /**
     * Show info alert
     */
    info: (title: string, message?: string, onPress?: () => void) => {
        Alert.alert(title, message, [{ text: 'OK', onPress, style: 'default' }], 'info');
    },

    /**
     * Register the alert callback (called by AlertProvider)
     */
    _setCallback: (callback: (config: AlertConfig) => void) => {
        alertCallback = callback;
    },
};
