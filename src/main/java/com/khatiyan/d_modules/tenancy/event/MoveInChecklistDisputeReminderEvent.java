package com.khatiyan.d_modules.tenancy.event;

import java.util.UUID;

/**
 * A move-in checklist dispute is still unanswered (user, 2026-11-27): management
 * is reminded every 8 hours until the 48 hours run out.
 */
public record MoveInChecklistDisputeReminderEvent(UUID tenancyId, UUID tenantUserId, UUID propertyId, long hoursLeft) {
}
