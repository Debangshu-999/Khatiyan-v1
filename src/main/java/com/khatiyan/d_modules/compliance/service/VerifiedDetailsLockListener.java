package com.khatiyan.d_modules.compliance.service;

import java.time.Clock;
import java.util.UUID;

import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import com.khatiyan.a_auth.AuthModule;
import com.khatiyan.d_modules.tenancy.TenancyModule;
import com.khatiyan.d_modules.tenancy.event.TenancyActivatedEvent;
import com.khatiyan.d_modules.tenancy.event.TenancyCancelledEvent;
import com.khatiyan.d_modules.tenancy.event.TenancyEndedEvent;
import com.khatiyan.d_modules.tenancy.event.TenancyStartedEvent;

/**
 * Name, date of birth and gender follow the tenancy (user, 2026-11-28): locked
 * from signing, so the profile cannot drift from the deed, and open again once
 * the last signed tenancy has ended.
 *
 * <p>Signing itself locks in {@link TenancyAgreementService#accept}. This adds
 * the stays that start active without signing (existing-tenant onboarding) and
 * a future booking that activates, both idempotent, and the unlock. Each runs in
 * the transaction that changed the tenancy.
 */
@Component
public class VerifiedDetailsLockListener {

    private final AuthModule authModule;
    private final TenancyModule tenancyModule;
    private final Clock clock;

    public VerifiedDetailsLockListener(AuthModule authModule, TenancyModule tenancyModule, Clock clock) {
        this.authModule = authModule;
        this.tenancyModule = tenancyModule;
        this.clock = clock;
    }

    @TransactionalEventListener(phase = TransactionPhase.BEFORE_COMMIT)
    public void onActivated(TenancyActivatedEvent event) {
        lock(event.userId());
    }

    /** Created already running, with no acceptance to wait for: existing-tenant onboarding. */
    @TransactionalEventListener(phase = TransactionPhase.BEFORE_COMMIT)
    public void onStarted(TenancyStartedEvent event) {
        if (!event.pendingAcceptance()) {
            lock(event.userId());
        }
    }

    @TransactionalEventListener(phase = TransactionPhase.BEFORE_COMMIT)
    public void onEnded(TenancyEndedEvent event) {
        unlockUnlessAnotherIsOpen(event.userId(), event.tenancyId());
    }

    @TransactionalEventListener(phase = TransactionPhase.BEFORE_COMMIT)
    public void onCancelled(TenancyCancelledEvent event) {
        unlockUnlessAnotherIsOpen(event.userId(), event.tenancyId());
    }

    private void lock(UUID userId) {
        // A daily guest stay has no account behind it.
        if (userId != null) {
            authModule.lockVerifiedDetails(userId, clock.instant());
        }
    }

    private void unlockUnlessAnotherIsOpen(UUID userId, UUID tenancyId) {
        if (userId != null && !tenancyModule.hasSignedOpenTenancy(userId, tenancyId)) {
            authModule.unlockVerifiedDetails(userId);
        }
    }
}
