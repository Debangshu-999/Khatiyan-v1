package com.khatiyan.d_modules.notification.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import com.khatiyan.c_shared.concurrency.RecordByRecord;
import com.khatiyan.d_modules.notification.model.Notification;
import com.khatiyan.d_modules.notification.model.NotificationCategory;
import com.khatiyan.d_modules.notification.model.NotificationDeliveryMode;
import com.khatiyan.d_modules.notification.model.NotificationPriority;
import com.khatiyan.d_modules.notification.model.NotificationSubtype;
import com.khatiyan.d_modules.notification.repository.NotificationDeviceTokenRepository;
import com.khatiyan.d_modules.notification.repository.NotificationRecipientRepository;
import com.khatiyan.d_modules.notification.repository.NotificationRepository;
import com.khatiyan.d_modules.notification.repository.PushNotificationRepository;
import com.khatiyan.d_modules.property.PropertyModule;
import com.khatiyan.d_modules.property.api.dto.PropertyResponse;
import com.khatiyan.d_modules.tenancy.TenancyModule;

/**
 * 2026-11-27: payment, billing and damage notifications carried the property's
 * id but not its name, so their cards showed no property while the others did.
 * Every notification that names a property now carries the name too.
 */
class NotificationPropertyNameTest {

    private static final UUID PROPERTY_ID = UUID.randomUUID();

    private final NotificationRepository notificationRepository = mock(NotificationRepository.class);
    private final PropertyModule propertyModule = mock(PropertyModule.class);
    private NotificationService service;

    @BeforeEach
    void setUp() {
        when(notificationRepository.save(any(Notification.class))).thenAnswer(call -> call.getArgument(0));
        service = new NotificationService(
                notificationRepository,
                mock(NotificationRecipientRepository.class),
                mock(PushNotificationRepository.class),
                mock(NotificationDeviceTokenRepository.class),
                mock(TenancyModule.class),
                propertyModule,
                mock(RecordByRecord.class));
    }

    @Test
    void aNotificationWithOnlyThePropertyIdGetsThePropertyName() {
        when(propertyModule.findActiveProperties(List.of(PROPERTY_ID))).thenReturn(List.of(property("Sky Luxury PG")));

        notify(Map.of("propertyId", PROPERTY_ID.toString(), "billingCycleReferenceCode", "BIL-2026-000301"));

        assertThat(saved().getData())
                .containsEntry("propertyName", "Sky Luxury PG")
                .containsEntry("propertyId", PROPERTY_ID.toString())
                .containsEntry("billingCycleReferenceCode", "BIL-2026-000301");
    }

    @Test
    void aNameTheListenerAlreadyGaveIsKeptAndNothingIsLookedUp() {
        notify(Map.of("propertyId", PROPERTY_ID.toString(), "propertyName", "Given name"));

        assertThat(saved().getData()).containsEntry("propertyName", "Given name");
        verify(propertyModule, never()).findActiveProperties(any());
    }

    @Test
    void aNotificationWithNoPropertyStaysWithoutOne() {
        notify(Map.of("tenancyReferenceCode", "TEN-2026-000300"));

        assertThat(saved().getData()).doesNotContainKey("propertyName");
        verify(propertyModule, never()).findActiveProperties(any());
    }

    @Test
    void aPropertyThatIsGoneLeavesTheNotificationAsItWas() {
        when(propertyModule.findActiveProperties(List.of(PROPERTY_ID))).thenReturn(List.of());

        notify(Map.of("propertyId", PROPERTY_ID.toString()));

        assertThat(saved().getData()).doesNotContainKey("propertyName");
    }

    private void notify(Map<String, String> data) {
        service.notifyUsers(List.of(UUID.randomUUID()), "Payment claim to verify", "Body",
                NotificationCategory.PAYMENT, NotificationPriority.HIGH, NotificationSubtype.values()[0],
                UUID.randomUUID(), data, NotificationDeliveryMode.IN_APP_ONLY, null);
    }

    private Notification saved() {
        ArgumentCaptor<Notification> captor = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository).save(captor.capture());
        return captor.getValue();
    }

    private static PropertyResponse property(String name) {
        return new PropertyResponse(
                PROPERTY_ID, "PRP-2026-000001", UUID.randomUUID(), name,
                null, null, null, null, null, null, null,
                null, null, null, false, Set.of(), false, null,
                Set.of(), Set.of(), Set.of(),
                null, null, null, null, 0, 0L, null, 0, null, null, false, true, 0L);
    }
}
