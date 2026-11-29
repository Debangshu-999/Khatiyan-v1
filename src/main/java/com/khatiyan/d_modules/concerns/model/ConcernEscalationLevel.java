package com.khatiyan.d_modules.concerns.model;

import java.time.Duration;

/**
 * Operational urgency marker for concerns waiting for real action.
 *
 * <p>Shown as Attention, Urgent and Critical (user, 2026-11-27: "Escalated" is
 * not a level). The constants stay as they are, since they are persisted in the
 * concerns table and in frozen event JSON, so the app shows {@link #displayName()}.
 *
 * <p>Two clocks feed it:
 * <ul>
 *   <li>Waiting (OPEN, UNDER_REVIEW): from when it was raised, 24h / 48h / 72h.</li>
 *   <li>Stalled (IN_PROGRESS): from when it was picked up or reopened (a status
 *       note does not restart it), Urgent at 5 days and
 *       Critical at 7 (user, 2026-11-27).</li>
 * </ul>
 */
public enum ConcernEscalationLevel {
    NONE("None"),
    ATTENTION("Attention"),
    ESCALATED("Urgent"),
    CRITICAL("Critical");

    public static final Duration ATTENTION_THRESHOLD = Duration.ofHours(24);
    public static final Duration ESCALATED_THRESHOLD = Duration.ofHours(48);
    public static final Duration CRITICAL_THRESHOLD = Duration.ofHours(72);

    /** A taken-up concern still in progress after this long is Urgent. */
    public static final Duration STALLED_URGENT_THRESHOLD = Duration.ofDays(5);
    /** And Critical after this long. */
    public static final Duration STALLED_CRITICAL_THRESHOLD = Duration.ofDays(7);

    private final String displayName;

    ConcernEscalationLevel(String displayName) {
        this.displayName = displayName;
    }

    public String displayName() {
        return displayName;
    }

    public static ConcernEscalationLevel fromWaitingAge(Duration waitingAge) {
        if (waitingAge.compareTo(CRITICAL_THRESHOLD) >= 0) {
            return CRITICAL;
        }

        if (waitingAge.compareTo(ESCALATED_THRESHOLD) >= 0) {
            return ESCALATED;
        }

        if (waitingAge.compareTo(ATTENTION_THRESHOLD) >= 0) {
            return ATTENTION;
        }

        return NONE;
    }

    /** The level for a taken-up concern in progress for {@code idle}. */
    public static ConcernEscalationLevel fromIdleAge(Duration idle) {
        if (idle.compareTo(STALLED_CRITICAL_THRESHOLD) >= 0) {
            return CRITICAL;
        }

        if (idle.compareTo(STALLED_URGENT_THRESHOLD) >= 0) {
            return ESCALATED;
        }

        return NONE;
    }
}
