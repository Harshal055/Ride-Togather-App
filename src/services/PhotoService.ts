import { db, storage } from '../firebase/firebaseConfig';
import firebase from 'firebase/compat/app';

export interface RidePhoto {
    id: string;
    url: string;
    userId: string;
    timestamp: number;
    location?: {
        latitude: number;
        longitude: number;
    };
}

/**
 * Uploads a photo to Firebase Storage and adds a reference to Firestore.
 * @param rideId The ID of the ride
 * @param userId The ID of the user uploading the photo
 * @param uri The local URI of the image
 * @param location Optional location where the photo was taken
 */
export const uploadRidePhoto = async (
    rideId: string,
    userId: string,
    uri: string,
    location?: { latitude: number; longitude: number }
): Promise<void> => {
    try {
        const response = await fetch(uri);
        const blob = await response.blob();
        const timestamp = Date.now();
        const filename = `${rideId}/${timestamp}_${userId}.jpg`;
        const ref = storage.ref().child(`ride_photos/${filename}`);

        // Upload to Storage
        await ref.put(blob);
        const url = await ref.getDownloadURL();

        // Add to Firestore
        await db.collection('rides').doc(rideId).collection('photos').add({
            url,
            userId,
            timestamp: firebase.firestore.FieldValue.serverTimestamp(),
            location: location || null
        });

    } catch (error) {
        console.error("Error uploading photo:", error);
        throw error;
    }
};

/**
 * Subscribes to the photo feed for a specific ride.
 */
export const subscribeToRidePhotos = (rideId: string, onUpdate: (photos: RidePhoto[]) => void) => {
    return db.collection('rides').doc(rideId).collection('photos')
        .orderBy('timestamp', 'desc')
        .onSnapshot((snapshot) => {
            const photos = snapshot.docs.map(doc => {
                const data = doc.data();
                return {
                    id: doc.id,
                    url: data.url,
                    userId: data.userId,
                    // Handle Firestore Timestamp vs number
                    timestamp: data.timestamp?.toMillis ? data.timestamp.toMillis() : Date.now(),
                    location: data.location
                };
            }) as RidePhoto[];
            onUpdate(photos);
        });
};
