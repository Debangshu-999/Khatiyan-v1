import { Platform } from "react-native";

import { normalizeApiBaseUrl } from "@/config/api";
import { DeviceFileError, downloadToCache, openOnDevice, saveToDevice } from "@/lib/device-files";
import { forgetDownload, markDownloading, rememberDownload, savedLocation } from "@/features/chat/downloaded-files";

import type { ChatAttachment } from "@/store/services/chat-api";

/**
 * What went wrong, in words a person can act on.
 *
 * <p>Thrown rather than returned so every caller has to deal with it. The
 * failures here are all things the reader can do something about — grant a
 * permission, install a reader, reconnect — and a silently swallowed one leaves
 * them tapping a button that appears to do nothing.
 */
export class AttachmentError extends Error {}

/**
 * Keeps the real failure attached to the readable one.
 *
 * <p>The first version of this file caught everything and replaced it with a
 * friendly sentence, so a missing permission, a dead network and an absent
 * native module all produced the same words and there was nothing left to
 * debug from. The sentence is still what the reader sees; the cause goes to the
 * log and is appended in brackets.
 */
function fail(readable: string, cause: unknown): never {
  // The cause to the log only (user, 2026-11-29): a "Call to function…" line
  // from the native module had reached the screen.
  console.warn(`[chat attachments] ${readable}`, cause);
  throw new AttachmentError(readable);
}

/**
 * Loads one native module, on use.
 *
 * <p>Deliberately not a top-level import. Each of these throws from its own
 * module body when the native half is missing, and a static import takes the
 * whole route down with it: expo-router cannot read `ErrorBoundary` off a
 * module that never finished evaluating, so the reader gets a blank screen
 * instead of a chat.
 *
 * <p>One module per call, never a bundle of them. Loading all four together
 * meant a problem with the media library was reported against opening a
 * document, which does not use it — the message named a package that had
 * nothing to do with the thing that failed.
 */
function load<T>(what: string, require_: () => T): T {
  try {
    return require_();
  } catch (error) {
    fail(`This build of the app cannot ${what} yet.`, error);
  }
}

/**
 * The media library, through its LEGACY entry point.
 *
 * <p>Not the current `Asset.create` API, and not by accident. The package's
 * main entry resolves `ExpoMediaLibraryNext` while it is being imported, and
 * Expo Go does not carry that native module — so `import 'expo-media-library'`
 * throws there before any of our code runs. The legacy entry binds to
 * `ExpoMediaLibrary`, which Expo Go does have.
 *
 * <p>`saveToLibraryAsync` is marked deprecated in favour of `Asset.create`.
 * That is the right trade while Expo Go is the iteration loop: a deprecated
 * call that works everywhere beats a current one that only works in a build
 * nobody is running day to day. Worth revisiting once the project moves to a
 * development build.
 */
function mediaLibrary() {
  return load(
    "save pictures",
    () => require("expo-media-library/legacy") as typeof import("expo-media-library/legacy"),
  );
}

function fileSystem() {
  return load("download files", () => require("expo-file-system") as typeof import("expo-file-system"));
}

/**
 * Pulls a remote attachment into the app's cache directory.
 *
 * <p>Both actions below need the bytes on disk. Android will not hand a remote
 * https URL to another app, and the media store saves from a local path.
 *
 * <p>The cache, not documents: these are copies of something that already lives
 * on the server, and the system is welcome to reclaim them.
 */
async function download(url: string, fileName?: string | null) {
  const FileSystem = fileSystem();

  // Named after the sender's own filename where there is one, so the app that
  // opens it shows "Rent agreement.pdf" rather than the storage id we happen to
  // have stored it under.
  const named = fileName ? new FileSystem.File(FileSystem.Paths.cache, safeName(fileName)) : null;

  try {
    return await FileSystem.File.downloadFileAsync(url, named ?? FileSystem.Paths.cache, {
      // Without this the second tap on the same attachment throws, because the
      // copy left in the cache by the first one is still there.
      idempotent: true,
    });
  } catch (error) {
    fail("That file could not be downloaded. Check your connection and try again.", error);
  }
}

