-- A status note does not restart a taken-up concern's stalled clock (user,
-- 2026-11-27). V6288's backfill counted updated_at on rows in progress, which a
-- note moves, so the clock is recomputed from pick-up and reopen only.
UPDATE concern.concerns
SET last_activity_at = GREATEST(created_at, assigned_at, in_progress_at, reopened_at);
