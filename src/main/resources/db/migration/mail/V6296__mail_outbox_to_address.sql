-- A mail can go to a fixed address, not only to a user (2026-11-28).
--
-- Report a problem mails each report to the support inbox, which is no user of
-- the app. Such a row carries to_address and no user_id. A user's mail is as
-- before: no address kept, the verified one read when it goes.
-- Immutable from first write: a correction is a later Flyway version.

ALTER TABLE mail.outbox ADD COLUMN to_address VARCHAR(254);
ALTER TABLE mail.outbox ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE mail.outbox ADD CONSTRAINT chk_outbox_recipient CHECK (user_id IS NOT NULL OR to_address IS NOT NULL);
