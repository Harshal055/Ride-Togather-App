# Ride Togather - Setup & Deployment Guide

This document outlines how to run the app locally, how to build an offline Android APK, and the required Firebase configuration (including rules) to ensure the app functions properly.

## 1. Running the App Locally

To start the development server for testing, follow these steps:

1. **Install Dependencies**
   Ensure you have all Node modules installed:
   ```powershell
   npm install
   ```

2. **Start the Expo Server**
   ```powershell
   npm start
   # or
   npx expo start
   ```

3. **Run on Android (Emulator or Connected Device)**
   ```powershell
   npx expo run:android
   ```

---

## 2. Building the Android APK (Offline)

You can generate a release APK entirely offline without using the EAS cloud by using the native Android Gradle wrapper.

1. **Navigate to the Android folder**
   ```powershell
   cd android
   ```

2. **Run the Gradle Build Command**
   ```powershell
   .\gradlew assembleRelease
   ```
   *(Note: If you are on Mac/Linux, use `./gradlew assembleRelease`)*

3. **Locate the APK**
   Once the build completes, your APK will be available at:
   `android\app\build\outputs\apk\release\app-release.apk`

---

## 3. Firebase Configuration & Rules

The app uses **Firebase Authentication**, **Cloud Firestore**, and **Firebase Storage**. Correct rules are essential so users can upload photos, track rides, and save their data.

### Required Rules Configuration
The required rules have already been set up in this repository:
- **`firestore.rules`**: Contains the rules for Firestore databases. Includes critical rules to allow users to write to `rides/{rideId}/history` (for live tracking) and `users/{userId}/tripHistory` (for saving end-of-ride statistics).
- **`storage.rules`**: Secures Firebase Storage. Ensures that only authenticated users can upload to the `ride_photos/` and `voiceDrops/` directories.
- **`firebase.json`**: Links both of these files so they can be deployed simultaneously.

### How to Deploy Firebase Rules
To make sure your live Firebase project uses these rules, you must deploy them from your terminal.

1. **Log in to your Firebase Account**
   You must authenticate the Firebase CLI with your Google account. Run this command and follow the instructions in your browser:
   ```powershell
   npx firebase login
   ```

2. **Deploy the Rules**
   Once logged in, deploy both the Firestore and Storage rules to your project:
   ```powershell
   npx firebase deploy --only firestore:rules,storage
   ```

> [!IMPORTANT]
> If you ever update the rules in `firestore.rules` or `storage.rules`, you must run the deploy command again for them to take effect on your live database.
