import { useSyncExternalStore } from "react";

/**
 * How far up from the screen's bottom edge the focused screen's pinned footer
 * reaches, so a toast can sit just above it (user, 2026-11-27).
 *
 * <p>A footer reports itself while its screen is focused and clears itself on
 * blur, so a footer on a screen further back in the stack never lifts a toast.
 * The tallest reported bar wins.
 */
const bars = new Map<string, number>();
const listeners = new Set<() => void>();

export function setBottomBar(id: string, height: number | null) {
  if (height == null || height <= 0) {
    if (!bars.delete(id)) return;
  } else {
    if (bars.get(id) === height) return;
    bars.set(id, height);
  }
  listeners.forEach((listener) => listener());
}

export function bottomBarHeight() {
  let tallest = 0;
  bars.forEach((height) => {
    tallest = Math.max(tallest, height);
  });
  return tallest;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useBottomBarHeight() {
  return useSyncExternalStore(subscribe, bottomBarHeight, bottomBarHeight);
}
