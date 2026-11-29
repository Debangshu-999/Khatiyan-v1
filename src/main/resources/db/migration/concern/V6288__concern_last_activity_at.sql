-- A taken-up concern escalates when nothing happens on it (2026-11-27): Urgent
-- after 5 days without an update, Critical after 7. last_activity_at is that
-- clock: picked up, reopened, or a status update. Not updated_at, which the
-- escalation sweep itself moves.
ALTER TABLE concern.concerns ADD COLUMN last_activity_at TIMESTAMPTZ;

-- Older rows: the latest of the moments we do know about.
UPDATE concern.concerns
-- updated_at only for rows in progress: the sweep never touched those, so it
-- is the time of their last real edit, a status update among them.
SET last_activity_at = GREATEST(created_at, assigned_at, in_progress_at, reopened_at,
    CASE WHEN status = 'IN_PROGRESS' THEN updated_at END);
