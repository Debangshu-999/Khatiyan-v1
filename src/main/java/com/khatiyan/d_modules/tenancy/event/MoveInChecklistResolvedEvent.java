package com.khatiyan.d_modules.tenancy.event;

import java.util.UUID;

/** Management answered every disputed item (2026-11-21): the tenant is told to check and accept. */
public record MoveInChecklistResolvedEvent(UUID tenancyId, UUID tenantUserId, UUID propertyId) {
}
