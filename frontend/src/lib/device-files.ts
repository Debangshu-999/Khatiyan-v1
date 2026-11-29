import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

/**
 * Files saved to the phone and opened in the phone's own apps (user, 2026-11-29):
 * a receipt's Download, a chat file's Download.
 *
 * <p>Android keeps app files out of shared folders unless the person picks one,
 * so the first save asks for a folder once (Downloads is offered), and the app
 * remembers it. Later saves go straight there.
 *
 * <p>Errors carry only words a person can act on. The native failure goes to the
 * log, never into the message (user, 2026-11-29: a "Call to function…" line
 * reached the screen).
 */
export class DeviceFileError extends Error {}

const FOLDER_KEY = "khatiyan.downloadFolderUri";

function fail(readable: string, cause: unknown): never {
  console.warn(`[device files] ${readable}`, cause);
  throw new DeviceFileError(readable);
}

/** Native modules on use, so a missing one fails the action, not the screen. */
function legacyFileSystem() {
  try {
    return require("expo-file-system/legacy") as typeof import("expo-file-system/legacy");
  } catch (error) {
    fail("This version of the app cannot save files. Update the app and try again.", error);
  }
}

/** A file in the cache the app can read, under the name it should have. */
export type CachedFile = { uri: string; name: string; mimeType: string };

/** Downloads a URL into the cache, with headers (our server's sign-in). */
export async function downloadToCache(url: string, name: string, mimeType: string, headers?: Record<string, string>): Promise<CachedFile> {
  const FileSystem = legacyFileSystem();
  const target = `${FileSystem.cacheDirectory}${safeName(name)}`;
  try {
    const result = await FileSystem.downloadAsync(url, target, { headers });
    if (result.status !== 200) {
      throw new Error(`HTTP ${result.status}`);
    }
    return { mimeType, name: safeName(name), uri: result.uri };
  } catch (error) {
    fail("That file could not be downloaded. Check your connection and try again.", error);
  }
}

/**
 * Saves a cached file to the phone's chosen folder and returns where it went,
 * a content URI another app can open.
 */
export async function saveToDevice(file: CachedFile): Promise<string> {
  if (Platform.OS !== "android") {
    fail("Saving files is only available on Android.", Platform.OS);
  }
  const FileSystem = legacyFileSystem();
  const SAF = FileSystem.StorageAccessFramework;

  let base64: string;
  try {
    base64 = await FileSystem.readAsStringAsync(file.uri, { encoding: FileSystem.EncodingType.Base64 });
  } catch (error) {
    fail("That file could not be saved. Try again.", error);
  }

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const folder = await downloadFolder(attempt > 0);
    try {
      const saved = await SAF.createFileAsync(folder, withoutExtension(file.name, file.mimeType), file.mimeType);
      await FileSystem.writeAsStringAsync(saved, base64, { encoding: FileSystem.EncodingType.Base64 });
      return saved;
    } catch (error) {
      // The folder permission may have been taken back in Settings: ask again once.
      if (attempt === 0) {
        await forgetFolder();
        continue;
      }
      fail("That file could not be saved to your phone. Try again.", error);
    }
  }
  fail("That file could not be saved to your phone. Try again.", "no folder");
}

/** Opens a saved file in whichever app on the phone reads that kind of file. */
export async function openOnDevice(uri: string, mimeType: string) {
  let IntentLauncher: typeof import("expo-intent-launcher");
  try {
    IntentLauncher = require("expo-intent-launcher") as typeof import("expo-intent-launcher");
  } catch (error) {
    fail("This version of the app cannot open files. Update the app and try again.", error);
  }
  try {
    await IntentLauncher.startActivityAsync("android.intent.action.VIEW", {
      data: uri,
      // Read permission for the app that opens it.
      flags: 1,
      type: mimeType,
    });
  } catch (error) {
    fail("The file is saved, but no app on this phone can open it.", error);
  }
}

/** The folder files are saved in, asking for one the first time. */
async function downloadFolder(forceAsk: boolean): Promise<string> {
  const SAF = legacyFileSystem().StorageAccessFramework;
  if (!forceAsk) {
    try {
      const saved = await AsyncStorage.getItem(FOLDER_KEY);
      if (saved) {
        return saved;
      }
    } catch {
      // No saved folder: ask below.
    }
  }
  let granted: { granted: boolean; directoryUri?: string };
  try {
    granted = await SAF.requestDirectoryPermissionsAsync(SAF.getUriForDirectoryInRoot("Download"));
  } catch (error) {
    fail("Choose a folder to save files in, then try again.", error);
  }
  if (!granted.granted || !granted.directoryUri) {
    fail("Choose a folder to save files in, then try again.", "folder not chosen");
  }
  try {
    await AsyncStorage.setItem(FOLDER_KEY, granted.directoryUri);
  } catch {
    // Remembering it is a convenience; the save goes ahead.
  }
  return granted.directoryUri;
}

async function forgetFolder() {
  try {
    await AsyncStorage.removeItem(FOLDER_KEY);
  } catch {
    // Nothing to forget.
  }
}

/** A name a folder will accept: no separators, not empty, not too long. */
export function safeName(name: string) {
  const cleaned = name.replace(/[/\\:*?"<>|]/g, "_").trim();
  return cleaned.length > 0 ? cleaned.slice(0, 120) : "file";
}

/**
 * Android's file picker adds the extension for a known type, so it is taken off
 * the name to avoid "receipt.pdf.pdf". Unknown types keep their name whole.
 */
function withoutExtension(name: string, mimeType: string) {
  const dot = name.lastIndexOf(".");
  return dot > 0 && mimeType !== "application/octet-stream" ? name.slice(0, dot) : name;
}
