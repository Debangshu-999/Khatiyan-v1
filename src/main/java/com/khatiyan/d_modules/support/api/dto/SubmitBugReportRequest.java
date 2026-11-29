package com.khatiyan.d_modules.support.api.dto;

import java.util.List;
import java.util.UUID;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * A problem report from the app. The description's lower bound (10 characters
 * after trimming) is checked by the service, so spaces do not count.
 */
public record SubmitBugReportRequest(
        @NotBlank @Size(max = 40) String areaKey,
        @NotBlank @Size(max = 80) String areaLabel,
        @NotBlank @Size(max = 2000) String description,
        @Size(max = 3) List<@NotBlank @Size(max = 1000) String> photoUrls,
        @Size(max = 20) String accountType,
        UUID propertyId,
        @Size(max = 40) String appVersion,
        @Size(max = 80) String deviceModel,
        @Size(max = 40) String osVersion) {
}
