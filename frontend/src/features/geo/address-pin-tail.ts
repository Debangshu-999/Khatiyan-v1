/**
 * Splits an Indian pin code off the end of an address, so a one-line label can
 * cut the long body with "…" and still show the pin code (user, 2026-11-27).
 */
export function splitPinCodeTail(address: string): { body: string; pinCode: string | null } {
  const match = /^(.*?)[\s,]*\b(\d{6})\s*$/.exec(address.trim());
  if (!match) {
    return { body: address.trim(), pinCode: null };
  }
  return { body: match[1], pinCode: match[2] };
}
