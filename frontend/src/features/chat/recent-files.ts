import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

/**
 * The attach sheet's Recent files (user, 2026-11-29): the documents this phone
 * last picked to send in a chat, newest first, ten at most.
 *
 * <p>Android does not let an app list every recent file on the phone without
 * broad storage access, so this is Khatiyan's own list. Each pick is copied into
 * the app's own folder, so tapping a recent file sends it again even after the
 * picker's temporary copy is gone.
 */
export type RecentFile = { id: string; name: string; mimeType: string; size: number | null; uri: string; addedAt: number };

const KEY = "khatiyan.recentChatFiles";
const LIMIT = 10;

let files: RecentFile[] = [];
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
    files = raw ? (JSON.parse(raw) as RecentFile[]) : [];
    publish();
  } catch {
    files = [];
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  void load();
  return () => {
    listeners.delete(listener);
  };
}

export function useRecentFiles() {
  return useSyncExternalStore(subscribe, () => files, () => files);
}

function fileSystem() {
  return require("expo-file-system/legacy") as typeof import("expo-file-system/legacy");
}

/** Keeps copies of the picked files, newest first, dropping the oldest past ten. */
export async function rememberRecentFiles(picked: { name: string; mimeType?: string | null; size?: number | null; uri: string }[]) {
  await load();
  let FileSystem: ReturnType<typeof fileSystem>;
  try {
    FileSystem = fileSystem();
  } catch {
    return;
  }
  const folder = `${FileSystem.documentDirectory}recent-files/`;
  try {
    await FileSystem.makeDirectoryAsync(folder, { intermediates: true });
  } catch {
    // Already there.
  }
  const added: RecentFile[] = [];
  for (const file of picked) {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const target = `${folder}${id}-${file.name.replace(/[/\\:*?"<>|]/g, "_")}`;
    try {
      await FileSystem.copyAsync({ from: file.uri, to: target });
      added.push({ addedAt: Date.now(), id, mimeType: file.mimeType ?? "application/octet-stream", name: file.name, size: file.size ?? null, uri: target });
    } catch {
      // A file that could not be copied just is not kept as recent.
    }
  }
  if (added.length === 0) return;
  // The same name picked again replaces its older copy.
  const names = new Set(added.map((file) => file.name));
  const kept = [...added, ...files.filter((file) => !names.has(file.name))];
  const dropped = [...kept.slice(LIMIT), ...files.filter((file) => names.has(file.name))];
  files = kept.slice(0, LIMIT);
  publish();
  for (const old of dropped) {
    try {
      await FileSystem.deleteAsync(old.uri, { idempotent: true });
    } catch {
      // Left behind; harmless.
    }
  }
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(files));
  } catch {
    // The list lasts for this session at least.
  }
}
