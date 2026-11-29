package com.khatiyan.d_modules.tenancy.model;

/**
 * How management answered one disputed move-in item (2026-11-21). Persisted by
 * name. Never delete a constant.
 */
public enum DisputeResolution {
    /** Its condition or photos were changed. The first recording is kept beside them. */
    CORRECTED,
    /** Left as recorded, with management's reason when they gave one. */
    KEPT,
    /** Not answered within 48 hours of the dispute (user, 2026-11-27): the tenant's version stands. */
    LAPSED
}
