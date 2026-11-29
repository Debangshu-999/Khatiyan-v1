package com.khatiyan.d_modules.verification;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Component;

import com.khatiyan.d_modules.servicebalance.model.ServiceCode;
import com.khatiyan.d_modules.verification.model.VerificationAttempt;
import com.khatiyan.d_modules.verification.model.VerificationGrant;
import com.khatiyan.d_modules.verification.service.VerificationResult;
import com.khatiyan.d_modules.verification.service.VerificationService;

/**
 * The module's front door.
 *
 * <p>Compliance calls {@link #order} while it is creating a tenancy, and asks
 * {@link #isSatisfied} before letting a tenant sign. Nothing else reaches past
 * this into the grants, so the rules about who may perform a check and who pays
 * for it stay in one place.
 */
@Component
public class VerificationModule {

    private final VerificationService verificationService;

    public VerificationModule(VerificationService verificationService) {
        this.verificationService = verificationService;
    }

    /**
     * Records what an owner wants checked, as part of creating a tenancy.
     *
     * <p>Throws when the owner's Service balance will not carry it — the only
     * point at which a paid check can be refused. Called inside the tenancy's
     * own transaction, so a refusal takes the tenancy with it rather than
     * leaving one that quietly has no checks on it.
     */
    public List<VerificationGrant> order(
            UUID tenancyId,
            UUID ownerUserId,
            UUID propertyId,
            UUID tenantUserId,
            Map<ServiceCode, Integer> attemptsByService,
            UUID actorUserId) {
        return verificationService.order(
                tenancyId, ownerUserId, propertyId, tenantUserId, attemptsByService, actorUserId);
    }

    /** The tenant's Verified tenant badge, used as this tenancy's check (2026-11-28). */
    public VerificationGrant recordFromBadge(UUID tenancyId, UUID ownerUserId, UUID propertyId, UUID tenantUserId,
            com.khatiyan.a_auth.api.dto.VerifiedTenantBadge badge, UUID actorUserId) {
        return verificationService.recordFromBadge(tenancyId, ownerUserId, propertyId, tenantUserId, badge, actorUserId);
    }

    /** What was asked of this tenancy, for the owner's review and the tenant's list. */
    public List<VerificationGrant> grantsForTenancy(UUID tenancyId) {
        return verificationService.grantsForTenancy(tenancyId);
    }

    /**
     * Whether signing may proceed.
     *
     * <p>True when nothing was ordered: an owner who asked for no checks has
     * not thereby blocked their tenant from signing.
     */
    public boolean isSatisfied(UUID tenancyId) {
        return verificationService.isSatisfied(tenancyId);
    }

    /** Refuses signing when the account's DOB or gender moved off the verified ones. */
    public void requireVerifiedIdentityUnchanged(UUID tenancyId, UUID tenantUserId) {
        verificationService.requireVerifiedIdentityUnchanged(tenancyId, tenantUserId);
    }

    /** The owner gives a pending stay's tenant more tries. Never for Aadhaar. */
    public List<VerificationGrant> addAttempts(
            UUID tenancyId,
            UUID ownerUserId,
            UUID propertyId,
            UUID tenantUserId,
            Map<ServiceCode, Integer> attemptsByService,
            UUID actorUserId) {
        return verificationService.addAttempts(
                tenancyId, ownerUserId, propertyId, tenantUserId, attemptsByService, actorUserId);
    }

    /** The tenant asks for a code. */
    public VerificationAttempt startOtp(UUID grantId, UUID tenantUserId, String aadhaarNumber) {
        return verificationService.startOtp(grantId, tenantUserId, aadhaarNumber);
    }

    /** The tenant submits it. */
    public VerificationResult submitOtp(UUID attemptId, UUID tenantUserId, String otp) {
        return verificationService.submitOtp(attemptId, tenantUserId, otp);
    }

    /** The tenant opens an Aadhaar App session. Charges the owner when it opens. */
    public VerificationAttempt startAadhaarSession(UUID grantId, UUID tenantUserId) {
        return verificationService.startAadhaarSession(grantId, tenantUserId);
    }

    /** Where an attempt stands, checked again. */
    /** A check done with an uploaded e-Aadhaar PDF, its signatures already confirmed (2026-11-28). */
    public VerificationService.AttemptStatus completeWithAadhaarFile(
            UUID grantId, UUID tenantUserId, com.khatiyan.d_modules.verification.provider.CredentialOutcome outcome) {
        return verificationService.completeWithAadhaarFile(grantId, tenantUserId, outcome);
    }

    public VerificationService.AttemptStatus refreshAttempt(UUID attemptId, UUID tenantUserId) {
        return verificationService.refreshAttempt(attemptId, tenantUserId);
    }

    /**
     * The tenancy was cancelled, so nothing further runs or is charged.
     *
     * <p>Costs nothing to call: unused attempts were never charged, because the
     * provider never ran them.
     */
    public void cancelForTenancy(UUID tenancyId) {
        verificationService.cancelForTenancy(tenancyId);
    }
}
