import React, { createContext, useState, useEffect, useContext, useCallback, useMemo } from 'react';
import { auth, db } from '../firebase/firebaseConfig';
import {
    onAuthStateChanged,
    onIdTokenChanged,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    signOut,
    updateProfile,
    GoogleAuthProvider,
    signInWithCredential,
    User as FirebaseUser
} from 'firebase/auth';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Region } from '../services/RegionService';
import { Logger } from '../services/LoggerService';

const GOOGLE_LAST_EMAIL_KEY = 'google_last_email';
const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

interface User {
    id: string;
    email: string;
    username?: string;      // Unique username
    fullName?: string;      // Full name
    displayName?: string;   // Display name (can be same as fullName)
    photoURL?: string;
    role?: 'admin' | 'user'; // Access control
    bikeDetails?: {
        model?: string;
        plate?: string;
    };
    emergencyContact?: {
        name?: string;
        phone?: string;
    };
    stats?: {
        totalRides: number;
        totalDistance: number; // in km
        topSpeed: number; // in km/h
    };
    gender?: 'male' | 'female' | 'other';
}

interface AuthContextType {
    user: User | null;
    isSuperAdmin: boolean;
    loading: boolean;
    login: (emailOrUsername: string, pass: string) => Promise<void>;
    register: (email: string, pass: string, fullName: string, username: string) => Promise<void>;
    logout: () => Promise<void>;
    updateUserProfile: (data: Partial<User>) => Promise<void>;
    checkUsernameAvailable: (username: string) => Promise<boolean>;
    deleteAccount: (password: string) => Promise<void>;
    loginWithGoogle: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
    user: null,
    isSuperAdmin: false,
    loading: true,
    login: async () => { },
    register: async () => { },
    logout: async () => { },
    updateUserProfile: async () => { },
    checkUsernameAvailable: async () => true,
    deleteAccount: async () => { },
    loginWithGoogle: async () => { },
});

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
    const [user, setUser] = useState<User | null>(null);
    const [isSuperAdmin, setIsSuperAdmin] = useState(false);
    const [loading, setLoading] = useState(true);

    // Listen to Firebase auth state changes and token refreshes
    useEffect(() => {
        const unsubscribe = onIdTokenChanged(auth, async (firebaseUser: FirebaseUser | null) => {
            if (firebaseUser) {
                // IMMEDIATE: Set basic user info to unblock UI
                setUser(prev => ({
                    id: firebaseUser.uid,
                    email: firebaseUser.email || '',
                    displayName: firebaseUser.displayName || prev?.displayName || 'Loading...',
                    photoURL: firebaseUser.photoURL || '',
                    bikeDetails: prev?.bikeDetails || {},
                    emergencyContact: prev?.emergencyContact || {},
                    // Default role is user until fetched
                    role: prev?.role || 'user'
                }));
                // Unblock the loading screen immediately
                setLoading(false);

                // BACKGROUND: Fetch additional user data from Firestore
                try {
                    Logger.debug('Fetching user data for UID', { uid: firebaseUser.uid });
                    const userDoc = await db.collection('users').doc(firebaseUser.uid).get();
                    const adminDoc = await db.collection('admins').doc(firebaseUser.uid).get();
                    const userData = userDoc.data() || {};
                    const adminData = adminDoc.data() || {};
                    const superAdmin = Boolean(
                        userData?.superAdmin === true ||
                        userData?.role === 'super_admin' ||
                        userData?.role === 'superAdmin' ||
                        adminData?.isSuperAdmin ||
                        adminData?.role === 'superAdmin' ||
                        adminData?.role === 'super_admin' ||
                        adminData?.level === 'super'
                    );
                    setIsSuperAdmin(superAdmin);

                    if (userDoc.exists) {
                        setUser(prev => ({
                            ...prev!, // Safe assertion as we just set it above
                            username: userData?.username || '',
                            fullName: userData?.fullName || '',
                            displayName: userData?.displayName || prev?.displayName || '',
                            photoURL: userData?.photoURL || prev?.photoURL || '',
                            role: userData?.role || (adminDoc.exists ? 'admin' : 'user'),
                            gender: userData?.gender || 'male', // Default to male if not set
                            bikeDetails: userData?.bikeDetails || {},
                            emergencyContact: userData?.emergencyContact || {},
                            stats: userData?.stats || { totalRides: 0, totalDistance: 0, topSpeed: 0 },
                        }));
                    }
                } catch (e: any) {
                    Logger.error('Error fetching user data for UID', e, { uid: firebaseUser.uid });
                }
            } else {
                setUser(null);
                setIsSuperAdmin(false);
                setLoading(false);
            }
        });

        return () => unsubscribe();
    }, []);

    // Check if username is available
    const checkUsernameAvailable = useCallback(async (username: string): Promise<boolean> => {
        try {
            const usernameDoc = await db.collection('usernames').doc(username.toLowerCase()).get();
            return !usernameDoc.exists;
        } catch (e) {
            Logger.error('Error checking username', e, { username });
            throw e; // Propagate error instead of swallowing it
        }
    }, []);

    const login = useCallback(async (emailOrUsername: string, pass: string) => {
        setLoading(true);
        try {
            let email = emailOrUsername;

            // Check if input is username (no @ symbol)
            if (!emailOrUsername.includes('@')) {
                // Look up email by username
                const usernameDoc = await db.collection('usernames').doc(emailOrUsername.toLowerCase()).get();
                if (!usernameDoc.exists) {
                    throw new Error('Username not found');
                }
                email = usernameDoc.data()?.email;
            }

            await signInWithEmailAndPassword(auth, email, pass);

            // Trigger country detection on login to ensure region access
            await Region.detectCountry();

            // Safety: Listener should handle state, but if it lags, we unset loading here
        } catch (e: any) {
            setLoading(false);
            throw new Error(e.message || "Login failed");
        }
    }, []);

    const register = useCallback(async (email: string, pass: string, fullName: string, username: string) => {
        setLoading(true);
        const normalizedUsername = username.toLowerCase().trim();

        try {
            // First, create the Firebase Auth user
            const credential = await createUserWithEmailAndPassword(auth, email, pass);

            if (credential.user) {
                try {
                    // Use a transaction to atomically check and reserve the username
                    await db.runTransaction(async (transaction) => {
                        const usernameRef = db.collection('usernames').doc(normalizedUsername);
                        const usernameDoc = await transaction.get(usernameRef);

                        if (usernameDoc.exists) {
                            throw new Error('Username already taken');
                        }

                        // Reserve the username atomically
                        transaction.set(usernameRef, {
                            uid: credential.user.uid,
                            email: email,
                            createdAt: new Date().toISOString(),
                        });

                        // Create user document
                        const userRef = db.collection('users').doc(credential.user.uid);
                        transaction.set(userRef, {
                            email: email,
                            username: normalizedUsername,
                            fullName: fullName,
                            displayName: fullName,
                            createdAt: new Date().toISOString(),
                            gender: 'male',
                            bikeDetails: {},
                            emergencyContact: {},
                            stats: { totalRides: 0, totalDistance: 0, topSpeed: 0 },
                        });
                    });

                    // Update display name in Firebase Auth
                    await updateProfile(credential.user, { displayName: fullName });

                    // Trigger country detection on registration
                    await Region.detectCountry();

                    // OPTIMIZATION: Set user state immediately with all the data we just created
                    // This prevents waiting for the auth listener to fetch from Firestore
                    setUser({
                        id: credential.user.uid,
                        email: email,
                        username: normalizedUsername,
                        fullName: fullName,
                        displayName: fullName,
                        photoURL: '',
                        bikeDetails: {},
                        emergencyContact: {},
                        stats: { totalRides: 0, totalDistance: 0, topSpeed: 0 },
                    });
                    setLoading(false);

                } catch (transactionError: any) {
                    // If transaction fails (username taken), delete the created auth user
                    await credential.user.delete();
                    throw transactionError;
                }
            }
        } catch (e: any) {
            setLoading(false);
            throw new Error(e.message || "Registration failed");
        }
    }, []);

    const logout = useCallback(async () => {
        try {
            const preservedGoogleEmail = await AsyncStorage.getItem(GOOGLE_LAST_EMAIL_KEY);
            await signOut(auth);
            try {
                await GoogleSignin.signOut();
                await GoogleSignin.revokeAccess();
            } catch (googleError) {
                Logger.warn('Google sign-out cleanup failed', undefined, googleError);
            }
            await AsyncStorage.clear();
            if (preservedGoogleEmail) {
                await AsyncStorage.setItem(GOOGLE_LAST_EMAIL_KEY, preservedGoogleEmail);
            }
        } catch (e) {
            Logger.error('Logout error', e);
        }
    }, []);

    const updateUserProfile = useCallback(async (data: Partial<User>) => {
        if (!user) return;

        try {
            // If username is being updated, check availability and update username collection
            if (data.username && data.username !== user.username) {
                const isAvailable = await checkUsernameAvailable(data.username);
                if (!isAvailable) {
                    throw new Error('Username already taken');
                }

                // Remove old username reservation
                if (user.username) {
                    await db.collection('usernames').doc(user.username.toLowerCase()).delete();
                }

                // Add new username reservation
                await db.collection('usernames').doc(data.username.toLowerCase()).set({
                    uid: user.id,
                    email: user.email,
                });
            }

            // Update Firestore document
            await db.collection('users').doc(user.id).set(data, { merge: true });

            // Update Auth Profile if displayName/photoURL changed
            if (data.displayName || data.photoURL) {
                if (auth.currentUser) {
                    await updateProfile(auth.currentUser, {
                        displayName: data.displayName || auth.currentUser.displayName,
                        photoURL: data.photoURL || auth.currentUser.photoURL
                    });
                }
            }

            // Update local state
            setUser(prev => prev ? { ...prev, ...data } : null);
        } catch (e: any) {
            throw new Error(e.message || "Failed to update profile");
        }
    }, [user, checkUsernameAvailable]);

    // Delete account with password confirmation
    const deleteAccount = useCallback(async (password: string): Promise<void> => {
        if (!user || !auth.currentUser) throw new Error('No user logged in');

        try {
            // Re-authenticate user before deletion
            const { EmailAuthProvider, reauthenticateWithCredential } = await import('firebase/auth');
            const credential = EmailAuthProvider.credential(user.email, password);
            await reauthenticateWithCredential(auth.currentUser, credential);

            // Delete username reservation
            if (user.username) {
                await db.collection('usernames').doc(user.username.toLowerCase()).delete();
            }

            // Delete user document
            await db.collection('users').doc(user.id).delete();

            // Delete Firebase Auth user
            await auth.currentUser.delete();

            // Clear local storage
            await AsyncStorage.clear();

            setUser(null);
        } catch (e: any) {
            if (e.code === 'auth/wrong-password') {
                throw new Error('Incorrect password');
            }
            throw new Error(e.message || 'Failed to delete account');
        }
    }, [user]);

    const loginWithGoogle = useCallback(async () => {
        setLoading(true);
        try {
            // Configure Google Sign-In
            if (!GOOGLE_WEB_CLIENT_ID) {
                throw new Error('Missing Google web client ID');
            }
            GoogleSignin.configure({
                webClientId: GOOGLE_WEB_CLIENT_ID,
            });

            await GoogleSignin.hasPlayServices();
            let userInfo: any;
            try {
                // Reuse previous Google session to avoid showing account chooser every time.
                userInfo = await GoogleSignin.signInSilently();
                if (!userInfo?.data?.idToken) {
                    throw new Error('No ID token from silent sign-in');
                }
            } catch {
                const lastGoogleEmail = await AsyncStorage.getItem(GOOGLE_LAST_EMAIL_KEY);
                const signInOptions = lastGoogleEmail ? { loginHint: lastGoogleEmail } : undefined;
                userInfo = await GoogleSignin.signIn(signInOptions as any);
                if (!userInfo?.data?.idToken) {
                    throw new Error('No ID token from Google sign-in');
                }
            }
            const { idToken } = userInfo.data || {};

            if (!idToken) {
                throw new Error('No ID token found');
            }

            const credential = GoogleAuthProvider.credential(idToken);
            const userCredential = await signInWithCredential(auth, credential);

            if (userCredential.user.email) {
                await AsyncStorage.setItem(GOOGLE_LAST_EMAIL_KEY, userCredential.user.email);
            }

            // Create user document if it doesn't exist
            const userRef = db.collection('users').doc(userCredential.user.uid);
            const docSnap = await userRef.get();

            if (!docSnap.exists) {
                const email = userCredential.user.email || '';
                let baseName = email.split('@')[0];
                // Fallback if email is missing or too short
                if (!baseName || baseName.length < 3) {
                    baseName = `rider${Math.floor(Math.random() * 10000)}`;
                }
                // Clean special characters
                baseName = baseName.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase();

                const generatedUsername = `${baseName}${Math.floor(Math.random() * 1000)}`;

                // Ideally we should check username availability here, but for simplicity we assume random suffix helps
                await userRef.set({
                    email: email,
                    username: generatedUsername,
                    fullName: userCredential.user.displayName || 'Rider',
                    displayName: userCredential.user.displayName || 'Rider',
                    photoURL: userCredential.user.photoURL || '',
                    createdAt: new Date().toISOString(),
                    gender: 'male',
                    bikeDetails: {},
                    emergencyContact: {},
                    stats: { totalRides: 0, totalDistance: 0, topSpeed: 0 },
                    role: 'user'
                });

                // Also reserve username
                await db.collection('usernames').doc(generatedUsername.toLowerCase()).set({
                    uid: userCredential.user.uid,
                    email: email,
                    createdAt: new Date().toISOString(),
                });
            } else {
                // ACCOUNT MERGE: User exists, let's smart-fill missing details
                const userData = docSnap.data();
                const updates: any = {};

                if (!userData?.photoURL && userCredential.user.photoURL) {
                    updates.photoURL = userCredential.user.photoURL;
                }
                if (!userData?.displayName && userCredential.user.displayName) {
                    updates.displayName = userCredential.user.displayName;
                }

                if (Object.keys(updates).length > 0) {
                    Logger.info('Merging Google data into existing profile', updates);
                    await userRef.update(updates);
                }
            }

            await Region.detectCountry();

        } catch (error: any) {
            if (error.code === '12501') {
                // User cancelled the sign-in flow
                Logger.info('User cancelled Google Sign-In');
            } else {
                Logger.error('Google Sign-In Error', error);
                throw new Error(error.message || "Google Sign-In failed");
            }
        } finally {
            setLoading(false);
        }
    }, []);

    const contextValue = useMemo(() => ({
        user,
        isSuperAdmin,
        loading,
        login,
        register,
        logout,
        updateUserProfile,
        checkUsernameAvailable,
        deleteAccount,
        loginWithGoogle,
    }), [user, isSuperAdmin, loading, login, register, logout, updateUserProfile, checkUsernameAvailable, deleteAccount, loginWithGoogle]);

    return (
        <AuthContext.Provider value={contextValue}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => useContext(AuthContext);
