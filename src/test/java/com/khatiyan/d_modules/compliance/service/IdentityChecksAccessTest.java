package com.khatiyan.d_modules.compliance.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.khatiyan.c_shared.exception.ForbiddenException;
import com.khatiyan.a_auth.AuthModule;
import com.khatiyan.d_modules.property.PropertyModule;
import com.khatiyan.d_modules.property.model.ManagerResource;
import com.khatiyan.d_modules.tenancy.TenancyModule;
import com.khatiyan.d_modules.tenancy.api.dto.TenancyResponse;
import com.khatiyan.d_modules.tenancy.model.Tenancy;
import com.khatiyan.d_modules.verification.VerificationModule;

/**
 * Who may read how a stay's tenant was verified (user, 2026-11-15): the people
 * who see the property's stays, and now the tenant themselves for their own
 * stay, from their own view of the tenant profile. Nobody else.
 */
class IdentityChecksAccessTest {

    private static final UUID TENANT = UUID.randomUUID();
    private static final UUID STRANGER = UUID.randomUUID();
    private static final UUID PROPERTY = UUID.randomUUID();
    private static final UUID TENANCY = UUID.randomUUID();

    private final TenancyModule tenancyModule = mock(TenancyModule.class);
    private final PropertyModule propertyModule = mock(PropertyModule.class);
    private final AuthModule authModule = mock(AuthModule.class);
    private final VerificationModule verificationModule = mock(VerificationModule.class);
    private TenancyAgreementService service;

    @BeforeEach
    void setUp() {
        service = new TenancyAgreementService(null, null, null, null, tenancyModule, propertyModule, null, null,
                authModule, verificationModule, null, new ObjectMapper(), null, null);
        TenancyResponse tenancy = TenancyResponse.from(
                Tenancy.start(TENANT, PROPERTY, UUID.randomUUID(), UUID.randomUUID(), 800000, 100000, LocalDate.of(2026, 8, 1)));
        when(tenancyModule.findById(TENANCY)).thenReturn(Optional.of(tenancy));
        when(tenancyModule.findIdCheckRecord(TENANCY)).thenReturn(Optional.empty());
        when(verificationModule.grantsForTenancy(TENANCY)).thenReturn(List.of());
    }

    @Test
    void theTenantReadsTheirOwnStaysChecksWithoutStaffAccess() {
        assertThat(service.identityChecks(TENANT, TENANCY)).isNotNull();

        verify(propertyModule, never()).ensureCanView(any(), any(), any());
    }

    @Test
    void anyoneElseStillNeedsToSeeTheStaysHere() {
        doThrow(new ForbiddenException("No access"))
                .when(propertyModule).ensureCanView(eq(STRANGER), eq(PROPERTY), eq(ManagerResource.TENANCIES));

        assertThatThrownBy(() -> service.identityChecks(STRANGER, TENANCY)).isInstanceOf(ForbiddenException.class);
    }
}
