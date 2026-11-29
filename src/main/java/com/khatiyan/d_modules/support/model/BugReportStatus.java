package com.khatiyan.d_modules.support.model;

/**
 * Where a report stands, for us. Set in the database until the management
 * dashboard has a screen for it. Persisted by name: never delete a constant.
 */
public enum BugReportStatus {
    RECEIVED,
    FIXING,
    FIXED,
    CLOSED
}
