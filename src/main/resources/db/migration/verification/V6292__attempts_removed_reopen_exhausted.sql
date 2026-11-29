-- Attempts were removed completely (user, 2026-11-28): a check no longer runs
-- out, so a tenant tries until they pass. The checks that had run out open
-- again. EXHAUSTED stays a valid value (persisted enum constants are never
-- deleted), it is simply never set any more.
UPDATE verification.verification_grants
SET status = 'PENDING', updated_at = now(), version = version + 1
WHERE status = 'EXHAUSTED';
