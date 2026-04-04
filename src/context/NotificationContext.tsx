import React, { createContext, useContext, useState, useEffect, useRef, useMemo } from 'react';
import * as Notifications from 'expo-notifications';
import { registerForPushNotificationsAsync } from '../services/NotificationService';
import { useAuth } from './AuthContext';
import { db } from '../firebase/firebaseConfig';

type InAppBanner = {
  id: string;
  title: string;
  body: string;
  source: 'push' | 'system';
};

type FirestoreNotificationRecord = {
  id: string;
  title: string;
  body: string;
  createdAtMs: number;
  readBy?: Record<string, string>;
  targetType?: 'all' | 'user' | 'drivers' | 'riders';
  targetUserId?: string | null;
};

type NotificationContextType = {
  expoPushToken: string | undefined;
  notification: Notifications.Notification | undefined;
  inAppBanner: InAppBanner | undefined;
  unreadCount: number;
  requestPermissions: () => Promise<string | undefined | null>;
  markNotificationsRead: () => void;
  markNotificationRead: (notificationId: string) => void;
  dismissInAppBanner: () => void;
};

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

const toMillis = (value: unknown): number => {
  if (!value) return 0;
  if (typeof value === 'string') {
    const t = Date.parse(value);
    return Number.isNaN(t) ? 0 : t;
  }
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'object') {
    const v = value as { toMillis?: () => number; seconds?: number };
    if (typeof v.toMillis === 'function') return v.toMillis();
    if (typeof v.seconds === 'number') return v.seconds * 1000;
  }
  return 0;
};

const hasReadNotification = (notification: FirestoreNotificationRecord, userId: string) => {
  return Boolean(notification.readBy?.[userId]);
};

// Helper: Save push token to Firestore so server/admin can send notifications
const saveTokenToFirestore = async (userId: string, token: string) => {
  if (!userId || !token) return;

  try {
    await db.collection('users').doc(userId).set(
      { expoPushToken: token, tokenUpdatedAt: new Date().toISOString() },
      { merge: true }
    );
    console.log('Push token saved to Firestore');
  } catch (e) {
    console.error('Failed to save push token to Firestore:', e);
  }
};

