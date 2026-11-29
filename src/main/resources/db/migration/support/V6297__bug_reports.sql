-- Report a problem (ROADMAP P5.5, 2026-11-28).
--
-- Spec: docs/superpowers/specs/2026-11-28-report-a-problem-design.md
-- Immutable from first write: a correction is a later Flyway version.
--
-- One row per report, saved before its mail to the support inbox is queued.
-- reference_code (BUG-YYYY-NNNNNN) is ours: never shown to the reporter.
-- status is set by hand until the management dashboard has a screen for it.

CREATE SCHEMA IF NOT EXISTS support;

CREATE TABLE support.bug_reports (
    id UUID PRIMARY KEY,
    reference_code VARCHAR(30) NOT NULL,
    user_id UUID NOT NULL,
    -- OWNER, MANAGER, TENANT or USER, as the app said when it was sent.
    account_type VARCHAR(20),
    -- The property the app had open, if any.
    property_id UUID,
    -- Where it happened: "module:billing", "tenancy", "other", and its label then.
    area_key VARCHAR(40) NOT NULL,
    area_label VARCHAR(80) NOT NULL,
    description TEXT NOT NULL,
    -- Up to three uploaded photo URLs, as a JSON array.
    photo_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
    app_version VARCHAR(40),
    device_model VARCHAR(80),
    os_version VARCHAR(40),
    status VARCHAR(20) NOT NULL DEFAULT 'RECEIVED',
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT uq_bug_reports_reference_code UNIQUE (reference_code),
    CONSTRAINT ck_bug_reports_status CHECK (status IN ('RECEIVED', 'FIXING', 'FIXED', 'CLOSED')),
    CONSTRAINT ck_bug_reports_description CHECK (char_length(description) BETWEEN 10 AND 2000)
);

-- The daily limit counts one person's reports in the last 24 hours.
CREATE INDEX idx_bug_reports_user_created ON support.bug_reports (user_id, created_at);
