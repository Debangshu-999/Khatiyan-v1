package com.khatiyan.d_modules.compliance;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.khatiyan.a_auth.AuthModule;
import com.khatiyan.a_auth.api.dto.VerifiedTenantBadge;
import com.khatiyan.a_auth.model.Gender;
import com.khatiyan.c_shared.exception.BusinessException;
import com.khatiyan.d_modules.compliance.api.dto.OnboardTenancyWithAgreementRequest;
import com.khatiyan.d_modules.compliance.service.VerifiedTenantBadgeRoute;
import com.khatiyan.d_modules.verification.VerificationModule;
import com.khatiyan.d_modules.servicebalance.model.ServiceCode;
import com.khatiyan.d_modules.tenancy.api.dto.IdCheckDeclarationInput;

/** The owner uses the tenant's Verified tenant badge instead of ordering a check (user, 2026-11-28). */
class VerifiedTenantBadgeRouteTest {

    private final AuthModule auth = mock(AuthModule.class);
    private final VerificationModule verification = mock(VerificationModule.class);
    private final VerifiedTenantBadgeRoute route = new VerifiedTenantBadgeRoute(auth, verification);
    private final UUID tenancy = UUID.randomUUID();
    private final UUID owner = UUID.randomUUID();
    private final UUID property = UUID.randomUUID();
    private final UUID tenant = UUID.randomUUID();

    @Test
    void theBadgeRouteRecordsAVerifiedGrant() {
        var badge = new VerifiedTenantBadge(Instant.parse("2026-11-01T10:00:00Z"), "Riya Sen", LocalDate.of(2001, 3, 12), Gender.FEMALE);
        when(auth.findVerifiedTenant(tenant)).thenReturn(Optional.of(badge));

        route.apply(tenancy, owner, property, tenant, owner);

        verify(verification).recordFromBadge(tenancy, owner, property, tenant, badge, owner);
    }

    @Test
    void refusesTheBadgeRouteWhenTheBadgeWasLost() {
        when(auth.findVerifiedTenant(tenant)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> route.apply(tenancy, owner, property, tenant, owner))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("code", "VERIFIED_TENANT_BADGE_GONE")
                .hasMessage("This tenant no longer has a Verified tenant badge. Order a check instead.");
        verify(verification, never()).recordFromBadge(any(), any(), any(), any(), any(), any());
    }

    private static OnboardTenancyWithAgreementRequest request(
            IdCheckDeclarationInput idCheck,
            List<OnboardTenancyWithAgreementRequest.VerificationOrderInput> verification,
            Boolean badge) {
        return new OnboardTenancyWithAgreementRequest("+919800000003", "Riya Sen", UUID.randomUUID(), UUID.randomUUID(),
                800000L, 100000L, LocalDate.of(2026, 12, 1), idCheck, null, verification, null, null, null, null, null,
                null, badge);
    }

    @Test
    void theBadgeIsAWayToEstablishIdentityOnItsOwn() {
        assertThat(request(null, null, true).isIdentityRouteChosen()).isTrue();
    }

    @Test
    void theBadgeRouteIsExclusiveWithAnOrderedCheck() {
        var ordered = List.of(new OnboardTenancyWithAgreementRequest.VerificationOrderInput(ServiceCode.AADHAAR, null));
        assertThat(request(null, ordered, true).isIdentityRouteChosen()).isFalse();
        assertThat(request(null, ordered, false).isIdentityRouteChosen()).isTrue();
    }
}
