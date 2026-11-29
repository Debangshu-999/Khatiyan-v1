package com.khatiyan.a_auth;

import java.time.LocalDate;
import java.util.Collection;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.stereotype.Component;

import com.khatiyan.a_auth.api.dto.UserIdentityResponse;
import com.khatiyan.a_auth.api.dto.UserSummaryResponse;
import com.khatiyan.a_auth.model.Gender;
import com.khatiyan.a_auth.service.AuthService;

/**
 * Public facade for the auth module.
 *
 * <p>Other modules should depend on this class instead of importing
 * auth services, repositories, or user entities directly. The facade
 * exposes stable user lookup and provisioning operations for the
 * modular monolith.
 */
@Component
public class AuthModule {

    private final AuthService authService;

    public AuthModule(AuthService authService) {
        this.authService = authService;
    }

    public Optional<UserSummaryResponse> findById(UUID userId) {
        return authService.findById(userId);
    }

    public void verifyOwnerWalletPin(UUID userId, String pin, String ipAddress) {
        authService.verifyOwnerWalletPin(userId, pin, ipAddress);
    }

    public Map<UUID, UserSummaryResponse> findByIds(Collection<UUID> userIds) {
        return authService.findByIds(userIds);
    }

    /**
     * The one canonical phone format, for modules that store a number without
     * creating an account for it.
     *
     * <p>Exists for guest stays. Their phone never passes through auth, so it
     * was stored exactly as typed while every account number was normalized —
     * the same person's number then read two different ways depending on which
     * kind of stay they were on. Exposed here rather than copied, so there stays
     * exactly one definition of what an Indian mobile number looks like.
     */
    public String normalizePhone(String rawPhone) {
        return authService.normalizePhone(rawPhone);
    }

    public Optional<UserSummaryResponse> findByPhone(String phone) {
        return authService.findByPhone(phone);
    }

    /**
     * The particulars a deed names a person by, for the compliance module.
     *
     * <p>Separate from {@link #findById} because it carries a permanent address
     * and a date of birth. The summary is returned wherever a person is mentioned
     * anywhere in the app; this is read only where an agreement is being built.
     */
    public Optional<UserIdentityResponse> findIdentity(UUID userId) {
        return authService.findIdentity(userId);
    }

    /**
     * Fills a tenant's blank profile fields from what an owner supplied at
     * onboarding, and never overwrites one they set themselves.
     *
     * <p>One-directional by design. An owner typing into an onboarding form is not
     * editing the tenant's profile — a form that prefilled from the account and
     * wrote everything back would let them silently replace an address its owner
     * had chosen.
     *
     * <p>No email. Onboarding stopped collecting one when the tenant's address
     * left the deed, so there is nothing here to write and nothing that could
     * land on an account unverified.
     */
    public void fillMissingTenantIdentity(
            UUID userId,
            String permanentAddress,
            String permanentAddressPincode,
            LocalDate dateOfBirth,
            Gender gender) {
        authService.fillMissingTenantIdentity(
                userId, permanentAddress, permanentAddressPincode, dateOfBirth, gender);
    }

    /**
     * Records the identity a government check established, and freezes it.
     *
     * <p>For the verification module alone. The values REPLACE what was typed
     * rather than being merged with it: the government's copy is the one worth
     * keeping. The address is not among them (owner's decision, 2026-09-27).
     */
    public void applyVerifiedIdentity(
            UUID userId,
            String fullName,
            LocalDate dateOfBirth,
            com.khatiyan.a_auth.model.Gender gender,
            String source,
            java.time.Instant verifiedAt) {
        authService.applyVerifiedIdentity(userId, fullName, dateOfBirth, gender, source, verifiedAt);
    }

    /** Fills the address from the Aadhaar (2026-11-28). It stays editable. */
    public void prefillAddressFromId(UUID userId, String address, String pincode) {
        authService.prefillAddressFromId(userId, address, pincode);
    }

    /** Locks name, date of birth and gender, once the agreement is signed (2026-11-28). */
    public void lockVerifiedDetails(UUID userId, java.time.Instant at) {
        authService.lockVerifiedDetails(userId, at);
    }

    /** Reopens them when the last signed tenancy has ended (2026-11-28). */
    public void unlockVerifiedDetails(UUID userId) {
        authService.unlockVerifiedDetails(userId);
    }

    /**
     * Awards the Verified tenant badge (2026-11-28).
     *
     * @return the refusal in words (a different Aadhaar, or details that differ
     *         from a signed agreement), or empty when earned
     */
    public Optional<String> earnVerifiedTenantBadge(UUID userId, String fullName, LocalDate dateOfBirth,
            com.khatiyan.a_auth.model.Gender gender, String aadhaarLastFour, String source, java.time.Instant at) {
        return authService.earnVerifiedTenantBadge(userId, fullName, dateOfBirth, gender, aadhaarLastFour, source, at);
    }

    /** The badge, or empty when the account holds none. */
    public Optional<com.khatiyan.a_auth.api.dto.VerifiedTenantBadge> findVerifiedTenant(UUID userId) {
        return authService.findVerifiedTenant(userId);
    }

    public UUID provisionManagerUser(String phone, String fullName, UUID provisionedBy) {
        return authService.provisionManagerUser(phone, fullName, provisionedBy);
    }

    public UUID provisionTenantUser(String phone, String fullName, UUID provisionedBy) {
        return authService.provisionTenantUser(phone, fullName, provisionedBy);
    }

    /**
     * Sends a tenancy-agreement signing code, returning the masked destination.
     *
     * <p>Exposed here rather than letting compliance reach OtpService directly.
     * The purpose is what keeps a login code from being spent as a signature,
     * and that guarantee is worth only as much as the number of places that can
     * choose a purpose.
     */
    public String startAgreementSigning(UUID userId, String requestIpAddress) {
        return authService.startAgreementSigning(userId, requestIpAddress);
    }

    /** Verifies and spends a signing code. Returns the masked destination it went to. */
    public String completeAgreementSigning(UUID userId, String otp) {
        return authService.completeAgreementSigning(userId, otp);
    }

    /**
     * Sends a cash-payment confirmation code, returning the masked destination.
     *
     * <p>The phone must be resolved by the caller from its own records — the
     * account's number, or a guest stay's recorded one — and never taken from a
     * request. A code sent to a number the collector chose proves nothing.
     */
    public String startCashPaymentConfirmation(String phone, String requestIpAddress, String detail) {
        return authService.startCashPaymentConfirmation(phone, requestIpAddress, detail);
    }

    /** Verifies and spends a cash-payment code sent to {@code phone}. */
    public void completeCashPaymentConfirmation(String phone, String otp) {
        authService.completeCashPaymentConfirmation(phone, otp);
    }

    /**
     * Sends a code that confirms a booking token was handed over in cash,
     * returning the masked destination. The phone is the account's own,
     * resolved by the caller and never taken from a request.
     */
    public String startBookingTokenCashConfirmation(String phone, String requestIpAddress, String detail) {
        return authService.startBookingTokenCashConfirmation(phone, requestIpAddress, detail);
    }

    /** Verifies and spends a booking-token cash code sent to {@code phone}. */
    public void completeBookingTokenCashConfirmation(String phone, String otp) {
        authService.completeBookingTokenCashConfirmation(phone, otp);
    }

    public void markActiveTenant(UUID userId) {
        authService.markActiveTenant(userId);
    }

    public void clearActiveTenant(UUID userId) {
        authService.clearActiveTenant(userId);
    }
}
