import { Platform, View, Text } from 'react-native';
import React from 'react';

// Re-export react-native-maps components safely to avoid Web crashes.
// react-native-maps does not formally support react-native-web without overrides, 
// and throws codegenNativeComponent errors.

const mapsApiKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
const hasValidMapsKey = Boolean(
    mapsApiKey &&
    mapsApiKey !== 'EXPO_PUBLIC_GOOGLE_MAPS_API_KEY_PLACEHOLDER' &&
    !mapsApiKey.includes('your_google_maps_api_key')
);

let MapView: any;
let Marker: any;
let Polyline: any;
let PROVIDER_GOOGLE: any;

if (Platform.OS === 'web' || !hasValidMapsKey) {
    // ---------------- Web Mock ---------------- //
    MapView = ({ children, style }: any) => React.createElement(
        View,
        { style: [style, { backgroundColor: '#e0e0e0', alignItems: 'center', justifyContent: 'center', minHeight: 200 }] },
        React.createElement(Text, { style: { color: '#666', fontWeight: 'bold', textAlign: 'center', padding: 12 } }, hasValidMapsKey ? 'Map is disabled on Web' : 'Map disabled: missing Google Maps API key'),
        children
    );
    Marker = () => null;
    Polyline = () => null;
    PROVIDER_GOOGLE = 'google';
} else {
    // --------------- Native ---------------- //
    MapView = require('react-native-maps/src/MapView').default;
    Marker = require('react-native-maps/src/MapMarker').default;
    Polyline = require('react-native-maps/src/MapPolyline').default;
    PROVIDER_GOOGLE = require('react-native-maps/src/ProviderConstants').PROVIDER_GOOGLE;
}

export type { Region } from 'react-native-maps';
export { Marker, Polyline, PROVIDER_GOOGLE };
export default MapView;
