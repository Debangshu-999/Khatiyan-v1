package com.khatiyan.d_modules.notification.api.dto;

import com.khatiyan.d_modules.notification.model.PushProvider;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * The phone's own push token, sent at sign-out so this phone stops receiving the
 * signed-out person's notifications.
 */
public record ReleaseNotificationDeviceRequest(

    @NotNull
    PushProvider provider,

    @NotBlank
    @Size(max = 500)
    String providerToken
) {
}
