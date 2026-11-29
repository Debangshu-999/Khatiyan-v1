package com.khatiyan.d_modules.compliance;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.khatiyan.a_auth.AuthModule;
import com.khatiyan.d_modules.compliance.service.VerifiedDetailsLockListener;
import com.khatiyan.d_modules.tenancy.TenancyModule;
import com.khatiyan.d_modules.tenancy.event.TenancyActivatedEvent;
import com.khatiyan.d_modules.tenancy.event.TenancyCancellationRoute;
import com.khatiyan.d_modules.tenancy.event.TenancyCancelledEvent;
import com.khatiyan.d_modules.tenancy.event.TenancyEndedEvent;
import com.khatiyan.d_modules.tenancy.event.TenancyStartedEvent;

/** Name, date of birth and gender lock with a signed tenancy and open when the last one ends (2026-11-28). */
class VerifiedDetailsLockListenerTest {

    private static final Instant NOW = Instant.parse("2026-11-28T10:00:00Z");
    private final AuthModule auth = mock(AuthModule.class);
    private final TenancyModule tenancies = mock(TenancyModule.class);
    private final VerifiedDetailsLockListener listener =
            new VerifiedDetailsLockListener(auth, tenancies, Clock.fixed(NOW, ZoneId.of("Asia/Kolkata")));

    private final UUID tenancy = UUID.randomUUID();
    private final UUID user = UUID.randomUUID();

    @Test
    void locksWhenATenancyBecomesActive() {
        listener.onActivated(new TenancyActivatedEvent(tenancy, user, user, UUID.randomUUID(), UUID.randomUUID(), LocalDate.now()));
        verify(auth).lockVerifiedDetails(user, NOW);
    }

    @Test
    void locksAnExistingTenantStartedWithoutSigning() {
        listener.onStarted(new TenancyStartedEvent(tenancy, user, user, UUID.randomUUID(), UUID.randomUUID(), LocalDate.now(), false, false));
        verify(auth).lockVerifiedDetails(user, NOW);
    }

    @Test
    void aTenancyWaitingForAcceptanceDoesNotLock() {
        listener.onStarted(new TenancyStartedEvent(tenancy, user, user, UUID.randomUUID(), UUID.randomUUID(), LocalDate.now(), true, false));
        verify(auth, never()).lockVerifiedDetails(any(), any());
    }

    @Test
    void unlocksWhenTheLastSignedTenancyEnds() {
        when(tenancies.hasSignedOpenTenancy(user, tenancy)).thenReturn(false);
        listener.onEnded(ended());
        verify(auth).unlockVerifiedDetails(user);
    }

    @Test
    void keepsTheLockWhileAnotherSignedTenancyIsOpen() {
        when(tenancies.hasSignedOpenTenancy(user, tenancy)).thenReturn(true);
        listener.onEnded(ended());
        verify(auth, never()).unlockVerifiedDetails(any());
    }

    @Test
    void unlocksWhenTheOnlyTenancyIsCancelled() {
        when(tenancies.hasSignedOpenTenancy(user, tenancy)).thenReturn(false);
        listener.onCancelled(new TenancyCancelledEvent(tenancy, user, UUID.randomUUID(), UUID.randomUUID(),
                TenancyCancellationRoute.values()[0], user, null, false, false));
        verify(auth).unlockVerifiedDetails(user);
    }

    private TenancyEndedEvent ended() {
        return new TenancyEndedEvent(tenancy, user, user, UUID.randomUUID(), UUID.randomUUID(), LocalDate.now());
    }
}
