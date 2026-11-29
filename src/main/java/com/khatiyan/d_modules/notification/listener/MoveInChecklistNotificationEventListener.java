package com.khatiyan.d_modules.notification.listener;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.modulith.events.ApplicationModuleListener;
import org.springframework.stereotype.Component;

import com.khatiyan.d_modules.notification.NotificationModule;
import com.khatiyan.d_modules.notification.model.NotificationCategory;
import com.khatiyan.d_modules.notification.model.NotificationDeliveryMode;
import com.khatiyan.d_modules.notification.model.NotificationPriority;
import com.khatiyan.d_modules.notification.model.NotificationSubtype;
import com.khatiyan.d_modules.property.PropertyModule;
import com.khatiyan.d_modules.property.api.dto.PropertyResponse;
import com.khatiyan.d_modules.notification.model.NotificationAudience;
import com.khatiyan.d_modules.tenancy.event.MoveInChecklistDisputeReminderEvent;
import com.khatiyan.d_modules.tenancy.event.MoveInChecklistDisputedEvent;
import com.khatiyan.d_modules.tenancy.event.MoveInChecklistLapsedEvent;
import com.khatiyan.d_modules.tenancy.event.MoveInChecklistResolvedEvent;

/**
 * A disputed move-in checklist (user, 2026-11-21): management is told the moment
 * the tenant disputes it, and the tenant when it is answered.
 */
@Component
public class MoveInChecklistNotificationEventListener {

    private final NotificationModule notificationModule;
    private final PropertyModule propertyModule;

    public MoveInChecklistNotificationEventListener(NotificationModule notificationModule, PropertyModule propertyModule) {
        this.notificationModule = notificationModule;
        this.propertyModule = propertyModule;
    }

    @ApplicationModuleListener
    public void onDisputed(MoveInChecklistDisputedEvent event) {
        PropertyResponse property = propertyModule.getActiveProperty(event.propertyId());
        notificationModule.notifyUsers(
                managementRecipients(property),
                "Move-in checklist disputed",
                event.items() == 1
                        ? "A tenant disputed 1 item on their move-in checklist. Resolve it from their profile."
                        : "A tenant disputed " + event.items() + " items on their move-in checklist. Resolve them from their profile.",
                NotificationCategory.TENANCY,
                NotificationPriority.HIGH,
                NotificationSubtype.MOVE_IN_CHECKLIST_DISPUTED,
                event.tenancyId(),
                data(event.tenancyId(), event.tenantUserId(), property),
                NotificationDeliveryMode.IN_APP_AND_PUSH);
    }

    @ApplicationModuleListener
    public void onResolved(MoveInChecklistResolvedEvent event) {
        PropertyResponse property = propertyModule.getActiveProperty(event.propertyId());
        notificationModule.notifyUser(
                event.tenantUserId(),
                "Checklist dispute answered",
                "Your property answered your move-in checklist dispute. Check it and accept within 48 hours.",
                NotificationCategory.TENANCY,
                NotificationPriority.HIGH,
                NotificationSubtype.MOVE_IN_CHECKLIST_RESOLVED,
                event.tenancyId(),
                data(event.tenancyId(), event.tenantUserId(), property),
                NotificationDeliveryMode.IN_APP_AND_PUSH);
    }

    /** Every 8 hours while the dispute is open (user, 2026-11-27). */
    @ApplicationModuleListener
    public void onDisputeReminder(MoveInChecklistDisputeReminderEvent event) {
        PropertyResponse property = propertyModule.getActiveProperty(event.propertyId());
        notificationModule.notifyUsers(
                managementRecipients(property),
                "Checklist dispute waiting",
                "A tenant's move-in checklist dispute is still unanswered. Resolve it within "
                        + event.hoursLeft() + (event.hoursLeft() == 1 ? " hour" : " hours")
                        + ", or the tenant's version will stand.",
                NotificationCategory.TENANCY,
                NotificationPriority.HIGH,
                NotificationSubtype.MOVE_IN_CHECKLIST_DISPUTE_REMINDER,
                event.tenancyId(),
                data(event.tenancyId(), event.tenantUserId(), property),
                NotificationDeliveryMode.IN_APP_AND_PUSH);
    }

    /** 48 hours unanswered (user, 2026-11-27): the tenant's version stands. Both sides are told. */
    @ApplicationModuleListener
    public void onLapsed(MoveInChecklistLapsedEvent event) {
        PropertyResponse property = propertyModule.getActiveProperty(event.propertyId());
        Map<String, String> data = data(event.tenancyId(), event.tenantUserId(), property);
        notificationModule.notifyUser(
                event.tenantUserId(),
                "Move-in checklist confirmed",
                "Your property did not answer your dispute within 48 hours, so your version of the disputed items stands.",
                NotificationCategory.TENANCY,
                NotificationPriority.NORMAL,
                NotificationSubtype.MOVE_IN_CHECKLIST_LAPSED,
                event.tenancyId(),
                data,
                NotificationDeliveryMode.IN_APP_AND_PUSH,
                NotificationAudience.TENANT);
        notificationModule.notifyUsers(
                managementRecipients(property),
                "Checklist dispute closed",
                event.items() == 1
                        ? "A move-in checklist dispute went unanswered for 48 hours. The tenant's version of 1 item now stands."
                        : "A move-in checklist dispute went unanswered for 48 hours. The tenant's version of " + event.items() + " items now stands.",
                NotificationCategory.TENANCY,
                NotificationPriority.HIGH,
                NotificationSubtype.MOVE_IN_CHECKLIST_LAPSED,
                event.tenancyId(),
                data,
                NotificationDeliveryMode.IN_APP_AND_PUSH,
                NotificationAudience.MANAGEMENT);
    }

    private static Map<String, String> data(UUID tenancyId, UUID tenantUserId, PropertyResponse property) {
        Map<String, String> data = new LinkedHashMap<>();
        data.put("tenancyId", tenancyId.toString());
        data.put("tenantUserId", tenantUserId.toString());
        data.put("propertyId", property.id().toString());
        data.put("propertyName", property.name());
        return data;
    }

    private List<UUID> managementRecipients(PropertyResponse property) {
        List<UUID> recipients = new ArrayList<>();
        recipients.add(property.ownerId());
        recipients.addAll(propertyModule.findActiveManagerUserIds(property.id()));
        return recipients.stream().distinct().toList();
    }
}
