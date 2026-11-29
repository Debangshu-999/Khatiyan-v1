/**
 * One key per press of a Send code button (user, 2026-11-27).
 *
 * A double tap or a retry after a slow network sends the same request again
 * within moments. Giving both the same Idempotency-Key lets the server answer the
 * repeat with the first answer instead of "Please wait before requesting another
 * code", and send no second code. A deliberate resend comes after the server's
 * 30 second gap, so it is a new press with a new key.
 */
export const PRESS_WINDOW_MS = 20_000;

const presses = new Map<string, { key: string; at: number }>();

/** The press's key for this send: the same within the window, a new one after it. */
export function pressKey(scope: string, now: number = Date.now()): string {
  const last = presses.get(scope);
  if (last && now - last.at < PRESS_WINDOW_MS) {
    return last.key;
  }
  const key = `${now.toString(36)}-${Math.random().toString(36).slice(2, 12)}-${Math.random().toString(36).slice(2, 12)}`;
  presses.set(scope, { at: now, key });
  return key;
}

/** The header, for a request that sends a code. */
export function idempotent(scope: string): Record<string, string> {
  return { "Idempotency-Key": pressKey(scope) };
}
