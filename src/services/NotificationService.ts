import * as Device from 'expo-device';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

// Configure notification handler
Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
    }),
});

export const schedulePushNotification = async (title: string, body: string, data = {}) => {
    try {
        await Notifications.scheduleNotificationAsync({
            content: {
                title,
                body,
                data,
            },
            trigger: null, // null = immediate
        });
    } catch (error) {
        console.error("Error scheduling notification:", error);
    }
};

export const registerForPushNotificationsAsync = async () => {
    let token;

    if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('default', {
            name: 'default',
            importance: Notifications.AndroidImportance.MAX,
            vibrationPattern: [0, 250, 250, 250],
            lightColor: '#FF231F7C',
        });
    }

    if (Device.isDevice) {
        const { status: existingStatus } = await Notifications.getPermissionsAsync();
        let finalStatus = existingStatus;

        if (existingStatus !== 'granted') {
            const { status } = await Notifications.requestPermissionsAsync();
            finalStatus = status;
        }

        if (finalStatus !== 'granted') {
            console.log('Failed to get push token for push notification!');
            return null;
        }

        try {
            const projectId =
                process.env.EXPO_PUBLIC_EAS_PROJECT_ID ||
                Constants.easConfig?.projectId ||
                Constants.expoConfig?.extra?.eas?.projectId;

            if (!projectId) {
                throw new Error('Missing Expo projectId for push notifications');
            }

            token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
            console.log("Push Token:", token);
        } catch (e) {
            console.error("Error fetching push token", e);
            return null;
        }
    } else {
        console.log('Must use physical device for Push Notifications');
    }

    return token;
};
