package com.khatiyan.d_modules.notification.model;

import java.util.List;
import java.util.UUID;

/**
 * Provider-neutral push payload prepared from a durable push job.
 *
 * <p>{@code recipientId} travels with the push so a tap can mark that very
 * notification read.
 */
public record PushNotificationCommand(
    UUID pushNotificationId,
    UUID recipientId,
    UUID userId,
    String title,
    String body,
    NotificationCategory category,
    NotificationPriority priority,
    UUID sourceId,
    List<String> providerTokens
) {
}
