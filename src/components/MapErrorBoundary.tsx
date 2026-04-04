import React, { Component, ErrorInfo, ReactNode } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Logger } from '../services/LoggerService';
import { Telemetry } from '../services/TelemetryService';

type Props = {
    children: ReactNode;
    onReset?: () => void;
};

type State = {
    hasError: boolean;
    error: Error | null;
};

export default class MapErrorBoundary extends Component<Props, State> {
    constructor(props: Props) {
        super(props);
        this.state = { hasError: false, error: null };
    }

    static getDerivedStateFromError(error: Error): State {
        return { hasError: true, error };
    }

    componentDidCatch(error: Error, errorInfo: ErrorInfo) {
        Logger.error('[MapErrorBoundary] Crash captured', error, { componentStack: errorInfo.componentStack });
        Telemetry.trackEvent('map_error_boundary_triggered', {
            errorName: error.name,
            errorMessage: error.message,
        });
    }

    handleReset = () => {
        Telemetry.trackEvent('map_error_boundary_reset');
        this.setState({ hasError: false, error: null });
        this.props.onReset?.();
    };

    render() {
        if (this.state.hasError) {
            return (
                <View style={styles.container}>
                    <Text style={styles.icon}>🗺️</Text>
                    <Text style={styles.title}>Map Crashed</Text>
                    <Text style={styles.subtitle}>
                        Something went wrong with the map.{'\n'}Don't worry, your ride data is safe.
                    </Text>
                    <Pressable style={styles.button} onPress={this.handleReset}>
                        <Text style={styles.buttonText}>TRY AGAIN</Text>
                    </Pressable>
                    {this.state.error && (
                        <Text style={styles.errorDetail} numberOfLines={3}>
                            {this.state.error.message}
                        </Text>
                    )}
                </View>
            );
        }

        return this.props.children;
    }
}

const styles = StyleSheet.create({
    container: {
        flex: 1, backgroundColor: '#0A0A0A',
        justifyContent: 'center', alignItems: 'center', padding: 40,
    },
    icon: { fontSize: 60, marginBottom: 20 },
    title: {
        fontSize: 24, fontWeight: '900', color: '#fff', marginBottom: 10,
    },
    subtitle: {
        fontSize: 14, color: '#999', textAlign: 'center',
        lineHeight: 22, marginBottom: 30,
    },
    button: {
        backgroundColor: '#CCFF00', paddingVertical: 14, paddingHorizontal: 40,
        borderRadius: 16,
    },
    buttonText: {
        color: '#000', fontWeight: '900', fontSize: 14, letterSpacing: 1,
    },
    errorDetail: {
        marginTop: 20, color: '#555', fontSize: 11,
        textAlign: 'center', fontFamily: 'monospace',
    },
});
