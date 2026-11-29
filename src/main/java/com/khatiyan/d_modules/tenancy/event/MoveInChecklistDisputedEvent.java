package com.khatiyan.d_modules.tenancy.event;

import java.util.UUID;

/** A tenant disputed items on their move-in checklist (2026-11-21): management is told. */
public record MoveInChecklistDisputedEvent(UUID tenancyId, UUID tenantUserId, UUID propertyId, int items) {
}
