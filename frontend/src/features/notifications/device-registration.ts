import Constants from "expo-constants";
import * as Device from "expo-device";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

import type { DevicePlatform, RegisterDeviceRequest } from "@/store/services/notification-api";

const WEB_DEVELOPMENT_TOKEN_KEY = "khatiyan.notificationDevice.webLogToken";

function resolvedPlatform(): DevicePlatform {
  if (Platform.OS === "android") {
    return "ANDROID";
  }
  if (Platform.OS === "ios") {
    return "IOS";
  }
  return "WEB";
}

export async function requestNotificationDeviceRegistration(): Promise<RegisterDeviceRequest> {
  if (Platform.OS === "web") {
    return {
      platform: "WEB",
      provider: "LOG",
      providerToken: await getWebDevelopmentToken(),
    };
  }

  if (Constants.appOwnership === "expo" && Platform.OS === "android") {
    throw new Error("Push notifications need a development build on Android. Expo Go cannot register remote push tokens.");
  }

  if (!Device.isDevice) {
    throw new Error("Push notifications need a physical device.");
  }

  const Notifications = loadNotifications();
  const currentPermission = await Notifications.getPermissionsAsync();
  let permissionStatus = currentPermission.status;

  if (permissionStatus !== "granted") {
    const requestedPermission = await Notifications.requestPermissionsAsync();
    permissionStatus = requestedPermission.status;
  }

  if (permissionStatus !== "granted") {
    throw new Error("Notification permission was not granted.");
  }

  await ensureAlertChannel();

  const nativeToken = await Notifications.getDevicePushTokenAsync();
  const token = nativeToken.data;
  if (!token) {
    throw new Error("Unable to generate a device push token.");
  }

  return {
    platform: resolvedPlatform(),
    provider: Platform.OS === "android" ? "FIREBASE" : "LOG",
    providerToken: token,
  };
}

/**
 * expo-notifications, evaluated on first use.
 *
 * <p>A plain `require`, never `import()` (2026-11-26). On a dev build Metro
 * turns an `import()` into a second bundle fetched from the dev server at run
 * time, so turning push on waited on Metro and, with Metro slow, never even
 * asked for permission. A `require` ships inside the main bundle and still only
 * runs when called, so Expo Go and the web never load it.
 */
export function loadNotifications(): typeof import("expo-notifications") {
  return require("expo-notifications");
}

/**
 * The Android channel every push lands on. The backend names the same id in
 * each message, and app.json makes it Firebase's default.
 *
 * <p>A new id, not the old "default": Android freezes a channel's importance
 * the first time it is created, and the older builds made "default" quiet.
 * HIGH lets a booking or a due rent show as a banner.
 */
export const ALERT_CHANNEL_ID = "khatiyan-alerts";

export async function ensureAlertChannel() {
  if (Platform.OS !== "android") {
    return;
  }
  const Notifications = loadNotifications();
  await Notifications.setNotificationChannelAsync(ALERT_CHANNEL_ID, {
    importance: Notifications.AndroidImportance.HIGH,
    name: "Khatiyan alerts",
  });
}

/**
 * Whether this build can receive pushes at all. Expo Go on Android cannot
 * (since SDK 53), nor can an emulator or the web.
 */
export function pushSupported() {
  if (Platform.OS !== "android" && Platform.OS !== "ios") {
    return false;
  }
  if (Constants.appOwnership === "expo" && Platform.OS === "android") {
    return false;
  }
  return Device.isDevice;
}

/**
 * This phone's push token, without asking for anything: null when push is not
 * supported or the person has not allowed notifications. Used at sign-out and
 * for quiet refreshes, never to prompt.
 */
export async function currentDevicePushToken(): Promise<string | null> {
  if (!pushSupported() || Platform.OS !== "android") {
    return null;
  }
  try {
    const Notifications = loadNotifications();
    const permission = await Notifications.getPermissionsAsync();
    if (permission.status !== "granted") {
      return null;
    }
    const nativeToken = await Notifications.getDevicePushTokenAsync();
    return typeof nativeToken.data === "string" && nativeToken.data ? nativeToken.data : null;
  } catch {
    return null;
  }
}

async function getWebDevelopmentToken() {
  const existingToken =
    Platform.OS === "web"
      ? window.localStorage.getItem(WEB_DEVELOPMENT_TOKEN_KEY)
      : await SecureStore.getItemAsync(WEB_DEVELOPMENT_TOKEN_KEY);

  if (existingToken) {
    return existingToken;
  }

  const token = `khatiyan-web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  if (Platform.OS === "web") {
    window.localStorage.setItem(WEB_DEVELOPMENT_TOKEN_KEY, token);
  } else {
    await SecureStore.setItemAsync(WEB_DEVELOPMENT_TOKEN_KEY, token);
  }
  return token;
}
