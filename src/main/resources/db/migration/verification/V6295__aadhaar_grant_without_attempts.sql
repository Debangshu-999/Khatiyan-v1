-- An Aadhaar check has no limit on tries (user, 2026-11-28): it is checked
-- offline from the tenant's e-Aadhaar, so it is stored with 0 attempts granted.
-- The old rule refused that, and creating a tenancy with an Aadhaar check failed.
-- Every other (paid) check still needs at least one attempt.
ALTER TABLE verification.verification_grants
    DROP CONSTRAINT verification_grants_attempts_granted_positive;

ALTER TABLE verification.verification_grants
    ADD CONSTRAINT verification_grants_attempts_granted_positive
        CHECK (attempts_granted > 0 OR service_code = 'AADHAAR');
