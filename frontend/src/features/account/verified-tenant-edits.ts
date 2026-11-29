/**
 * Edits that cost the Verified tenant badge (user, 2026-11-28): any change to
 * name, date of birth or gender while no tenancy locks them. Saving the same
 * values is not a change, and a name differing only in case or spacing is the
 * same name. Plain functions, so a test can run them.
 */

export const BADGE_EDIT_WARNING =
  "Changing this removes your Verified tenant badge. You'll need to verify again to get it back.";

export function sameName(left: string | null | undefined, right: string | null | undefined): boolean {
  const tidy = (name: string | null | undefined) => (name ?? "").trim().replace(/\s+/g, " ").toLowerCase();
  return tidy(left) === tidy(right);
}

type Held = {
  detailsLocked: boolean;
  verifiedTenant: unknown | null;
  fullName: string;
  dateOfBirth: string | null;
  gender: string | null;
};

/** Whether saving `next` would remove the badge, so it should be warned about first. */
export function badgeAtRisk(
  held: Held | null | undefined,
  next: { fullName?: string; dateOfBirth?: string | null; gender?: string | null },
): boolean {
  if (!held || !held.verifiedTenant || held.detailsLocked) return false;
  if (next.fullName !== undefined && !sameName(next.fullName, held.fullName)) return true;
  if (next.dateOfBirth !== undefined && (next.dateOfBirth ?? null) !== (held.dateOfBirth ?? null)) return true;
  if (next.gender !== undefined && (next.gender ?? null) !== (held.gender ?? null)) return true;
  return false;
}
