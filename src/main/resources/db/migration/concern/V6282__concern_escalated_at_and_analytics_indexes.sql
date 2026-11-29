-- Concerns analytics (P1.2, 2026-11-25).
--
-- When a concern first escalated (Attention or above). Never cleared: resolving
-- resets escalation_level to NONE, so the level alone could not say a resolved
-- concern had ever escalated.
ALTER TABLE concern.concerns ADD COLUMN escalated_at TIMESTAMPTZ;

-- The best that can be recovered for older rows: concerns escalated right now.
UPDATE concern.concerns SET escalated_at = updated_at WHERE escalation_level <> 'NONE';

-- The analytics queries count by raised day and by resolved day, per property.
CREATE INDEX IF NOT EXISTS idx_concerns_property_created ON concern.concerns (property_id, created_at);
CREATE INDEX IF NOT EXISTS idx_concerns_property_resolved ON concern.concerns (property_id, resolved_at)
    WHERE resolved_at IS NOT NULL;
