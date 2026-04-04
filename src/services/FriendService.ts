import { db } from '../firebase/firebaseConfig';
import firebase from '../firebase/firebaseConfig';

export interface UserProfile {
    id: string;
    username: string;
    displayName: string;
    photoURL?: string;
    friendCode?: string;
}

export interface FriendRequest {
    id: string;
    fromUserId: string;
    toUserId: string;
    status: 'pending' | 'accepted' | 'rejected';
    createdAt: any;
    fromUser?: UserProfile; // Populated for UI
}

// Search for a user by username or friend code
export const searchUser = async (query: string): Promise<UserProfile | null> => {
    // Try by friendCode first
    let snapshot = await db.collection('users').where('friendCode', '==', query.toUpperCase()).limit(1).get();

    if (snapshot.empty) {
        // Try by username
        snapshot = await db.collection('users').where('username', '==', query).limit(1).get();
    }

    if (!snapshot.empty) {
        const doc = snapshot.docs[0];
        const data = doc.data();
        return {
            id: doc.id,
            username: data.username,
            displayName: data.displayName || data.fullName || 'User',
            photoURL: data.photoURL,
            friendCode: data.friendCode
        };
    }
    return null;
};

// Send a friend request
export const sendFriendRequest = async (fromUserId: string, toUserId: string) => {
    console.log(`[FriendService] Sending request from ${fromUserId} to ${toUserId}`);
    console.log(`[FriendService] Current Auth User: `, firebase.auth().currentUser?.uid);

    if (fromUserId === toUserId) throw new Error("You cannot add yourself.");

    // Check if request already exists
    const existing = await db.collection('friend_requests')
        .where('fromUserId', '==', fromUserId)
        .where('toUserId', '==', toUserId)
        .where('status', '==', 'pending')
        .get();

    if (!existing.empty) throw new Error("Request already sent.");

    // Check if already friends
    const userDoc = await db.collection('users').doc(fromUserId).get();
    const friends = userDoc.data()?.friends || [];
    if (friends.includes(toUserId)) throw new Error("Already friends.");

    try {
        await db.collection('friend_requests').add({
            fromUserId,
            toUserId,
            status: 'pending',
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        console.log("[FriendService] Request added successfully.");
    } catch (error) {
        console.error("[FriendService] Permission Error Detail:", error);
        throw error;
    }
};

// Get pending requests for the current user
export const getPendingRequests = async (userId: string): Promise<FriendRequest[]> => {
    // Optimization: Removed .orderBy('createdAt') to avoid needing a composite index.
    // Sorting happens in memory.
    const snapshot = await db.collection('friend_requests')
        .where('toUserId', '==', userId)
        .where('status', '==', 'pending')
        .get();

    const requests: FriendRequest[] = [];

    // Enrich with sender details
    for (const doc of snapshot.docs) {
        const data = doc.data();
        const senderDoc = await db.collection('users').doc(data.fromUserId).get();
        if (senderDoc.exists) {
            const senderData = senderDoc.data();
            requests.push({
                id: doc.id,
                fromUserId: data.fromUserId,
                toUserId: data.toUserId,
                status: data.status,
                createdAt: data.createdAt,
                fromUser: {
                    id: senderDoc.id,
                    username: senderData?.username,
                    displayName: senderData?.displayName || 'User',
                    photoURL: senderData?.photoURL
                }
            });
        }
    }

    // Sort in memory: Newest first
    return requests.sort((a, b) => {
        const tA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
        const tB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
        return tB - tA;
    });
};

// Accept friend request
export const acceptFriendRequest = async (requestId: string, fromUserId: string, toUserId: string) => {
    const batch = db.batch();

    // 1. Update request status
    const requestRef = db.collection('friend_requests').doc(requestId);
    batch.update(requestRef, { status: 'accepted' });

    // 2. Add 'toUserId' to 'fromUserId's friend list
    const fromUserRef = db.collection('users').doc(fromUserId);
    batch.update(fromUserRef, {
        friends: firebase.firestore.FieldValue.arrayUnion(toUserId)
    });

    // 3. Add 'fromUserId' to 'toUserId's friend list
    const toUserRef = db.collection('users').doc(toUserId);
    batch.update(toUserRef, {
        friends: firebase.firestore.FieldValue.arrayUnion(fromUserId)
    });

    await batch.commit();
};

// Reject friend request
export const rejectFriendRequest = async (requestId: string) => {
    await db.collection('friend_requests').doc(requestId).update({
        status: 'rejected'
    });
};

// Remove friend
export const removeFriend = async (currentUserId: string, friendId: string) => {
    const batch = db.batch();

    // Remove friendId from currentUserId's list
    const currentUserRef = db.collection('users').doc(currentUserId);
    batch.update(currentUserRef, {
        friends: firebase.firestore.FieldValue.arrayRemove(friendId)
    });

    // Remove currentUserId from friendId's list
    const friendRef = db.collection('users').doc(friendId);
    batch.update(friendRef, {
        friends: firebase.firestore.FieldValue.arrayRemove(currentUserId)
    });

    await batch.commit();
};

// Get my friends
export const getMyFriends = async (userId: string): Promise<UserProfile[]> => {
    const userDoc = await db.collection('users').doc(userId).get();
    const friendIds = userDoc.data()?.friends || [];

    if (friendIds.length === 0) return [];

    // Firestore 'in' query supports up to 10 items. For more, we might need batches.
    // Simplifying for now (fetching up to 10). Ideally should implement batching.
    const friends: UserProfile[] = [];

    // Batch fetch in chunks of 10
    for (let i = 0; i < friendIds.length; i += 10) {
        const chunk = friendIds.slice(i, i + 10);
        const snapshot = await db.collection('users')
            .where(firebase.firestore.FieldPath.documentId(), 'in', chunk)
            .get();

        snapshot.forEach(doc => {
            const data = doc.data();
            friends.push({
                id: doc.id,
                username: data.username,
                displayName: data.displayName || data.fullName || 'Friend',
                photoURL: data.photoURL,
                friendCode: data.friendCode
            });
        });
    }

    return friends;
};

// Helper: Ensure user has a friend code
export const ensureFriendCode = async (userId: string) => {
    const userRef = db.collection('users').doc(userId);
    const doc = await userRef.get();

    if (doc.exists && !doc.data()?.friendCode) {
        const code = Math.random().toString(36).substring(2, 8).toUpperCase(); // e.g. X7Z29A
        await userRef.update({ friendCode: code });
        return code;
    }
    return doc.data()?.friendCode;
};
