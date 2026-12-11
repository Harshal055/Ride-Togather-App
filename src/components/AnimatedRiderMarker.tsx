import React, { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
// @ts-ignore
import { Marker, AnimatedRegion } from 'react-native-maps';
import RiderMarker from './RiderMarker';

interface AnimatedRiderMarkerProps {
    rider: any;
    colors: any;
    rideStatus?: string;
    memberRoute?: any;
}

const AnimatedRiderMarker = ({ rider, colors, rideStatus, memberRoute }: AnimatedRiderMarkerProps) => {
    const coordinate = useRef(
        new AnimatedRegion({
            latitude: rider.latitude,
            longitude: rider.longitude,
            latitudeDelta: 0,
            longitudeDelta: 0,
        })
    ).current;

    useEffect(() => {
        coordinate.timing({
            latitude: rider.latitude,
            longitude: rider.longitude,
            duration: 1000,
            useNativeDriver: false,
        } as any).start();
    }, [rider.latitude, rider.longitude]);

    return (
        <Marker.Animated
            coordinate={coordinate as any}
            rotation={rider.heading}
            anchor={{ x: 0.5, y: 0.5 }}
            tracksViewChanges={false} // Optimization: Prevent constant re-rasterization
        >
            <RiderMarker rider={rider} colors={colors} />
        </Marker.Animated>
    );
};

export default React.memo(AnimatedRiderMarker, (prev, next) => {
    return (
        prev.rider.latitude === next.rider.latitude &&
        prev.rider.longitude === next.rider.longitude &&
        prev.rider.heading === next.rider.heading &&
        prev.rider.status === next.rider.status &&
        prev.rider.batteryLevel === next.rider.batteryLevel &&
        prev.rideStatus === next.rideStatus &&
        prev.colors.primary === next.colors.primary
    );
});
