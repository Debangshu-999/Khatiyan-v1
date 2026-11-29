/**
 * What a concern's escalation level is called on screen (user, 2026-11-27):
 * "Escalated" is not a level, so the second one reads Urgent. The API keeps the
 * stored names (ATTENTION, ESCALATED, CRITICAL), which never change.
 *
 * Waiting to be picked up: Attention at 24h, Urgent at 48h, Critical at 72h.
 * Taken up and still in progress: Urgent at 5 days, Critical at 7. A status
 * note does not restart it.
 */
const LABELS: Record<string, string> = {
  ATTENTION: "Attention",
  CRITICAL: "Critical",
  ESCALATED: "Urgent",
  NONE: "None",
};

export function escalationLabel(level: string | null | undefined): string {
  if (!level) return "None";
  return LABELS[level] ?? level.charAt(0) + level.slice(1).toLowerCase().replaceAll("_", " ");
}

const RANK: Record<string, number> = { ATTENTION: 1, CRITICAL: 3, ESCALATED: 2 };

export function escalationRank(level: string | null | undefined): number {
  return (level && RANK[level]) || 0;
}

/**
 * Escalated concerns on top, highest level first (user, 2026-11-27). Everything
 * else keeps the order it came in, so sort by date first and this second.
 */
export function sortEscalatedFirst<T extends { escalationLevel: string }>(concerns: readonly T[]): T[] {
  return concerns
    .map((concern, index) => ({ concern, index }))
    .sort((left, right) => escalationRank(right.concern.escalationLevel) - escalationRank(left.concern.escalationLevel) || left.index - right.index)
    .map(({ concern }) => concern);
}

type ReasonFields = {
  createdAt: string;
  inProgressAt?: string | null;
  lastActivityAt?: string | null;
  reopenedAt?: string | null;
  status: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;

function days(fromIso: string | null | undefined, now: number) {
  const from = fromIso ? Date.parse(fromIso) : NaN;
  if (Number.isNaN(from)) return null;
  const count = Math.max(1, Math.floor((now - from) / DAY_MS));
  return `${count} ${count === 1 ? "day" : "days"}`;
}

/** Why it escalated: how long it has waited, or how long it has been in progress. */
export function escalationReason(concern: ReasonFields, now: number = Date.now()): string {
  if (concern.status === "IN_PROGRESS") {
    const span = days(concern.lastActivityAt ?? concern.reopenedAt ?? concern.inProgressAt ?? concern.createdAt, now);
    return span ? `In progress for ${span}` : "In progress";
  }
  const span = days(concern.createdAt, now);
  return span ? `Waiting ${span}` : "Waiting";
}
