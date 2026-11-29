-- The verified date of birth and gender lock at signing, not at verification
-- (user, 2026-11-28). Until a tenant signs, they stay editable, and signing
-- refuses them if they moved off the verified copy the check kept.
ALTER TABLE auth.users
    ADD COLUMN identity_details_locked_at TIMESTAMPTZ;

COMMENT ON COLUMN auth.users.identity_details_locked_at IS
    'When the verified date of birth and gender were locked: at signing the agreement. Null = still editable.';

-- Verified accounts that have already signed stay locked as they were.
UPDATE auth.users u
SET identity_details_locked_at = u.identity_verified_at
WHERE u.identity_verified_at IS NOT NULL
  AND EXISTS (
      SELECT 1 FROM compliance.tenancy_agreements a
      WHERE a.accepted_by_user_id = u.id AND a.status = 'ACCEPTED'
  );
