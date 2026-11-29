import { useEffect, useRef } from "react";

import { useGuardedRouter } from "@/navigation/use-guarded-router";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { notificationApi } from "@/store/services/notification-api";

import { ensureAlertChannel, loadNotifications, pushSupported } from "./device-registration";

type ExpoNotifications = typeof import("expo-notifications");
type PushResponse = import("expo-notifications").NotificationResponse;

/**
 * What the phone does with a push (P4.3, 2026-11-26). Renders nothing.
 *
 * - **App open:** the push still shows as a banner, and the bell and the feed
 *   refetch at once instead of waiting for their 30-second poll.
 * - **Tap** (app open, in the background, or started by the tap): that
 *   notification is marked read and the Notifications screen opens. Feed rows
 *   do not open screens of their own, so the feed is where a tap belongs.
 * - **Token change:** Firebase can rotate a phone's token. When this person had
 *   push on, the new token is registered so pushes keep arriving.
 *
 * Does nothing in Expo Go on Android, on an emulator or on the web, where push
 * cannot work. expo-notifications comes from `loadNotifications`, evaluated only
 * where push can work.
 */
export function PushNotificationHandling() {
  const dispatch = useAppDispatch();
  const router = useGuardedRouter();
  const hydrated = useAppSelector((state) => state.auth.hydrated);
  const signedIn = useAppSelector((state) => Boolean(state.auth.accessToken));
  const handled = useRef(new Set<string>());
  const pending = useRef<PushResponse | null>(null);
  const lastToken = useRef<string | null>(null);
  const ready = hydrated && signedIn;
  const readyRef = useRef(ready);
  readyRef.current = ready;

  // Banner while the app is open, the channel, and the feed refresh on arrival.
  useEffect(() => {
    if (!pushSupported()) {
      return;
    }
    let cancelled = false;
    let subscription: { remove(): void } | null = null;
    void Promise.resolve().then(loadNotifications).then(async (Notifications: ExpoNotifications) => {
      if (cancelled) {
        return;
      }
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldPlaySound: true,
          shouldSetBadge: false,
          shouldShowBanner: true,
          shouldShowList: true,
        }),
      });
      subscription = Notifications.addNotificationReceivedListener(() => {
        dispatch(notificationApi.util.invalidateTags(["Notification"]));
      });
      try {
        await ensureAlertChannel();
      } catch {
        // The channel is also made when push is turned on; nothing to tell anyone.
      }
    });
    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [dispatch]);

  // Taps. A tap that started the app is read once the session is back.
  useEffect(() => {
    if (!pushSupported()) {
      return;
    }
    let cancelled = false;
    let subscription: { remove(): void } | null = null;

    function openFrom(response: PushResponse) {
      const id = response.notification.request.identifier;
      if (handled.current.has(id)) {
        return;
      }
      if (!readyRef.current) {
        pending.current = response;
        return;
      }
      handled.current.add(id);
      const recipientId = response.notification.request.content.data?.recipientId;
      if (typeof recipientId === "string" && recipientId) {
        void dispatch(notificationApi.endpoints.markNotificationRead.initiate(recipientId));
      }
      router.push("/notifications");
    }

    void Promise.resolve().then(loadNotifications).then((Notifications: ExpoNotifications) => {
      if (cancelled) {
        return;
      }
      subscription = Notifications.addNotificationResponseReceivedListener(openFrom);
      const last = Notifications.getLastNotificationResponse();
      if (last) {
        openFrom(last);
        Notifications.clearLastNotificationResponse();
      }
    });
    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [dispatch, router]);

  // The tap that arrived before sign-in was restored.
  useEffect(() => {
    if (!ready || !pending.current) {
      return;
    }
    const response = pending.current;
    pending.current = null;
    const id = response.notification.request.identifier;
    if (handled.current.has(id)) {
      return;
    }
    handled.current.add(id);
    const recipientId = response.notification.request.content.data?.recipientId;
    if (typeof recipientId === "string" && recipientId) {
      void dispatch(notificationApi.endpoints.markNotificationRead.initiate(recipientId));
    }
    router.push("/notifications");
  }, [dispatch, ready, router]);

  // A rotated token replaces the old one, only for someone who has push on.
  useEffect(() => {
    if (!ready || !pushSupported()) {
      return;
    }
    let cancelled = false;
    let subscription: { remove(): void } | null = null;
    void Promise.resolve().then(loadNotifications).then((Notifications: ExpoNotifications) => {
      if (cancelled) {
        return;
      }
      // The token comes with the event. Never fetch it here: the native
      // getDevicePushTokenAsync fires this same event on every call, so reading
      // it again looped registerDevice until the backend said 429 (2026-11-26).
      // Every fetch elsewhere (turning push on, the Account tab) fires it too,
      // so only a token not seen before is worth a call.
      subscription = Notifications.addPushTokenListener(async ({ data }) => {
        const token = typeof data === "string" ? data : null;
        if (!token || token === lastToken.current) {
          return;
        }
        lastToken.current = token;
        const request = dispatch(notificationApi.endpoints.listMyDevices.initiate(undefined, { forceRefetch: true }));
        const devices = await request;
        request.unsubscribe();
        const pushIsOn = (devices.data ?? []).some((device) => device.active && device.provider === "FIREBASE");
        if (pushIsOn) {
          void dispatch(
            notificationApi.endpoints.registerDevice.initiate({ platform: "ANDROID", provider: "FIREBASE", providerToken: token }),
          );
        }
      });
    });
    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [dispatch, ready]);

  return null;
}
