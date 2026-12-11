import { View, Text } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Map, Users, Settings as SettingsIcon, Home as HomeIcon, Trophy, Activity } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../context/ThemeContext';

// Screens
import Dashboard from '../screen/Dashboard';
import Settings from '../screen/Settings';
import Groups from '../screen/Groups';
import MapScreen from '../screen/Home';
import Leaderboard from '../screen/Leaderboard';
import TripRankScreen from '../screen/TripRankScreen';
import MapErrorBoundary from '../components/MapErrorBoundary';

const Tab = createBottomTabNavigator();

export default function MainTabs() {
    const { colors, theme } = useTheme();
    const insets = useSafeAreaInsets();

    const tabBarBottom = Math.max(12, insets.bottom + 8);

    return (
        <Tab.Navigator
            screenOptions={{
                headerShown: false,
                tabBarStyle: {
                    position: 'absolute',
                    bottom: tabBarBottom,
                    left: 20,
                    right: 20,
                    elevation: 10,
                    backgroundColor: 'transparent',
                    borderRadius: 25,
                    height: 70,
                    borderTopWidth: 0,
                    shadowColor: "#000",
                    shadowOffset: { width: 0, height: 10 },
                    shadowOpacity: 0.25,
                    shadowRadius: 10,
                    paddingBottom: 6,
                },
                tabBarBackground: () => (
                    <LinearGradient
                        colors={theme === 'dark' ? ['rgba(40,40,40,0.9)', 'rgba(20,20,20,0.95)'] : ['rgba(255,255,255,0.9)', 'rgba(240,240,240,0.95)']}
                        style={{ flex: 1, borderRadius: 25, borderWidth: 1, borderColor: theme === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.05)' }}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                    />
                ),
                tabBarShowLabel: false,
                tabBarActiveTintColor: colors.primary,
                tabBarInactiveTintColor: colors.textSecondary,
                tabBarItemStyle: {
                    borderRadius: 25,
                    margin: 5
                }
            }}
        >
            <Tab.Screen 
                name="Map"
                children={(props: any) => (
                    <MapErrorBoundary onReset={() => props.navigation.navigate('Home')}>
                        <MapScreen {...props} />
                    </MapErrorBoundary>
                )}
                options={{
                    tabBarIcon: ({ color, size, focused }) => (
                        <View style={{ alignItems: 'center', justifyContent: 'center', top: 5 }}>
                            <Map size={24} color={color} strokeWidth={focused ? 3 : 2} />
                            {focused && <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: color, marginTop: 4 }} />}
                        </View>
                    )
                }}
            />
             <Tab.Screen 
                name="Home" 
                component={Dashboard}
                options={{
                    tabBarIcon: ({ color, size, focused }) => (
                         <View style={{ alignItems: 'center', justifyContent: 'center', top: 5 }}>
                            <HomeIcon size={24} color={color} strokeWidth={focused ? 3 : 2} />
                            {focused && <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: color, marginTop: 4 }} />}
                        </View>
                    )
                }}
            />
            <Tab.Screen 
                name="Groups" 
                component={Groups}
                options={{
                    tabBarIcon: ({ color, size, focused }) => (
                         <View style={{ alignItems: 'center', justifyContent: 'center', top: 5 }}>
                            <Users size={24} color={color} strokeWidth={focused ? 3 : 2} />
                            {focused && <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: color, marginTop: 4 }} />}
                        </View>
                    )
                }}
            />
            <Tab.Screen 
                name="TripRank" 
                component={TripRankScreen}
                options={{
                    tabBarIcon: ({ color, size, focused }) => (
                         <View style={{ alignItems: 'center', justifyContent: 'center', top: 5 }}>
                            <Activity size={24} color={color} strokeWidth={focused ? 3 : 2} />
                            {focused && <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: color, marginTop: 4 }} />}
                        </View>
                    )
                }}
            />
            <Tab.Screen 
                name="Rank" 
                component={Leaderboard}
                options={{
                    tabBarIcon: ({ color, size, focused }) => (
                         <View style={{ alignItems: 'center', justifyContent: 'center', top: 5 }}>
                            <Trophy size={24} color={color} strokeWidth={focused ? 3 : 2} />
                            {focused && <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: color, marginTop: 4 }} />}
                        </View>
                    )
                }}
            />
            <Tab.Screen 
                name="Settings" 
                component={Settings}
                options={{
                    tabBarIcon: ({ color, size, focused }) => (
                         <View style={{ alignItems: 'center', justifyContent: 'center', top: 5 }}>
                            <SettingsIcon size={24} color={color} strokeWidth={focused ? 3 : 2} />
                             {focused && <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: color, marginTop: 4 }} />}
                        </View>
                    )
                }}
            />
        </Tab.Navigator>
    );
}