/**
 * A filename the cache directory will accept.
 *
 * <p>The sender chose this string on their own device and it reaches us
 * unaltered, so it can carry separators. Anything that could climb out of the
 * cache directory becomes an underscore.
 */
function safeName(fileName: string) {
  const cleaned = fileName.replace(/[/\\:*?"<>|]/g, "_").trim();
  return cleaned.length > 0 ? cleaned.slice(0, 120) : "attachment";
}

/**
 * Writes an image into the device gallery, asking first if it has to.
 *
 * <p>Write-only permission. Saving a picture is not a reason to be able to read
 * everything else in someone's gallery, and on Android 13+ the narrower request
 * is a different, less alarming prompt.
 */
export async function saveImageToDevice(url: string) {
  const MediaLibrary = mediaLibrary();

  if (!(await ensureCanSave())) {
    throw new AttachmentError(
      "Khatiyan needs permission to save pictures. You can grant it in Settings under Permissions.",
    );
  }

  const file = await download(url);
  try {
    await MediaLibrary.saveToLibraryAsync(file.uri);
  } catch (error) {
    fail("That image could not be saved to your gallery.", error);
  }
}

/**
 * Asks for gallery-write access, but only when it is not already held.
 *
 * <p>Checking first matters: on Android a request that has been denied twice
 * never shows a prompt again, so re-requesting a permission already granted
 * would be a no-op while re-requesting a denied one looks like nothing
 * happened. The refusal message points at Settings for exactly that case.
 */
async function ensureCanSave() {
  const MediaLibrary = mediaLibrary();

  const existing = await MediaLibrary.getPermissionsAsync(true);
  if (existing.granted) {
    return true;
  }
  if (!existing.canAskAgain) {
    return false;
  }

  const requested = await MediaLibrary.requestPermissionsAsync(true);
  return requested.granted;
}

/**
 * Downloads a chat file and opens it in the phone's own app (user, 2026-11-29).
 *
 * <p>Through our server, not the file's public link: Cloudinary refuses PDF
 * delivery on this account, and the server checks the reader is in the chat.
 * The file is saved to the phone's download folder first, then handed to
 * whichever app reads that kind of file, never a preview of our own.
 */
export async function downloadAndOpenChatFile({
  apiBaseUrl,
  attachment,
  messageId,
  threadId,
  token,
}: {
  apiBaseUrl: string;
  attachment: ChatAttachment;
  messageId: string;
  threadId: string;
  token: string | null;
}) {
  if (Platform.OS !== "android") {
    throw new AttachmentError("Downloading files is only available on Android.");
  }
  const url = `${normalizeApiBaseUrl(apiBaseUrl)}/api/v1/chat/threads/${threadId}/messages/${messageId}/attachments/${attachment.id}/file`;
  const mimeType = attachment.contentType ?? "application/octet-stream";
  // Downloaded before on this phone: open the saved copy (user, 2026-11-29).
  const already = await savedLocation(attachment.id);
  if (already) {
    try {
      await openOnDevice(already, mimeType);
      return;
    } catch {
      // Moved or deleted since: download it again below.
      await forgetDownload(attachment.id);
    }
  }
  markDownloading(attachment.id, true);
  try {
    const cached = await downloadToCache(url, attachment.fileName ?? "file", mimeType, token ? { Authorization: `Bearer ${token}` } : undefined);
    const saved = await saveToDevice(cached);
    await rememberDownload(attachment.id, saved);
    markDownloading(attachment.id, false);
    await openOnDevice(saved, mimeType);
  } catch (error) {
    markDownloading(attachment.id, false);
    if (error instanceof DeviceFileError) {
      throw new AttachmentError(error.message);
    }
    fail("That file could not be downloaded. Try again.", error);
  }
}
