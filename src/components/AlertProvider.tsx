import React, { useState } from 'react';
import CustomAlert from '../components/CustomAlert';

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

export function AlertProvider({ children }: { children: React.ReactNode }) {
    const [alertConfig, setAlertConfig] = useState<AlertConfig | null>(null);

    // Register callback with Alert utility
    React.useEffect(() => {
        const { Alert } = require('../utils/Alert');
        Alert._setCallback((config: AlertConfig) => {
            setAlertConfig(config);
        });
    }, []);

    const handleClose = () => {
        setAlertConfig(null);
    };

    return (
        <>
            {children}
            {alertConfig && (
                <CustomAlert
                    visible={!!alertConfig}
                    title={alertConfig.title}
                    message={alertConfig.message}
                    type={alertConfig.type}
                    buttons={alertConfig.buttons}
                    onClose={handleClose}
                />
            )}
        </>
    );
}
