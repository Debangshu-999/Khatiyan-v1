package com.khatiyan.d_modules.tenancy.event;

import java.util.UUID;

/**
 * Management left a move-in checklist dispute unanswered for 48 hours (user,
 * 2026-11-27): it confirmed itself with the tenant's version of the unanswered
 * items. The tenant and management are told.
 */
public record MoveInChecklistLapsedEvent(UUID tenancyId, UUID tenantUserId, UUID propertyId, int items) {
}
