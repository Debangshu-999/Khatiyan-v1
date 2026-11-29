-- Disputes on a move-in checklist (user, 2026-11-21). The tenant picks the items
-- that are not as recorded, with a reason each and an optional photo; management
-- corrects or keeps each one; the tenant then accepts, or it counts as accepted
-- 48 hours after the resolution. One round only. While disputed the checklist is
-- frozen: no auto-accept, and no damage recorded against the tenant.

ALTER TABLE tenancy.move_in_checklists
    ADD COLUMN disputed_at          timestamptz,
    ADD COLUMN resolved_at          timestamptz,
    ADD COLUMN resolved_by_user_id  uuid;

ALTER TABLE tenancy.move_in_checklists DROP CONSTRAINT chk_move_in_response;
ALTER TABLE tenancy.move_in_checklists ADD CONSTRAINT chk_move_in_response CHECK (
    (tenant_response = 'PENDING' AND responded_at IS NULL AND tenant_note IS NULL AND disputed_at IS NULL)
    OR (tenant_response = 'ACCEPTED' AND responded_at IS NOT NULL AND tenant_note IS NULL)
    OR (tenant_response = 'NOTED' AND responded_at IS NOT NULL AND tenant_note IS NOT NULL)
    OR (tenant_response = 'DISPUTED' AND disputed_at IS NOT NULL AND resolved_at IS NULL)
    OR (tenant_response = 'RESOLVED' AND disputed_at IS NOT NULL AND resolved_at IS NOT NULL
        AND resolved_by_user_id IS NOT NULL));

-- Per item: the tenant's reason and photo, and how it was resolved. The original
-- condition and photos are kept beside the corrected ones, never overwritten.
ALTER TABLE tenancy.move_in_checklist_items
    ADD COLUMN dispute_reason       varchar(300),
    ADD COLUMN dispute_photo_url    text,
    ADD COLUMN resolution           varchar(10),
    ADD COLUMN resolution_note      varchar(300),
    ADD COLUMN original_condition   varchar(10),
    ADD COLUMN original_photo_urls  jsonb;
