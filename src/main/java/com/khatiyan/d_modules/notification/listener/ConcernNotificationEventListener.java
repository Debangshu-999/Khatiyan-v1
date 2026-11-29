package com.khatiyan.d_modules.notification.listener;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Component;
import org.springframework.modulith.events.ApplicationModuleListener;

import com.khatiyan.d_modules.concerns.event.ConcernAssignedEvent;
import com.khatiyan.d_modules.concerns.event.ConcernEscalationReminderEvent;
import com.khatiyan.d_modules.concerns.event.ConcernRaisedEvent;
import com.khatiyan.d_modules.concerns.event.ConcernReopenedEvent;
import com.khatiyan.d_modules.concerns.event.ConcernResolvedEvent;
import com.khatiyan.d_modules.concerns.event.ConcernStatusChangedEvent;
import com.khatiyan.d_modules.concerns.model.ConcernStatus;
import com.khatiyan.d_modules.notification.NotificationModule;
import com.khatiyan.d_modules.notification.model.NotificationCategory;
import com.khatiyan.d_modules.notification.model.NotificationDeliveryMode;
import com.khatiyan.d_modules.notification.model.NotificationPriority;
import com.khatiyan.d_modules.notification.model.NotificationSubtype;
import com.khatiyan.d_modules.property.PropertyModule;
import com.khatiyan.d_modules.property.api.dto.PropertyResponse;

/**
 * Converts committed concern lifecycle events into user-facing notifications.
 */
@Component
public class ConcernNotificationEventListener {

    private final NotificationModule notificationModule;
    private final PropertyModule propertyModule;
    private final NotificationReferenceCodes codes;

    public ConcernNotificationEventListener(
            NotificationModule notificationModule,
            PropertyModule propertyModule,
            NotificationReferenceCodes codes) {
        this.notificationModule = notificationModule;
        this.propertyModule = propertyModule;
        this.codes = codes;
    }

    @ApplicationModuleListener
    public void onConcernRaised(ConcernRaisedEvent event) {
        PropertyResponse property = propertyModule.getActiveProperty(event.propertyId());
        Map<String, String> data = baseConcernData(event.concernId(), property, event.title());
        data.put("raisedByUserId", event.raisedByUserId().toString());

        notificationModule.notifyUsers(
                adminRecipients(property),
                "New concern raised",
                "A tenant raised a concern: " + event.title(),
                NotificationCategory.CONCERN,
                NotificationPriority.NORMAL,
                NotificationSubtype.CONCERN_RAISED,
                event.concernId(),
                data,
                NotificationDeliveryMode.IN_APP_AND_PUSH);
    }

    @ApplicationModuleListener
    public void onConcernAssigned(ConcernAssignedEvent event) {
        PropertyResponse property = propertyModule.getActiveProperty(event.propertyId());
        Map<String, String> data = baseConcernData(event.concernId(), property, event.title());
        data.put("assignedToUserId", event.assignedToUserId().toString());
        data.put("assignedByUserId", event.assignedByUserId().toString());

        notificationModule.notifyUser(
                event.assignedToUserId(),
                "Concern assigned",
                "A concern has been assigned to you: " + event.title(),
                NotificationCategory.CONCERN,
                NotificationPriority.NORMAL,
                NotificationSubtype.CONCERN_ASSIGNED,
                event.concernId(),
                data,
                NotificationDeliveryMode.IN_APP_AND_PUSH);
    }

    @ApplicationModuleListener
    public void onConcernStatusChanged(ConcernStatusChangedEvent event) {
        if (event.status() != ConcernStatus.UNDER_REVIEW
                && event.status() != ConcernStatus.IN_PROGRESS
                && event.status() != ConcernStatus.OPEN) {
            return;
        }

        PropertyResponse property = propertyModule.getActiveProperty(event.propertyId());
        Map<String, String> data = baseConcernData(event.concernId(), property, event.title());
        data.put("raisedByUserId", event.raisedByUserId().toString());
        data.put("actorUserId", event.actorUserId().toString());
        if (event.assignedToUserId() != null) {
            data.put("assignedToUserId", event.assignedToUserId().toString());
        }
        data.put("status", event.status().name());

        notificationModule.notifyUser(
                event.raisedByUserId(),
                concernStatusTitle(event.status()),
                concernStatusBody(event),
                NotificationCategory.CONCERN,
                NotificationPriority.NORMAL,
                concernStatusSubtype(event.status()),
                event.concernId(),
                data,
                NotificationDeliveryMode.IN_APP_AND_PUSH);
    }

