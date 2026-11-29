package com.khatiyan.d_modules.verification.api.dto;

import java.time.Instant;
import java.time.LocalDate;

import com.khatiyan.a_auth.model.Gender;
import com.khatiyan.d_modules.verification.service.VerificationService;

/**
 * The person's Verified tenant badge, as their Account screen shows it (user,
 * 2026-11-28), and whether they may run the Aadhaar check now.
 */
public record VerifiedTenantResponse(
        boolean verified,
        Instant verifiedAt,
        String fullName,
        LocalDate dateOfBirth,
        Gender gender,
        boolean canVerify,
        String cannotVerifyReason) {

    public static VerifiedTenantResponse from(VerificationService.VerifiedTenantStatus status) {
        var badge = status.badge();
        return new VerifiedTenantResponse(
                badge != null,
                badge == null ? null : badge.verifiedAt(),
                badge == null ? null : badge.fullName(),
                badge == null ? null : badge.dateOfBirth(),
                badge == null ? null : badge.gender(),
                status.canVerify(),
                status.cannotVerifyReason());
    }
}
