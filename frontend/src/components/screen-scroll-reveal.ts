import { createContext, useContext, useEffect } from "react";
import type { View } from "react-native";

/**
 * Scrolls the screen so a view comes into sight: its top if it is taller than
 * the room, otherwise all of it. `bottom` is what a pinned footer covers.
 * Given by `ScreenScrollView` to everything inside it (user, 2026-11-21: a
 * picked room scrolls down to the card that opens under it).
 */
export type RevealView = (view: View | null, options?: { bottom?: number; margin?: number }) => void;

export const ScreenScrollRevealContext = createContext<RevealView | null>(null);

/** The screen's own reveal, or a no-op outside a `ScreenScrollView`. */
export function useRevealInScreen(): RevealView {
  return useContext(ScreenScrollRevealContext) ?? (() => {});
}

/**
 * Reveals `target` each time `when` turns true, then calls `onDone`. Rendered
 * inside the page, so a screen that draws its own `ScreenScrollView` (and so sits
 * outside its context) can still ask for it.
 */
export function RevealWhen({ bottom, onDone, target, when }: {
  bottom?: number;
  onDone: () => void;
  target: { current: View | null };
  when: boolean;
}) {
  const reveal = useRevealInScreen();
  useEffect(() => {
    if (!when) return;
    onDone();
    reveal(target.current, { bottom });
  }, [bottom, onDone, reveal, target, when]);
  return null;
}