export const NotificationProvider = ({ children }: { children: React.ReactNode }) => {
  const { user } = useAuth();
  const [expoPushToken, setExpoPushToken] = useState<string | undefined>('');
  const [notification, setNotification] = useState<Notifications.Notification | undefined>(undefined);
  const [inAppBanner, setInAppBanner] = useState<InAppBanner | undefined>(undefined);
  const [broadcastNotifications, setBroadcastNotifications] = useState<FirestoreNotificationRecord[]>([]);
  const [userNotifications, setUserNotifications] = useState<FirestoreNotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  
  const notificationListener = useRef<Notifications.Subscription | null>(null);
  const responseListener = useRef<Notifications.Subscription | null>(null);
  const seenSystemNotificationIdsRef = useRef<Set<string>>(new Set());
  const listenerReadyRef = useRef({ broadcast: false, user: false });
  const saveTokenRequestRef = useRef(0);

  const applyReadStateLocally = (notificationIds: string[]) => {
    if (!user?.id || notificationIds.length === 0) return;

    const timestamp = new Date().toISOString();
    const notificationIdSet = new Set(notificationIds);

    setBroadcastNotifications(prev => prev.map(item => (
      notificationIdSet.has(item.id)
        ? { ...item, readBy: { ...(item.readBy || {}), [user.id]: timestamp } }
        : item
    )));

    setUserNotifications(prev => prev.map(item => (
      notificationIdSet.has(item.id)
        ? { ...item, readBy: { ...(item.readBy || {}), [user.id]: timestamp } }
        : item
    )));

    setUnreadCount(prev => Math.max(0, prev - notificationIds.length));
  };

  const requestPermissions = async () => {
    const token = await registerForPushNotificationsAsync();
    if (token) {
      setExpoPushToken(token);
      // Persist to Firestore when user explicitly grants permissions
      if (user?.id) {
        await saveTokenToFirestore(user.id, token);
      }
    }
    return token;
  };

  const markNotificationsRead = () => {
    if (!user?.id) return;

    const unreadIds = combinedNotifications
      .filter(item => !hasReadNotification(item, user.id))
      .map(item => item.id);

    applyReadStateLocally(unreadIds);
    setInAppBanner(undefined);

    Promise.all(
      unreadIds.map(notificationId =>
        db.collection('notifications').doc(notificationId).set(
          { readBy: { [user.id]: new Date().toISOString() } },
          { merge: true }
        )
      )
    ).catch((e: unknown) => {
      console.error('Failed to persist notification read state:', e);
    });
  };

  const markNotificationRead = (notificationId: string) => {
    if (!user?.id) return;

    applyReadStateLocally([notificationId]);
    db.collection('notifications').doc(notificationId).set(
      { readBy: { [user.id]: new Date().toISOString() } },
      { merge: true }
    ).catch((e: unknown) => {
      console.error('Failed to persist notification read state:', e);
    });
  };

  const dismissInAppBanner = () => {
    setInAppBanner(undefined);
  };

  // Register token on mount and whenever user changes (login/logout)
  useEffect(() => {
    if (!user?.id) return;

    const requestId = ++saveTokenRequestRef.current;
    let active = true;

    registerForPushNotificationsAsync().then(token => {
      if (!active || requestId !== saveTokenRequestRef.current) return;

      if (token) {
        setExpoPushToken(token);
        saveTokenToFirestore(user.id, token);
      }
    });

    return () => {
      active = false;
    };
  }, [user?.id]);

  // Set up notification listeners (independent of user)
  useEffect(() => {
    // Listen for incoming notifications when app is foreground
    notificationListener.current = Notifications.addNotificationReceivedListener(notif => {
      setNotification(notif);
      const bannerId = String(notif.request.content.data?.notificationId || notif.request.identifier);
      setInAppBanner({
        id: bannerId,
        title: notif.request.content.title || 'Notification',
        body: notif.request.content.body || 'You have a new update.',
        source: 'push',
      });
    });

    // Listen for user interaction with notification
    responseListener.current = Notifications.addNotificationResponseReceivedListener(response => {
      console.log('Notification Response:', response);
    });

    return () => {
      if (notificationListener.current) {
        notificationListener.current.remove();
      }
      if (responseListener.current) {
        responseListener.current.remove();
      }
    };
  }, []);

  useEffect(() => {
    if (!user?.id) {
      setBroadcastNotifications([]);
      setUserNotifications([]);
      setUnreadCount(0);
      listenerReadyRef.current = { broadcast: false, user: false };
      seenSystemNotificationIdsRef.current.clear();
      return;
    }

    let unsubBroadcast = () => {};
    let unsubUser = () => {};

    (async () => {
      try {
        // No-op: unread status is persisted per notification doc via readBy.
      } catch (e) {
        console.error('Failed to initialize notification listener state:', e);
      }

      const qBroadcast = db.collection('notifications')
        .where('targetType', '==', 'all')
        .orderBy('createdAt', 'desc')
        .limit(50);

      const qUser = db.collection('notifications')
        .where('targetType', '==', 'user')
        .where('targetUserId', '==', user.id)
        .orderBy('createdAt', 'desc')
        .limit(50);

      const mapSnapshot = (snapshot: any): FirestoreNotificationRecord[] => {
        return snapshot.docs.map((snap: any) => {
          const data = snap.data() || {};
          return {
            id: snap.id,
            title: data.title || 'Announcement',
            body: data.body || 'You have a new update.',
            createdAtMs: toMillis(data.createdAt),
            readBy: data.readBy || {},
            targetType: data.targetType,
            targetUserId: data.targetUserId,
          };
        });
      };

      const onBroadcast = (snapshot: any) => {
        const mapped = mapSnapshot(snapshot);
        if (!listenerReadyRef.current.broadcast) {
          mapped.forEach(item => seenSystemNotificationIdsRef.current.add(item.id));
          listenerReadyRef.current.broadcast = true;
        } else {
          snapshot.docChanges().forEach((change: any) => {
            if (change.type !== 'added') return;
            const data = change.doc.data() || {};
            if (seenSystemNotificationIdsRef.current.has(change.doc.id)) return;
            seenSystemNotificationIdsRef.current.add(change.doc.id);
            if (!hasReadNotification({ ...data, id: change.doc.id, createdAtMs: toMillis(data.createdAt) }, user.id)) {
              setInAppBanner({
                id: change.doc.id,
                title: data.title || 'Announcement',
                body: data.body || 'You have a new update.',
                source: 'system',
              });
            }
          });
        }
        setBroadcastNotifications(mapped);
      };

      const onUserSpecific = (snapshot: any) => {
        const mapped = mapSnapshot(snapshot);
        if (!listenerReadyRef.current.user) {
          mapped.forEach(item => seenSystemNotificationIdsRef.current.add(item.id));
          listenerReadyRef.current.user = true;
        } else {
          snapshot.docChanges().forEach((change: any) => {
            if (change.type !== 'added') return;
            const data = change.doc.data() || {};
            if (seenSystemNotificationIdsRef.current.has(change.doc.id)) return;
            seenSystemNotificationIdsRef.current.add(change.doc.id);
            if (!hasReadNotification({ ...data, id: change.doc.id, createdAtMs: toMillis(data.createdAt) }, user.id)) {
              setInAppBanner({
                id: change.doc.id,
                title: data.title || 'Announcement',
                body: data.body || 'You have a new update.',
                source: 'system',
              });
            }
          });
        }
        setUserNotifications(mapped);
      };

      unsubBroadcast = qBroadcast.onSnapshot(onBroadcast, (e: unknown) => {
        console.warn('Broadcast notification listener error:', e);
      });

      unsubUser = qUser.onSnapshot(onUserSpecific, (e: unknown) => {
        console.warn('User notification listener error:', e);
      });
    })();

    return () => {
      unsubBroadcast();
      unsubUser();
      listenerReadyRef.current = { broadcast: false, user: false };
    };
  }, [user?.id]);

  const combinedNotifications = useMemo(() => {
    const merged = new Map<string, FirestoreNotificationRecord>();
    [...broadcastNotifications, ...userNotifications].forEach(item => {
      merged.set(item.id, item);
    });
    return Array.from(merged.values());
  }, [broadcastNotifications, userNotifications]);

  useEffect(() => {
    if (!user?.id) return;
    const unread = combinedNotifications.filter(item => !hasReadNotification(item, user.id)).length;
    setUnreadCount(unread);
  }, [combinedNotifications, user?.id]);

  return (
    <NotificationContext.Provider value={{
      expoPushToken,
      notification,
      inAppBanner,
      unreadCount,
      requestPermissions,
      markNotificationsRead,
      markNotificationRead,
      dismissInAppBanner,
    }}>
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = () => {
  const context = useContext(NotificationContext);
  if (context === undefined) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
};
