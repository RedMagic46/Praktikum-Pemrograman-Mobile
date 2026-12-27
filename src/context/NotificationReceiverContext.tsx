import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Platform } from 'react-native';
import { usePathname, useRootNavigationState, useSegments } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { useAuth } from './AuthContext';
import {
  ensureDailyClosingReminder,
  setInAppBannerListener,
  syncPushTokenInBackground,
} from '../services/notificationService';
import {
  NotificationLifecycleState,
  ResolvedNotificationTarget,
  extractNotificationResponseKey,
  navigateToNotificationTarget,
  resolveNotificationTarget,
} from '../utils/notificationRouting';
// Configure foreground notification behavior at module top-level so banners
// and sounds appear even when the app is actively open on screen.
if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export interface ReceivedNotificationRecord {
  id: string;
  title: string;
  body: string;
  target: ResolvedNotificationTarget;
  lifecycle: NotificationLifecycleState;
  receivedAt: string;
}

export interface NotificationRouteEvent {
  id: string;
  title: string;
  body: string;
  target: ResolvedNotificationTarget;
  lifecycle: NotificationLifecycleState;
  status: 'routed' | 'queued-for-auth';
  routedAt: string;
}

interface NotificationReceiverContextValue {
  activeBanner: ReceivedNotificationRecord | null;
  lastNotification: ReceivedNotificationRecord | null;
  lastRouteEvent: NotificationRouteEvent | null;
  dismissBanner: () => void;
  openBannerTarget: () => void;
}

const NotificationReceiverContext = createContext<
  NotificationReceiverContextValue | undefined
>(undefined);

