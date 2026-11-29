package com.khatiyan.d_modules.concerns.event;

import java.util.UUID;

import com.khatiyan.d_modules.concerns.model.ConcernEscalationLevel;

/**
 * A reminder about an escalated concern someone has taken up and not resolved
 * (user, 2026-11-27). Published three times a day by the concern scheduler, one
 * per concern, for as long as it stays in progress with a level.
 */
public record ConcernEscalationReminderEvent(
    UUID concernId,
    UUID propertyId,
    UUID assignedToUserId,
    ConcernEscalationLevel level,
    String title
) {
}
