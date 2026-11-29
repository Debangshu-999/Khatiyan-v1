/**
 * Picking a person's number from the phone's contacts (user, 2026-11-15), for the
 * tenant and manager lookups. The phone's own picker opens, the owner chooses one
 * person, and only that person's name and numbers reach the app. Nothing is
 * stored or sent anywhere but the lookup the number goes to anyway.
 *
 * The rules live here, apart from the native calls, so they can be tested.
 */

export type PickedNumber = { label: string; phone: string };

/** A 10-digit Indian mobile from however a contact stores it, or null. */
export function indianMobileFrom(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  else if (digits.length === 13 && digits.startsWith("091")) digits = digits.slice(3);
  // A raw "+" with another country code stays foreign: only 91 is stripped above.
  if (raw.trim().startsWith("+") && !raw.replace(/\s/g, "").startsWith("+91")) return null;
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

/** "Mobile", "Work", or the contact's own label, for the chooser. */
function labelOf(label: string | null | undefined): string {
  if (!label) return "Phone";
  const clean = label.replace(/^_\$!<|>!\$_$/g, "").trim();
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase() : "Phone";
}

/**
 * The picked contact's usable numbers: Indian mobiles only, each once, in the
 * contact's own order.
 */
export function usableNumbers(phones: { label?: string | null; number?: string | null }[]): PickedNumber[] {
  const seen = new Set<string>();
  const out: PickedNumber[] = [];
  for (const entry of phones) {
    const phone = indianMobileFrom(entry.number);
    if (!phone || seen.has(phone)) continue;
    seen.add(phone);
    out.push({ label: labelOf(entry.label), phone });
  }
  return out;
}

export type ContactPick =
  | { kind: "cancelled" }
  | { kind: "denied"; canAskAgain: boolean }
  | { kind: "no-number"; name: string }
  | { kind: "one"; name: string; phone: string }
  | { kind: "several"; name: string; numbers: PickedNumber[] };

/** What the pick comes to, from the contact's name and stored numbers. */
export function settlePick(name: string, phones: { label?: string | null; number?: string | null }[]): ContactPick {
  const numbers = usableNumbers(phones);
  if (numbers.length === 0) return { kind: "no-number", name };
  if (numbers.length === 1) return { kind: "one", name, phone: numbers[0].phone };
  return { kind: "several", name, numbers };
}
