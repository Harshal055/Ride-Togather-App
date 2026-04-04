# Photo Module Technical Deep Dive

This document details the technical implementation of the Photo/Ride Memories feature, including the current **Creation (Upload)** flow and the **Delete** flow (which is currently not implemented but detailed below for implementation).

## 1. Overview and Data Model

The Photo Module allows users to associate photos with a specific Ride.

**Data Model (`RidePhoto`):**
```typescript
interface RidePhoto {
    id: string;          // Firestore Document ID
    url: string;         // Firebase Storage Download URL
    userId: string;      // ID of the user who uploaded it
    timestamp: number;   // Creation timestamp
    location?: {         // Optional location metadata
        latitude: number;
        longitude: number;
    };
}
```

---

## 2. Creation (Upload) Flow - *Implemented*

The upload process involves two distinct steps: uploading the binary file to **Firebase Storage** and saving the metadata to **Firestore**.

### Flow Diagrams

```mermaid
sequenceDiagram
    participant UI as RideGallery / User
    participant Service as PhotoService
    participant Storage as Firebase Storage
    participant DB as Firestore

    UI->>Service: uploadRidePhoto(rideId, userId, uri)
    Service->>Service: fetch(uri) -> blob
    Service->>Storage: ref.put(blob)
    Storage-->>Service: Success
    Service->>Storage: ref.getDownloadURL()
    Storage-->>Service: Returns imageURL
    Service->>DB: rides/{rideId}/photos.add({ url: imageURL, ... })
    DB-->>Service: Success
    Service-->>UI: resolve()
```

### Code Walkthrough (`src/services/PhotoService.ts`)

1.  **`uploadRidePhoto` function**:
    *   Takes `rideId`, `userId`, `uri` (local file path).
    *   **Step A**: Converts the local file URI to a Blob using `fetch(uri).blob()`.
    *   **Step B**: Creates a Storage Reference: `ride_photos/{rideId}/{timestamp}_{userId}.jpg`.
    *   **Step C**: Uploads the blob using `ref.put(blob)`.
    *   **Step D**: Retrieves the public URL using `ref.getDownloadURL()`.
    *   **Step E**: Writes a new document to `rides/{rideId}/photos` in Firestore with the URL and metadata.

---

## 3. Deletion Flow - *Not Implemented*

**Current Status:** The `PhotoService.ts` file **does not** currently have a function to delete photos, and `RideGallery.tsx` has no UI for deletion.

To implement this feature, you need to handle cleanup in **both** Storage and Firestore to avoid "ghost" files (files in storage with no database record) or broken links.

### Proposed Implementation Flow

```mermaid
sequenceDiagram
    participant UI as RideGallery
    participant Service as PhotoService
    participant Storage as Firebase Storage
    participant DB as Firestore

    UI->>UI: User taps "Delete"
    UI->>Service: deleteRidePhoto(rideId, photoId, photoUrl)
    
    par Parallel Deletion
        Service->>Storage: refFromURL(photoUrl).delete()
        Service->>DB: rides/{rideId}/photos/{photoId}.delete()
    end
    
    Storage-->>Service: Success
    DB-->>Service: Success
    Service-->>UI: resolve()
```

### Implementation Guide

To "fix" or add this feature, you need to add the following function to `src/services/PhotoService.ts`:

```typescript
/**
 * Deletes a photo from both Firestore and Firebase Storage.
 */
export const deleteRidePhoto = async (rideId: string, photoId: string, photoUrl: string) => {
    try {
        // 1. Delete from Firestore
        await db.collection('rides').doc(rideId).collection('photos').doc(photoId).delete();

        // 2. Delete from Storage
        // We need to create a reference from the URL to delete it
        const photoRef = storage.refFromURL(photoUrl);
        await photoRef.delete();

        console.log("Photo deleted successfully");
    } catch (error) {
        console.error("Error deleting photo:", error);
        throw error;
    }
};
```

And update `src/components/RideGallery.tsx` to:
1.  Show a "Delete" icon (e.g., trash can) when the photo is opened in the Modal.
2.  Only allow the **owner** (check `currentUserId === photo.userId`) or the **Ride Host** to delete.
3.  Call `deleteRidePhoto` when pressed.

### Deep Dive: Why both?
- **Deleting only Firestore**: The image file remains in your Storage bucket forever, costing money.
- **Deleting only Storage**: The app tries to load the image from the database URL, resulting in 404 errors and broken images in the gallery.
- **Transaction**: Ideally, these should happen together. However, Firebase Storage does not support Firestore transactions. The standard pattern is to try both, or use Cloud Functions to trigger Storage deletion when a Firestore document is deleted (more robust). For this app, the client-side approach above is sufficient.
