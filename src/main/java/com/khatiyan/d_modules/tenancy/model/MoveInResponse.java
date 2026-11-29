package com.khatiyan.d_modules.tenancy.model;

/**
 * What the tenant said about their move-in checklist (2026-10-29). Persisted
 * by name. Never delete a constant.
 */
public enum MoveInResponse {
    /** Not answered yet. After 48 hours it reads as accepted. */
    PENDING,
    /** "Looks right". */
    ACCEPTED,
    /** They wrote down a difference. Superseded by DISPUTED (2026-11-21), kept for old rows. */
    NOTED,
    /**
     * They picked the items that are not as recorded, a reason each (2026-11-21).
     * Frozen: no auto-accept, no damage against them, until management resolves it.
     */
    DISPUTED,
    /** Management answered every disputed item. The tenant accepts, or it counts as accepted 48 hours on. */
    RESOLVED,
    /**
     * Management left the dispute unanswered for 48 hours (user, 2026-11-27): the
     * checklist confirmed itself with the tenant's version of every unanswered
     * item. Final, like ACCEPTED.
     */
    LAPSED
}
