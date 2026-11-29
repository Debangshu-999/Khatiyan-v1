import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

/**
 * Which chat files this phone has downloaded, and where each went (user,
 * 2026-11-29): a file card shows a down arrow until then, and a second tap opens
 * the saved copy instead of downloading again.
 *
 * <p>Kept on the phone, by attachment id. Loaded once, then held in memory so
 * every card re-renders the moment a download finishes.
 */
const KEY = "khatiyan.downloadedChatFiles";

let saved: Record<string, string> = {};
/** Files downloading right now, for the spinner on the arrow (user, 2026-11-29). */
let inProgress = new Set<string>();
let loaded = false;
const listeners = new Set<() => void>();

function publish() {
  listeners.forEach((listener) => listener());
}

async function load() {
  if (loaded) return;
  loaded = true;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    saved = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    publish();
  } catch {
    saved = {};
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  void load();
  return () => {
    listeners.delete(listener);
  };
}

/** True once this phone has downloaded that attachment. */
export function useIsDownloaded(attachmentId: string) {
  return useSyncExternalStore(subscribe, () => Boolean(saved[attachmentId]), () => false);
}

/** True while that attachment is downloading. */
export function useIsDownloading(attachmentId: string) {
  return useSyncExternalStore(subscribe, () => inProgress.has(attachmentId), () => false);
}

export function markDownloading(attachmentId: string, downloading: boolean) {
  const next = new Set(inProgress);
  if (downloading) next.add(attachmentId);
  else next.delete(attachmentId);
  inProgress = next;
  publish();
}

/** Where a downloaded attachment was saved, if it was. */
export async function savedLocation(attachmentId: string): Promise<string | null> {
  await load();
  return saved[attachmentId] ?? null;
}

export async function rememberDownload(attachmentId: string, uri: string) {
  await load();
  saved = { ...saved, [attachmentId]: uri };
  publish();
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    // Remembering is a convenience: the file is saved either way.
  }
}

export async function forgetDownload(attachmentId: string) {
  await load();
  if (!saved[attachmentId]) return;
  const { [attachmentId]: _gone, ...rest } = saved;
  saved = rest;
  publish();
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    // Nothing more to do.
  }
}
