-- A move-in checklist dispute the property leaves unanswered (user, 2026-11-27).
-- Management is reminded every 8 hours, and 48 hours after the dispute the
-- checklist confirms itself with the tenant's version of every unanswered item:
-- tenant_response LAPSED, resolved_at the moment it lapsed, no resolver.

ALTER TABLE tenancy.move_in_checklists
    ADD COLUMN dispute_reminded_at timestamptz;

ALTER TABLE tenancy.move_in_checklists DROP CONSTRAINT chk_move_in_response;
ALTER TABLE tenancy.move_in_checklists ADD CONSTRAINT chk_move_in_response CHECK (
    (tenant_response = 'PENDING' AND responded_at IS NULL AND tenant_note IS NULL AND disputed_at IS NULL)
    OR (tenant_response = 'ACCEPTED' AND responded_at IS NOT NULL AND tenant_note IS NULL)
    OR (tenant_response = 'NOTED' AND responded_at IS NOT NULL AND tenant_note IS NOT NULL)
    OR (tenant_response = 'DISPUTED' AND disputed_at IS NOT NULL AND resolved_at IS NULL)
    OR (tenant_response = 'RESOLVED' AND disputed_at IS NOT NULL AND resolved_at IS NOT NULL
        AND resolved_by_user_id IS NOT NULL)
    OR (tenant_response = 'LAPSED' AND disputed_at IS NOT NULL AND resolved_at IS NOT NULL
        AND resolved_by_user_id IS NULL));

-- Speeds the sweep that finds open disputes.
CREATE INDEX IF NOT EXISTS idx_move_in_checklists_disputed
    ON tenancy.move_in_checklists (disputed_at)
    WHERE tenant_response = 'DISPUTED';
