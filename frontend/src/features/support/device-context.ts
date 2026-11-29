import Constants from "expo-constants";
import * as Device from "expo-device";

/**
 * What a problem report carries about the phone (2026-11-28): the app version,
 * the phone model and the Android version. Null where the phone does not say.
 */
export function bugReportContext(): { appVersion: string | null; deviceModel: string | null; osVersion: string | null } {
  return {
    appVersion: Constants.expoConfig?.version ?? null,
    deviceModel: Device.modelName?.trim() || null,
    osVersion: Device.osVersion ?? null,
  };
}
