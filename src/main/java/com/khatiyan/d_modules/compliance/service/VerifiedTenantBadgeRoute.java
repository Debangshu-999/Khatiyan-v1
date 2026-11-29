package com.khatiyan.d_modules.compliance.service;

import java.util.UUID;

import org.springframework.stereotype.Component;

import com.khatiyan.a_auth.AuthModule;
import com.khatiyan.c_shared.exception.BusinessException;
import com.khatiyan.d_modules.verification.VerificationModule;

/**
 * The owner takes the tenant's Verified tenant badge as this tenancy's check
 * (user, 2026-11-28), with nothing for the tenant to do. The badge is read again
 * here, at creation: one lost since the lookup is refused, not quietly replaced
 * by no check at all.
 */
@Component
public class VerifiedTenantBadgeRoute {

    private final AuthModule authModule;
    private final VerificationModule verificationModule;

    public VerifiedTenantBadgeRoute(AuthModule authModule, VerificationModule verificationModule) {
        this.authModule = authModule;
        this.verificationModule = verificationModule;
    }

    public void apply(UUID tenancyId, UUID ownerUserId, UUID propertyId, UUID tenantUserId, UUID actorUserId) {
        var badge = authModule.findVerifiedTenant(tenantUserId).orElseThrow(() -> new BusinessException(
                "VERIFIED_TENANT_BADGE_GONE", "This tenant no longer has a Verified tenant badge. Order a check instead."));
        verificationModule.recordFromBadge(tenancyId, ownerUserId, propertyId, tenantUserId, badge, actorUserId);
    }
}
