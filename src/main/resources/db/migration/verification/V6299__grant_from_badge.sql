-- A check the owner took from the tenant's Verified tenant badge (user, 2026-11-28).
--
-- Spec: docs/superpowers/specs/2026-11-28-verified-tenant-design.md
-- Immutable from first write: a correction is a later Flyway version.
--
-- Made already verified, from the badge's copy, with no attempt and no charge.
-- Kept apart so the owner's tenant profile can say "Verified tenant".

ALTER TABLE verification.verification_grants ADD COLUMN from_badge BOOLEAN NOT NULL DEFAULT false;
