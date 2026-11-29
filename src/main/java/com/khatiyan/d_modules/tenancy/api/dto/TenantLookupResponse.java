package com.khatiyan.d_modules.tenancy.api.dto;

import java.time.LocalDate;

import com.khatiyan.a_auth.model.Gender;

/**
 * Result of an admin phone lookup before onboarding a tenant.
 *
 * <p>{@code canOnboard} is true when the phone is free to start a tenancy —
 * either a brand-new number or an existing tenant-role user without an active
 * tenancy. {@code message} explains the outcome for the wizard.
 *
 * <p>Carries the account's identity details so the onboarding form can prefill
 * them. A field that already holds a value is rendered READ-ONLY by the form and
 * is never written back: an owner filling in an onboarding form is not editing
 * somebody else's profile, and letting them overwrite an address its owner had
 * chosen would be a quiet way to do exactly that.
 *
 * @param prefill null for a phone with no account — everything is entered fresh
 */
public record TenantLookupResponse(
    boolean exists,
    String fullName,
    boolean activeTenant,
    boolean canOnboard,
    String message,
    TenantPrefill prefill,
    /** The tenant's Verified tenant badge, when they hold one and can be onboarded (2026-11-28). */
    com.khatiyan.a_auth.api.dto.VerifiedTenantBadge verifiedTenant,
    /**
     * The account holds the Verified tenant badge, whatever the lookup decided
     * (user, 2026-11-29): the green badge before the name. A flag only, so a
     * refused lookup hands over no Aadhaar details.
     */
    boolean badgeHolder
) {

    /** What the account already holds. A non-null field is not editable. */
    public record TenantPrefill(
            String permanentAddress,
            String permanentAddressPincode,
            LocalDate dateOfBirth,
            Gender gender) {
    }

    /** A phone with no account behind it. */
    public static TenantLookupResponse newUser(String message) {
        return new TenantLookupResponse(false, null, false, true, message, null, null, false);
    }

    /** An account that exists, whether or not it can be onboarded. */
    public static TenantLookupResponse existing(
            String fullName, boolean activeTenant, boolean canOnboard, String message, TenantPrefill prefill) {
        return new TenantLookupResponse(true, fullName, activeTenant, canOnboard, message, prefill, null, false);
    }

    /** The same answer, with the tenant's badge for the owner to use. */
    public TenantLookupResponse withVerifiedTenant(com.khatiyan.a_auth.api.dto.VerifiedTenantBadge badge) {
        return new TenantLookupResponse(exists, fullName, activeTenant, canOnboard, message, prefill, badge,
                badgeHolder || badge != null);
    }

    /** The same answer, saying whether the account holds the badge. */
    public TenantLookupResponse withBadgeHolder(boolean holder) {
        return new TenantLookupResponse(exists, fullName, activeTenant, canOnboard, message, prefill, verifiedTenant,
                holder);
    }
}