export function NotificationReceiverProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { session, user, role, branchId, isLoading } = useAuth();
  const segments = useSegments();
  const pathname = usePathname();
  const rootNavigationState = useRootNavigationState();

  const isAuthenticated = Boolean(session || user);
  const inAuthGroup = segments[0] === '(auth)';
  const isNavigationReady = Boolean(rootNavigationState?.key);
  const syncedUserKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (isLoading || !isAuthenticated || !user) {
      return;
    }

    const key = `${user.id}:${role}:${branchId ?? 'none'}`;
    if (syncedUserKeyRef.current === key) {
      return;
    }
    syncedUserKeyRef.current = key;

    void syncPushTokenInBackground({
      userId: user.id,
      role,
      branchId,
    });
    void ensureDailyClosingReminder();
  }, [isLoading, isAuthenticated, user, role, branchId]);

  const [activeBanner, setActiveBanner] =
    useState<ReceivedNotificationRecord | null>(null);
  const [lastNotification, setLastNotification] =
    useState<ReceivedNotificationRecord | null>(null);
  const [lastRouteEvent, setLastRouteEvent] =
    useState<NotificationRouteEvent | null>(null);

  const handledResponseIdsRef = useRef<Set<string>>(new Set());
  const coldStartCheckedRef = useRef<boolean>(false);
  const pendingRouteRef = useRef<{
    id: string;
    title: string;
    body: string;
    target: ResolvedNotificationTarget;
    lifecycle: NotificationLifecycleState;
  } | null>(null);

  const navStateRef = useRef({
    isAuthenticated,
    inAuthGroup,
    isLoading,
    isNavigationReady,
    pathname,
  });

  useEffect(() => {
    navStateRef.current = {
      isAuthenticated,
      inAuthGroup,
      isLoading,
      isNavigationReady,
      pathname,
    };
  }, [isAuthenticated, inAuthGroup, isLoading, isNavigationReady, pathname]);

  const dismissBanner = useCallback(() => {
    setActiveBanner(null);
  }, []);

  const executeOrQueueRouting = useCallback(
    (
      response: Notifications.NotificationResponse,
      lifecycle: Extract<NotificationLifecycleState, 'background' | 'cold-start'>
    ) => {
      const responseKey = extractNotificationResponseKey(response);
      if (handledResponseIdsRef.current.has(responseKey)) {
        return;
      }
      handledResponseIdsRef.current.add(responseKey);

      const content = response.notification.request.content;
      const title = content.title ?? 'Notifikasi KasirKu';
      const body = content.body ?? '';
      const target = resolveNotificationTarget(content.data);

      console.log(`[NotificationReceiver][${lifecycle}] Payload tapped:`, {
        id: responseKey,
        title,
        rawScreen: target.rawScreen,
        resolvedPathname: target.pathname,
        params: target.params,
        isFallback: target.isFallback,
        metadata: target.metadata,
      });

      setActiveBanner(null);

      const {
        isAuthenticated: authed,
        inAuthGroup: inAuth,
        isLoading: loading,
        isNavigationReady: navReady,
        pathname: currentPathname,
      } = navStateRef.current;

      if (!authed || inAuth || loading || !navReady) {
        pendingRouteRef.current = {
          id: responseKey,
          title,
          body,
          target,
          lifecycle,
        };
        setLastRouteEvent({
          id: responseKey,
          title,
          body,
          target,
          lifecycle,
          status: 'queued-for-auth',
          routedAt: new Date().toISOString(),
        });
        return;
      }

      navigateToNotificationTarget(target, {
        replace: lifecycle === 'cold-start' && target.pathname === '/',
        currentPathname,
      });

      setLastRouteEvent({
        id: responseKey,
        title,
        body,
        target,
        lifecycle,
        status: 'routed',
        routedAt: new Date().toISOString(),
      });
    },
    []
  );

  // 1. Register Foreground & Background/Tap notification listeners with cleanup
  useEffect(() => {
    setInAppBannerListener((payload) => {
      const target = resolveNotificationTarget(payload.data);
      const record: ReceivedNotificationRecord = {
        id: `inapp-${Date.now()}`,
        title: payload.title,
        body: payload.body,
        target,
        lifecycle: 'foreground',
        receivedAt: new Date().toISOString(),
      };
      setLastNotification(record);
      setActiveBanner(record);
    });

    if (Platform.OS === 'web') {
      return () => {
        setInAppBannerListener(null);
      };
    }

    const notificationListener = Notifications.addNotificationReceivedListener(
      (notification) => {
        const content = notification.request.content;
        const target = resolveNotificationTarget(content.data);
        const record: ReceivedNotificationRecord = {
          id: notification.request.identifier,
          title: content.title ?? 'Notifikasi KasirKu',
          body: content.body ?? '',
          target,
          lifecycle: 'foreground',
          receivedAt: new Date().toISOString(),
        };

        console.log('[NotificationReceiver][foreground] Notification arrived:', {
          id: record.id,
          title: record.title,
          target: record.target.pathname,
          params: record.target.params,
          metadata: record.target.metadata,
        });

        setLastNotification(record);
        setActiveBanner(record);
      }
    );

    const responseListener =
      Notifications.addNotificationResponseReceivedListener((response) => {
        executeOrQueueRouting(response, 'background');
      });

    // Clean up both subscriptions to prevent memory leaks and zombie listeners
    return () => {
      setInAppBannerListener(null);
      notificationListener.remove();
      responseListener.remove();
    };
  }, [executeOrQueueRouting]);

  // 2. Handle Cold-Start (Killed State) once navigation root & auth finish loading
  useEffect(() => {
    if (Platform.OS === 'web') return;
    if (coldStartCheckedRef.current || isLoading || !isNavigationReady) return;

    coldStartCheckedRef.current = true;

    const lastResponse = Notifications.getLastNotificationResponse();
    if (lastResponse) {
      executeOrQueueRouting(lastResponse, 'cold-start');
      Notifications.clearLastNotificationResponse();
    }
  }, [isLoading, isNavigationReady, executeOrQueueRouting]);

  // 3. Flush queued notification route right after authentication completes
  useEffect(() => {
    if (
      !isNavigationReady ||
      isLoading ||
      !isAuthenticated ||
      inAuthGroup ||
      !pendingRouteRef.current
    ) {
      return;
    }

    const pending = pendingRouteRef.current;
    pendingRouteRef.current = null;

    navigateToNotificationTarget(pending.target, {
      replace: pending.lifecycle === 'cold-start' && pending.target.pathname === '/',
      currentPathname: pathname,
    });

    setLastRouteEvent({
      id: pending.id,
      title: pending.title,
      body: pending.body,
      target: pending.target,
      lifecycle: pending.lifecycle,
      status: 'routed',
      routedAt: new Date().toISOString(),
    });
  }, [isNavigationReady, isLoading, isAuthenticated, inAuthGroup, pathname]);

  const openBannerTarget = useCallback(() => {
    if (!activeBanner) return;
    const current = activeBanner;
    setActiveBanner(null);

    if (!isAuthenticated || inAuthGroup || !isNavigationReady) {
      pendingRouteRef.current = {
        id: current.id,
        title: current.title,
        body: current.body,
        target: current.target,
        lifecycle: 'foreground',
      };
      return;
    }

    navigateToNotificationTarget(current.target, {
      currentPathname: pathname,
    });
    setLastRouteEvent({
      id: current.id,
      title: current.title,
      body: current.body,
      target: current.target,
      lifecycle: 'foreground',
      status: 'routed',
      routedAt: new Date().toISOString(),
    });
  }, [activeBanner, isAuthenticated, inAuthGroup, isNavigationReady, pathname]);

  return (
    <NotificationReceiverContext.Provider
      value={{
        activeBanner,
        lastNotification,
        lastRouteEvent,
        dismissBanner,
        openBannerTarget,
      }}
    >
      {children}
    </NotificationReceiverContext.Provider>
  );
}

export function useNotificationReceiver(): NotificationReceiverContextValue {
  const context = useContext(NotificationReceiverContext);
  if (!context) {
    throw new Error(
      'useNotificationReceiver harus digunakan di dalam NotificationReceiverProvider'
    );
  }
  return context;
}