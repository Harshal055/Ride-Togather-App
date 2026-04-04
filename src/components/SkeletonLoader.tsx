import React, { useEffect, useRef } from 'react';
import { Animated, ViewStyle } from 'react-native';
import { useTheme } from '../context/ThemeContext';

interface Props {
    width?: number | string;
    height?: number | string;
    borderRadius?: number;
    style?: ViewStyle;
}

export default function SkeletonLoader({ width, height, borderRadius = 8, style }: Props) {
    const { theme } = useTheme();
    const opacityAnim = useRef(new Animated.Value(0.3)).current;

    useEffect(() => {
        Animated.loop(
            Animated.sequence([
                Animated.timing(opacityAnim, {
                    toValue: 0.7,
                    duration: 800,
                    useNativeDriver: true
                }),
                Animated.timing(opacityAnim, {
                    toValue: 0.3,
                    duration: 800,
                    useNativeDriver: true
                })
            ])
        ).start();
    }, []);

    return (
        <Animated.View style={[
            {
                width: width as any,
                height: height as any,
                borderRadius,
                backgroundColor: theme === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
                opacity: opacityAnim
            },
            style
        ]} />
    );
}
