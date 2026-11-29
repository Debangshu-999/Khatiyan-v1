import { useEffect, useId, useLayoutEffect, useSyncExternalStore, type ReactNode } from "react";

import { PinnedFooter } from "@/components/pinned-footer";

/**
 * A footer for content that lives inside a scroller (user, 2026-11-28: the
 * Aadhaar check's buttons fixed at the foot of the Tenancy screen).
 *
 * <p>A {@link PinnedFooter} is absolutely positioned, so drawn inside a
 * ScrollView it scrolls away with the content. The content hands its buttons
 * here with {@link useFooterSlot}, and a {@link FooterSlotHost} outside the
 * scroller draws them. Only the host re-renders when they change: it is a
 * sibling of the content, never its parent, so there is no render loop.
 */
let current: { id: string; node: ReactNode } | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function publish(next: { id: string; node: ReactNode } | null) {
  current = next;
  listeners.forEach((listener) => listener());
}

/** Puts these buttons in the pinned footer while the caller is mounted. Null takes them away. */
export function useFooterSlot(node: ReactNode | null) {
  const id = useId();
  // Every render, so the buttons carry the caller's latest state and handlers.
  useLayoutEffect(() => {
    if (node === null) {
      if (current?.id === id) publish(null);
      return;
    }
    publish({ id, node });
  });
  useEffect(
    () => () => {
      if (current?.id === id) publish(null);
    },
    [id],
  );
}

/** Whether something is in the footer, for the scroller's bottom clearance. */
export function useFooterSlotFilled() {
  return useSyncExternalStore(subscribe, () => current !== null, () => false);
}

/** Draws whatever is in the slot as a bare pinned footer. Place it outside the scroller. */
export function FooterSlotHost() {
  const node = useSyncExternalStore(subscribe, () => current?.node ?? null, () => null);
  // Solid, so the content never shows under the buttons (user, 2026-11-29).
  return node ? <PinnedFooter bare solid>{node}</PinnedFooter> : null;
}
