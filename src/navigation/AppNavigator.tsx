import React from 'react';
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { NavigationContainer, DarkTheme, useNavigationContainerRef } from "@react-navigation/native";
import { useAuth } from '../context/AuthContext';
import { View, ActivityIndicator, Text, StyleSheet } from 'react-native';
import { useSettings } from '../context/SettingsContext';
import { Region } from '../services/RegionService';

// Screens
import Login from "../screen/Login";
import SignUp from "../screen/SignUp";
import ForgotPassword from "../screen/ForgotPassword";
import Home from "../screen/Home";
import MapErrorBoundary from "../components/MapErrorBoundary";
import CreateRide from "../screen/CreateRide";
import JoinRide from "../screen/JoinRide";
import ScanRide from "../screen/ScanRide";
import LocationPicker from "../screen/LocationPicker";
import RideChat from "../screen/RideChat";
import SOS from "../screen/SOS";
import RideHistory from "../screen/RideHistory";
import RideSummary from "../screen/RideSummary";
import Settings from "../screen/Settings";
import Profile from "../screen/Profile";
import PublicProfile from "../screen/PublicProfile";
import TripStatsScreen from "../screen/TripStatsScreen";
import TripSummaryCard from "../screen/TripSummaryCard";
import Onboarding from "../screen/Onboarding";


// Tab Navigator
import MainTabs from './MainTabs';
import FriendsScreen from '../screen/Friends';
import Notifications from '../screen/Notifications';
import InAppNotificationBanner from '../components/InAppNotificationBanner';

const Stack = createNativeStackNavigator();

export default function AppNavigator() {
  const { user, loading } = useAuth();
  const { maintenanceMode } = useSettings();
  const navigationRef = useNavigationContainerRef();

  if (loading) {
     return (
       <View style={{flex:1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#000'}}>
         <ActivityIndicator size="large" color="#CCFF00" />
       </View>
     );
  }

  // Region Blocking Check
  if (!Region.isCountryAllowed()) {
      return (
          <View style={styles.maintenanceContainer}>
              <View style={styles.iconContainer}>
                 <Text style={{fontSize: 50}}>🌍</Text>
              </View>
              <Text style={styles.maintenanceTitle}>Service Unavailable</Text>
              <Text style={styles.maintenanceText}>
                  Ride Together is not yet available in your region ({Region.getUserCountry() || 'Detecting...'}).
              </Text>
          </View>
      );
  }

  // Maintenance Mode Check
  if (maintenanceMode && user && user.role !== 'admin') {
      return (
          <View style={styles.maintenanceContainer}>
              <View style={styles.iconContainer}>
                 <Text style={{fontSize: 50}}>🔒</Text>
              </View>
              <Text style={styles.maintenanceTitle}>Maintenance Mode</Text>
              <Text style={styles.maintenanceText}>
                  We are currently performing scheduled maintenance. Please check back later.
              </Text>
          </View>
      );
  }

  // Admin Banner for Maintenance Mode
  const showMaintenanceBanner = maintenanceMode && user && user.role === 'admin';
  

  return (
    <View style={{flex: 1, backgroundColor: '#000'}}>
      {showMaintenanceBanner && (
        <View style={{ backgroundColor: '#FFD700', padding: 5, alignItems: 'center', paddingTop: 40 }}>
             <Text style={{ color: '#000', fontWeight: 'bold' }}>⚠️ Maintenance Mode is ACTIVE (Admin Bypass)</Text>
        </View>
      )}
      <InAppNotificationBanner onPressViewAll={() => navigationRef.isReady() && navigationRef.navigate('Notifications' as never)} />
      <NavigationContainer ref={navigationRef} theme={DarkTheme}>
        <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#000' } }}>
          {user ? (
            user.isOnboarded ? (
              // App Stack
              <>
                <Stack.Screen name="MainTabs" component={MainTabs} />
                <Stack.Screen name="MapScreen">
                  {(props: any) => (
                    <MapErrorBoundary onReset={() => props.navigation.goBack()}>
                      <Home {...props} />
                    </MapErrorBoundary>
                  )}
                </Stack.Screen> 
                
                <Stack.Screen name="CreateRide" component={CreateRide} />
                <Stack.Screen name="JoinRide" component={JoinRide} />
                <Stack.Screen name="ScanRide" component={ScanRide} />
                
                <Stack.Screen name="RideChat" component={RideChat} />
                <Stack.Screen name="SOS" component={SOS} />
    
                <Stack.Screen name="RideHistory" component={RideHistory} />
                <Stack.Screen name="RideSummary" component={RideSummary} />
    
                <Stack.Screen name="Settings" component={Settings} />
                <Stack.Screen name="Profile" component={Profile} /> 
                <Stack.Screen name="PublicProfile" component={PublicProfile} /> 
                <Stack.Screen name="TripStatsScreen" component={TripStatsScreen} /> 
                <Stack.Screen name="TripSummaryCard" component={TripSummaryCard} options={{ presentation: 'modal' }} />
    
                <Stack.Screen name="LocationPicker" component={LocationPicker} />
                <Stack.Screen name="Friends" component={FriendsScreen} />
                <Stack.Screen name="Notifications" component={Notifications} />
              </>
            ) : (
              // Onboarding Flow Stack
              <>
                <Stack.Screen name="Onboarding" component={Onboarding} />
              </>
            )
          ) : (
            // Auth Stack
            <>
              <Stack.Screen name="Login" component={Login} />
              <Stack.Screen name="SignUp" component={SignUp} />
              <Stack.Screen name="ForgotPassword" component={ForgotPassword} />
            </>
          )}
        </Stack.Navigator>
      </NavigationContainer>
    </View>
  );
}

const styles = StyleSheet.create({
    maintenanceContainer: {
        flex: 1,
        backgroundColor: '#000',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 40,
    },
    iconContainer: {
        marginBottom: 20,
        width: 100,
        height: 100,
        borderRadius: 50,
        backgroundColor: '#333',
        justifyContent: 'center',
        alignItems: 'center',
    },
    maintenanceTitle: {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#FFF',
        marginBottom: 10,
        textAlign: 'center',
    },
    maintenanceText: {
        fontSize: 16,
        color: '#CCC',
        textAlign: 'center',
        lineHeight: 24,
    }
});
