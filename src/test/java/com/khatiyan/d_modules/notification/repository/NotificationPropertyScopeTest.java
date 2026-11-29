package com.khatiyan.d_modules.notification.repository;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.annotation.Transactional;

import com.khatiyan.d_modules.notification.model.Notification;
import com.khatiyan.d_modules.notification.model.NotificationAudience;
import com.khatiyan.d_modules.notification.model.NotificationCategory;
import com.khatiyan.d_modules.notification.model.NotificationPriority;
import com.khatiyan.d_modules.notification.model.NotificationRecipient;
import com.khatiyan.support.IntegrationTest;

/**
 * P3.10 (2026-11-27): the bell's unread count for one property, counted on the
 * server. A row for another property is left out; a row with no property
 * (account-level) counts everywhere, as the app showed it before.
 */
@IntegrationTest
@Transactional
class NotificationPropertyScopeTest {

    @Autowired private NotificationRepository notifications;
    @Autowired private NotificationRecipientRepository recipients;

    @Test
    void countsUnreadForTheChosenPropertyAndAccountLevelRowsOnly() {
        UUID owner = UUID.randomUUID();
        UUID propertyA = UUID.randomUUID();
        UUID propertyB = UUID.randomUUID();
        send(owner, Map.of("propertyId", propertyA.toString()));
        send(owner, Map.of("propertyId", propertyA.toString()));
        send(owner, Map.of("propertyId", propertyB.toString()));
        send(owner, Map.of());
        NotificationRecipient read = send(owner, Map.of("propertyId", propertyA.toString()));
        read.markRead(Instant.now());
        recipients.saveAndFlush(read);

        long count = recipients.countUnreadInPropertyScope(owner, Instant.EPOCH, NotificationAudience.MANAGEMENT.name(), propertyA.toString());

        assertThat(count).isEqualTo(3);
    }

    private NotificationRecipient send(UUID userId, Map<String, String> data) {
        Notification notification = notifications.saveAndFlush(Notification.create(
                "Title", "Body", NotificationCategory.PAYMENT, NotificationPriority.NORMAL, null, UUID.randomUUID(), data));
        return recipients.saveAndFlush(NotificationRecipient.create(notification, userId, NotificationAudience.MANAGEMENT));
    }
}
