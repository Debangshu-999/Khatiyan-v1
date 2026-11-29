package com.khatiyan.d_modules.dashboard.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.khatiyan.d_modules.tenancy.api.dto.TenancyResponse;
import com.khatiyan.d_modules.tenancy.model.Tenancy;

/**
 * The Live digest's Move-ins count (user, 2026-11-29): an onboarded tenant whose
 * agreement is still unsigned has not moved in, so it is left out, as the
 * Move-ins screen leaves it out.
 */
class MoveInsTodayCountTest {
    private static final LocalDate TODAY = LocalDate.of(2026, 11, 29);
    private static final UUID PROPERTY = UUID.randomUUID();
    private static final UUID ROOM = UUID.randomUUID();
    private static final UUID OWNER = UUID.randomUUID();

    private static Tenancy startingOn(LocalDate start) {
        return Tenancy.start(UUID.randomUUID(), PROPERTY, ROOM, OWNER, 800_000, 1_000_000, start);
    }

    @Test
    void anUnsignedAgreementIsNotAMoveIn() {
        Tenancy signed = startingOn(TODAY);
        Tenancy unsigned = startingOn(TODAY);
        unsigned.markPendingAcceptance();
        assertThat(count(signed, unsigned)).isEqualTo(1);
    }

    @Test
    void onlyStaysStartingTodayCount() {
        assertThat(count(startingOn(TODAY.minusDays(1)), startingOn(TODAY.plusDays(1)), startingOn(TODAY))).isEqualTo(1);
    }

    private static long count(Tenancy... stays) {
        return OwnerDashboardService.countMoveInsToday(
                List.of(stays).stream().map(TenancyResponse::from).toList(), TODAY);
    }
}
