-- Corrects V6293 (2026-11-28). It locked the verified date of birth and gender
-- of anyone verified with ANY signed agreement, so a tenant with a signed past
-- stay and an unsigned new one was locked before signing. The rule: they lock
-- only when an agreement was signed AFTER the verification.
UPDATE auth.users u
SET identity_details_locked_at = NULL
WHERE u.identity_details_locked_at IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM compliance.tenancy_agreements a
      WHERE a.accepted_by_user_id = u.id
        AND a.status = 'ACCEPTED'
        AND a.accepted_at >= u.identity_verified_at
  );
