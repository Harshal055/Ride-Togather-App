import React, { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
// @ts-ignore
import { Marker } from 'react-native-maps';
import RiderMarker from './RiderMarker';

interface AnimatedRiderMarkerProps {
    rider: any;
    colors: any;
    rideStatus?: string;
    memberRoute?: any;
}

const AnimatedRiderMarker = ({ rider, colors, rideStatus, memberRoute }: AnimatedRiderMarkerProps) => {
    // If not in progress, don't use AnimatedRegion to save performance (WAITING state)
    // Actually, AnimatedRegion is fine, but standard Marker is better if they aren't moving fast.

    // Fallback: If map libraries or configurations are missing, or we just want standard behaviour
    return (
        <Marker
            coordinate={{ latitude: rider.latitude, longitude: rider.longitude }}
            rotation={rider.heading}
            anchor={{ x: 0.5, y: 0.5 }}
            tracksViewChanges={false} // Optimization: Prevent constant re-rasterization
        >
            <RiderMarker rider={rider} colors={colors} />
        </Marker>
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
