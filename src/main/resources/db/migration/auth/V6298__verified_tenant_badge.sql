-- The Verified tenant badge (user, 2026-11-28).
--
-- Spec: docs/superpowers/specs/2026-11-28-verified-tenant-design.md
-- Immutable from first write: a correction is a later Flyway version.
--
-- The badge is identity_verified_at (null = none). These columns are its own
-- copy of what the Aadhaar said, which an owner reuses and signing compares
-- with, and the Aadhaar's last four, kept after a badge is lost so a later
-- check must be the same Aadhaar (one mobile can serve a whole family).
-- identity_details_locked_at now locks the name too, from signing to the end
-- of the tenancy.

ALTER TABLE auth.users ADD COLUMN verified_full_name VARCHAR(200);
ALTER TABLE auth.users ADD COLUMN verified_date_of_birth DATE;
ALTER TABLE auth.users ADD COLUMN verified_gender VARCHAR(20);
ALTER TABLE auth.users ADD COLUMN verified_aadhaar_last_four VARCHAR(4);

-- Accounts verified before this change keep their badge: their name was locked
-- at verification, so the profile still holds the verified values.
UPDATE auth.users
SET verified_full_name = full_name,
    verified_date_of_birth = date_of_birth,
    verified_gender = CASE WHEN identity_gender_verified THEN gender END
WHERE identity_verified_at IS NOT NULL;
