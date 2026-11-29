package com.khatiyan.d_modules.billing.electricity;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;

/** The room's electricity split by nights in the period (user, 2026-11-22). */
class ElectricitySplitTest {

    private static final LocalDate START = LocalDate.parse("2026-11-02");
    private static final LocalDate BILLED = LocalDate.parse("2026-11-30");

    private static ElectricitySplit.Stay stay(String name, String from, String to) {
        return new ElectricitySplit.Stay(UUID.randomUUID(), name, LocalDate.parse(from), to == null ? null : LocalDate.parse(to));
    }

    @Test
    void aWholePeriodTenantPaysForEveryNight() {
        assertThat(ElectricitySplit.nights(stay("Asha", "2026-10-01", null), START, BILLED)).isEqualTo(28);
    }

    @Test
    void aMidPeriodMoveInCountsFromTheMoveIn() {
        assertThat(ElectricitySplit.nights(stay("Meera", "2026-11-16", null), START, BILLED)).isEqualTo(14);
    }

    @Test
    void anExitInsideThePeriodStopsTheNights() {
        assertThat(ElectricitySplit.nights(stay("Ravi", "2026-10-01", "2026-11-12"), START, BILLED)).isEqualTo(10);
    }

    @Test
    void aStayStartingAfterTheBillingDayHasNoNights() {
        assertThat(ElectricitySplit.nights(stay("Late", "2026-12-05", null), START, BILLED)).isZero();
    }

    @Test
    void theTotalIsSharedByNightsAndThePaiseLeftGoToTheFirst() {
        List<ElectricitySplit.Share> shares = ElectricitySplit.split(142_000, List.of(
                stay("Asha", "2026-10-01", null),
                stay("Ravi", "2026-10-01", null),
                stay("Meera", "2026-11-16", null)), START, BILLED);

        assertThat(shares).extracting(ElectricitySplit.Share::nights).containsExactly(28, 28, 14);
        assertThat(shares).extracting(ElectricitySplit.Share::amountPaise).containsExactly(56_800L, 56_800L, 28_400L);
        assertThat(shares.stream().mapToLong(ElectricitySplit.Share::amountPaise).sum()).isEqualTo(142_000);
    }

    @Test
    void roundingNeverLosesAPaisa() {
        List<ElectricitySplit.Share> shares = ElectricitySplit.split(100_000, List.of(
                stay("A", "2026-10-01", null), stay("B", "2026-10-01", null), stay("C", "2026-10-01", null)), START, BILLED);

        assertThat(shares.stream().mapToLong(ElectricitySplit.Share::amountPaise).sum()).isEqualTo(100_000);
        assertThat(shares.get(0).amountPaise()).isEqualTo(33_334);
    }

    @Test
    void aRoomWithNoNightsHasNoShares() {
        assertThat(ElectricitySplit.split(50_000, List.of(stay("Late", "2026-12-05", null)), START, BILLED)).isEmpty();
        assertThat(ElectricitySplit.split(50_000, List.of(), START, BILLED)).isEmpty();
    }

    @Test
    void aFixedChargeIsScaledByNightsAndCappedAtTheFullAmount() {
        assertThat(ElectricitySplit.fixedShare(60_000, 30, 30)).isEqualTo(60_000);
        assertThat(ElectricitySplit.fixedShare(60_000, 15, 30)).isEqualTo(30_000);
        assertThat(ElectricitySplit.fixedShare(60_000, 40, 30)).isEqualTo(60_000);
        assertThat(ElectricitySplit.fixedShare(60_000, 0, 30)).isZero();
    }
}
