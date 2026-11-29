package com.khatiyan.a_auth.api.dto;

import java.time.Instant;
import java.time.LocalDate;

import com.khatiyan.a_auth.model.Gender;
import com.khatiyan.a_auth.model.User;

/**
 * The Verified tenant badge (user, 2026-11-28): when it was earned and the
 * verified copy behind it. What the person's Account screen shows and what an
 * owner reuses at onboarding. Never the Aadhaar number.
 */
public record VerifiedTenantBadge(Instant verifiedAt, String fullName, LocalDate dateOfBirth, Gender gender,
        /** The Aadhaar's last four, for the owner's Aadhaar verified card (user, 2026-11-29). */
        String aadhaarLastFour) {

    /** Without the last four, as callers before 2026-11-29 build it. */
    public VerifiedTenantBadge(Instant verifiedAt, String fullName, LocalDate dateOfBirth, Gender gender) {
        this(verifiedAt, fullName, dateOfBirth, gender, null);
    }

    /** Null when the account holds no badge. */
    public static VerifiedTenantBadge of(User user) {
        if (!user.hasVerifiedTenantBadge()) {
            return null;
        }
        return new VerifiedTenantBadge(user.getIdentityVerifiedAt(), user.getVerifiedFullName(),
                user.getVerifiedDateOfBirth(), user.getVerifiedGender(), user.getVerifiedAadhaarLastFour());
    }
}