    private NotificationSubtype concernStatusSubtype(ConcernStatus status) {
        if (status == ConcernStatus.OPEN) {
            return NotificationSubtype.CONCERN_RELEASED;
        }
        if (status == ConcernStatus.UNDER_REVIEW) {
            return NotificationSubtype.CONCERN_UNDER_REVIEW;
        }
        return NotificationSubtype.CONCERN_IN_PROGRESS;
    }

    private String concernStatusTitle(ConcernStatus status) {
        if (status == ConcernStatus.OPEN) {
            return "Concern returned to queue";
        }
        if (status == ConcernStatus.UNDER_REVIEW) {
            return "Concern under review";
        }
        return "Concern in progress";
    }

    private String concernStatusBody(ConcernStatusChangedEvent event) {
        if (event.status() == ConcernStatus.OPEN) {
            return "Your concern was released back to the property queue: " + event.title();
        }
        if (event.status() == ConcernStatus.UNDER_REVIEW) {
            return "Your concern is now under review: " + event.title();
        }
        return "Your concern is now in progress: " + event.title();
    }

    @ApplicationModuleListener
    public void onConcernResolved(ConcernResolvedEvent event) {
        PropertyResponse property = propertyModule.getActiveProperty(event.propertyId());
        Map<String, String> data = baseConcernData(event.concernId(), property, event.title());
        data.put("raisedByUserId", event.raisedByUserId().toString());
        data.put("resolvedByUserId", event.resolvedByUserId().toString());

        notificationModule.notifyUser(
                event.raisedByUserId(),
                "Concern resolved",
                "Your concern was marked resolved: " + event.title(),
                NotificationCategory.CONCERN,
                NotificationPriority.NORMAL,
                NotificationSubtype.CONCERN_RESOLVED,
                event.concernId(),
                data,
                NotificationDeliveryMode.IN_APP_AND_PUSH);
    }

    @ApplicationModuleListener
    public void onConcernReopened(ConcernReopenedEvent event) {
        PropertyResponse property = propertyModule.getActiveProperty(event.propertyId());
        Map<String, String> data = baseConcernData(event.concernId(), property, event.title());
        data.put("raisedByUserId", event.raisedByUserId().toString());
        data.put("assignedToUserId", event.assignedToUserId().toString());

        List<UUID> recipients = new ArrayList<>(adminRecipients(property));
        recipients.add(event.assignedToUserId());

        notificationModule.notifyUsers(
                recipients.stream().distinct().toList(),
                "Concern reopened",
                "A resolved concern was reopened: " + event.title(),
                NotificationCategory.CONCERN,
                NotificationPriority.HIGH,
                NotificationSubtype.CONCERN_REOPENED,
                event.concernId(),
                data,
                NotificationDeliveryMode.IN_APP_AND_PUSH);
    }

    /**
     * The person working on an escalated concern and the owner, three times a
     * day until it is resolved (user, 2026-11-27).
     */
    @ApplicationModuleListener
    public void onConcernEscalationReminder(ConcernEscalationReminderEvent event) {
        PropertyResponse property = propertyModule.getActiveProperty(event.propertyId());
        Map<String, String> data = baseConcernData(event.concernId(), property, event.title());
        data.put("escalationLevel", event.level().name());
        data.put("escalationLabel", event.level().displayName());
        if (event.assignedToUserId() != null) {
            data.put("assignedToUserId", event.assignedToUserId().toString());
        }

        List<UUID> recipients = new ArrayList<>();
        if (event.assignedToUserId() != null) {
            recipients.add(event.assignedToUserId());
        }
        recipients.add(property.ownerId());

        notificationModule.notifyUsers(
                recipients.stream().distinct().toList(),
                event.level().displayName() + " concern still in progress",
                "Resolve it or post a status note: " + event.title(),
                NotificationCategory.CONCERN,
                NotificationPriority.HIGH,
                NotificationSubtype.CONCERN_ESCALATION_REMINDER,
                event.concernId(),
                data,
                NotificationDeliveryMode.IN_APP_AND_PUSH);
    }

    private Map<String, String> baseConcernData(UUID concernId, PropertyResponse property, String concernTitle) {
        Map<String, String> data = new LinkedHashMap<>();
        data.put("concernId", concernId.toString());
        codes.putConcern(data, concernId);
        data.put("propertyId", property.id().toString());
        data.put("propertyName", property.name());
        if (concernTitle != null) {
            data.put("concernTitle", concernTitle);
        }
        return data;
    }

    private List<UUID> adminRecipients(PropertyResponse property) {
        List<UUID> recipients = new ArrayList<>();
        recipients.add(property.ownerId());
        recipients.addAll(propertyModule.findActiveManagerUserIds(property.id()));
        return recipients.stream()
                .distinct()
                .toList();
    }
}
