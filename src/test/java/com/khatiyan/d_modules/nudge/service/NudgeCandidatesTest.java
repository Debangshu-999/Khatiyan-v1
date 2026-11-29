package com.khatiyan.d_modules.nudge.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import com.khatiyan.a_auth.AuthModule;
import com.khatiyan.d_modules.notification.NotificationModule;
import com.khatiyan.d_modules.nudge.api.dto.NudgeCandidateResponse;
import com.khatiyan.d_modules.nudge.repository.NudgeRepository;
import com.khatiyan.d_modules.property.PropertyModule;
import com.khatiyan.d_modules.tenancy.TenancyModule;
import com.khatiyan.d_modules.tenancy.api.dto.TenancyResponse;
import com.khatiyan.d_modules.tenancy.model.TenancyBillingType;
import com.khatiyan.d_modules.tenancy.model.TenancyStatus;

/**
 * Who can be nudged. A tenant whose agreement is still unsigned is not a tenant
 * yet, so they are not on the list (user, 2026-11-21).
 */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class NudgeCandidatesTest {

    private static final UUID PROPERTY = UUID.randomUUID();
    private static final UUID ACTOR = UUID.randomUUID();

    @Mock private NudgeRepository nudgeRepository;
    @Mock private TenancyModule tenancyModule;
    @Mock private PropertyModule propertyModule;
    @Mock private AuthModule authModule;
    @Mock private NotificationModule notificationModule;

    private static TenancyResponse stay(TenancyStatus status) {
        return new TenancyResponse(
                UUID.randomUUID(), "TEN-1", UUID.randomUUID(), "Tenant", "+919800000001",
                true, true, PROPERTY, UUID.randomUUID(),
                ACTOR, TenancyBillingType.MONTHLY, 1_000_000L, 1_000_000L,
                null, LocalDate.of(2026, 11, 21), null, null, status,
                Instant.parse("2026-11-21T08:00:00Z"), false, false, false,
                null, null, null,
                null, null, false, null,
                null, null, null);
    }

    @Test
    void leavesOutATenantWhoseAgreementIsUnsigned() {
        TenancyResponse living = stay(TenancyStatus.ACTIVE);
        TenancyResponse unsigned = stay(TenancyStatus.PENDING_ACCEPTANCE);
        when(tenancyModule.findActiveByPropertyId(PROPERTY)).thenReturn(List.of(living, unsigned));
        when(authModule.findByIds(anyList())).thenReturn(Map.of());
        when(propertyModule.findRoomsForDisplay(eq(PROPERTY), anyList())).thenReturn(Map.of());
        when(nudgeRepository.findLatestPerTenancy(any())).thenReturn(List.of());
        NudgeService service = new NudgeService(nudgeRepository, tenancyModule, propertyModule, authModule,
                notificationModule, Clock.fixed(Instant.parse("2026-11-21T09:00:00Z"), ZoneOffset.UTC));

        List<NudgeCandidateResponse> candidates = service.listCandidates(ACTOR, PROPERTY);

        assertThat(candidates).extracting(NudgeCandidateResponse::tenancyId).containsExactly(living.id());
    }
}
