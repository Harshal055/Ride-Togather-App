

 # Expo Notification System Technical Deep Dive

This document details the technical implementation of Push Notifications in the Rider Group App using `expo-notifications`.

## 1. Overview

The app uses `expo-notifications` to handle local and push notifications. This allows for:
-   **Local Notifications**: Triggered by the app itself (e.g., "Ride Started", "Hazard Alert").
-   **Push Notifications** (Future): Triggered by a backend server to specific devices.

---

## 2. Notification Flow

The lifecycle of a notification involves three main stages: **Registration**, **Scheduling/Triggering**, and **Handling**.

```mermaid
sequenceDiagram
    participant App
    participant ExpoServer as Expo Push Server
    participant OS as Android/iOS System
    participant User

    Note over App: 1. Registration
    App->>OS: Request Permissions
    OS-->>App: Granted
    App->>ExpoServer: Get ExpoPushToken
    ExpoServer-->>App: Returns "ExponentPushToken[...]"

    Note over App: 2. Scheduling (Local)
    App->>OS: Schedule Notification (Title, Body)
    OS-->>User: Show Notification Banner

    Note over App: 3. Handling
    User->>OS: Taps Notification
    OS->>App: Opens App / Fires Event
```

---

## 3. Code Walkthrough (`src/services/NotificationService.ts`)

### A. Configuration (The "Rules")

Before anything else, we tell the OS how to behave when a notification arrives *while the app is open*.

```typescript

Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowAlert: true,   // Show the banner/alert
        shouldPlaySound: true,   // Play the sound
        shouldSetBadge: false,   // Update app icon badge
        shouldShowBanner: true,  // (iOS) Show banner
        shouldShowList: true,    // (iOS) Show in notification center
    }),
});
```

### B. Registration (`registerForPushNotificationsAsync`)

This function must be called when the app starts (usually in `App.js` or `Home.tsx`).

1.  **Platform Check**: If Android, it sets up a **Notification Channel** (required for Android 8.0+). This defines the vibration pattern and light color.
2.  **Permissions**: Checks if the user has granted permission. If not, it asks `.requestPermissionsAsync()`.
3.  **Get Token**: Calls `.getExpoPushTokenAsync()`. This talks to Expo's servers and gets a unique ID for this specific device (e.g., `ExponentPushToken[AbC123...]`).
    *   *Note*: This token is what you would save to your database (`users/{userId}/pushToken`) if you wanted to send server-side notifications later.

### C. Triggering a Notification (`schedulePushNotification`)

This function actually shows the notification.

```typescript
export const schedulePushNotification = async (title: string, body: string, data = {}) => {
    await Notifications.scheduleNotificationAsync({
        content: {
            title,
            body,
            data, // Hidden, extra data (e.g., { rideId: '123' })
        },
        trigger: null, // null means "Show Immediately"
    });
};
```

---

## 4. How Binary Data Works (Context)

While not directly used in *sending* a simple text notification, binary data concepts apply if you were to send **Rich Notifications** (with images).

1.  **The Payload**: A notification is just a small JSON packet. It cannot contain a full image file (binary).
2.  **The URL**: To show an image in a notification, you send the **URL** of the image (stored in Firebase Storage) in the notification payload.
3.  **The OS**: The Android/iOS system receives the payload, sees the URL, downloads the binary image data in the background, and then displays it in the notification banner.

## 5. Implementation Status

-   [x] **Local Notifications**: Implemented. The app can trigger alerts for Hazards and Ride Updates locally.
-   [ ] **Remote Push**: Partially setup. We generate the token, but we are not yet saving it to Firestore or using a backend to send remote pushes to other users.

## 6. Release Checklist

Before shipping a notification or location change, verify:

-   Android permissions are present in both `app.json` and the generated manifest.
-   Push token registration works on a physical device and saves to Firestore for the active user only.
-   Notification unread state persists after app restart and logout/login.
-   Background location can be enabled and disabled from Settings without leaving stale task registrations.
-   The web admin app can still send test notifications for super admins only.
-   The live map still renders active rider locations from Firestore after schema changes.
-   A release build passes TypeScript, lint, and Firebase rules deployment.

## 7. Hardening Notes

-   Prefer environment variables for Firebase config in both apps.
-   Avoid storing hardcoded service credentials in the repository.
-   Keep the Android location permission prompt copy clear about why background tracking is needed.
-   If notification permissions are denied, direct the user to system settings instead of silently failing.
