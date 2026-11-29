package com.khatiyan.d_modules.billing.electricity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import com.khatiyan.c_shared.exception.ValidationException;
import com.khatiyan.d_modules.billing.api.dto.BillingCycleResponse;
import com.khatiyan.d_modules.booking.BookingFixtures;
import com.khatiyan.support.IntegrationTest;

/** Electricity billing (user, 2026-11-22) against the real schema: a room of two monthly tenants. */
@IntegrationTest
class ElectricityBillingServiceTest {

    @Autowired private JdbcTemplate jdbc;
    @Autowired private ElectricityBillingService electricity;
    @Autowired private com.khatiyan.d_modules.tenancy.TenancyModule tenancyModule;

    private BookingFixtures fx;
    private UUID property;
    private UUID owner;
    private UUID room;
    private UUID first;
    private UUID second;

    @BeforeEach
    void seed() {
        fx = new BookingFixtures(jdbc);
        property = fx.property();
        owner = fx.ownerAccount(property);
        room = fx.room(property, 2, 2);
        first = fx.stay(property, room, fx.appUser(), "ACTIVE", null);
        second = fx.stay(property, room, fx.appUser(), "ACTIVE", null);
    }

    @AfterEach
    void remove() throws InterruptedException {
        for (int waited = 0; waited < 50 && unfinishedEvents() > 0; waited++) {
            Thread.sleep(100);
        }
        jdbc.update("DELETE FROM billing.room_electricity_shares WHERE bill_id IN "
                + "(SELECT id FROM billing.room_electricity_bills WHERE property_id = ?)", property);
        jdbc.update("DELETE FROM billing.room_electricity_bills WHERE property_id = ?", property);
        jdbc.update("DELETE FROM billing.fixed_electricity_charges WHERE property_id = ?", property);
        jdbc.update("DELETE FROM billing.property_electricity_settings WHERE property_id = ?", property);
        fx.remove();
    }

    private void unitsOnSince(int daysAgo) {
        electricity.updateSettings(owner, property, new ElectricityViews.UpdateSettings(ElectricityMode.UNITS, null, null,
                LocalDate.now(ElectricityBillingService.ZONE).minusDays(daysAgo)));
    }

    private ElectricityViews.SaveDraft units(String units, long ratePaise, UUID exitTenancy) {
        return new ElectricityViews.SaveDraft(room, new BigDecimal(units), ratePaise, List.of(), exitTenancy);
    }

    private List<Map<String, Object>> electricityBills() {
        return jdbc.queryForList("SELECT tenancy_id, total_amount_paise, rent_due_date, status, utility, late_fee_per_day_paise "
                + "FROM billing.billing_cycles WHERE property_id = ? AND utility = true ORDER BY created_at", property);
    }

    @Test
    void aDraftGoesLiveAfter24HoursAsOneBillPerTenant() {
        unitsOnSince(30);

        ElectricityViews.EntryView draft = electricity.saveDraft(owner, property, units("100", 800, null));

        assertThat(draft.totalPaise()).isEqualTo(80_000L);
        assertThat(draft.shares()).extracting(ElectricityViews.ShareView::amountPaise).containsExactly(40_000L, 40_000L);
        assertThat(electricity.issueDue(Instant.now())).isZero();
        assertThat(electricityBills()).isEmpty();

        Instant live = Instant.now().plus(25, ChronoUnit.HOURS);
        assertThat(electricity.issueDue(live)).isEqualTo(1);

        List<Map<String, Object>> bills = electricityBills();
        assertThat(bills).hasSize(2);
        assertThat(bills).allSatisfy(bill -> {
            assertThat(bill.get("total_amount_paise")).isEqualTo(40_000L);
            assertThat(bill.get("status")).isEqualTo("UNPAID");
            assertThat(((java.sql.Date) bill.get("rent_due_date")).toLocalDate())
                    .isEqualTo(LocalDate.ofInstant(live, ElectricityBillingService.ZONE).plusDays(5));
            assertThat(bill.get("late_fee_per_day_paise")).isEqualTo(0L);
        });
        assertThat(electricity.roomHistory(owner, property, room)).hasSize(1);
    }

    @Test
    void aRoomCannotBeBilledAgainInside28Days() {
        unitsOnSince(30);
        electricity.saveDraft(owner, property, units("100", 800, null));
        electricity.issueDue(Instant.now().plus(25, ChronoUnit.HOURS));

        assertThatThrownBy(() -> electricity.saveDraft(owner, property, units("10", 800, null)))
                .isInstanceOf(ValidationException.class);
        ElectricityViews.RoomView view = electricity.overview(owner, property).rooms().get(0);
        assertThat(view.canBillNow()).isFalse();
        assertThat(view.canBillFrom()).isEqualTo(LocalDate.now(ElectricityBillingService.ZONE).plusDays(28));
    }

    @Test
    void aLeaversShareIsBilledAtExitAndSkippedWhenTheDraftGoesLive() {
        unitsOnSince(10);
        jdbc.update("UPDATE tenancy.tenancies SET status = 'ON_NOTICE' WHERE id = ?", first);
        electricity.saveDraft(owner, property, units("50", 1_000, first));

        ElectricityViews.ExitView exit = electricity.forExit(owner, first);
        assertThat(exit.draftShare().amountPaise()).isEqualTo(25_000L);

        BillingCycleResponse bill = electricity.billShareForExit(owner, first);
        assertThat(bill.totalAmountPaise()).isEqualTo(25_000L);
        assertThat(electricity.forExit(owner, first).shareBilled()).isTrue();

        electricity.issueDue(Instant.now().plus(25, ChronoUnit.HOURS));
        assertThat(electricityBills()).hasSize(2);
    }

    @Test
    void aFixedChargeBillsEveryMonthlyTenantOnItsBillDayOnce() {
        LocalDate today = LocalDate.now(ElectricityBillingService.ZONE);
        int billDay = Math.min(today.getDayOfMonth(), 28);
        electricity.updateSettings(owner, property, new ElectricityViews.UpdateSettings(ElectricityMode.FIXED, 60_000L, billDay, null));
        jdbc.update("UPDATE billing.property_electricity_settings SET enabled_on = ? WHERE property_id = ?",
                today.withDayOfMonth(billDay).minusDays(40), property);

        assertThat(electricity.runFixedCharges(today)).isEqualTo(1);
        assertThat(electricity.runFixedCharges(today)).isZero();

        assertThat(electricityBills()).hasSize(2).allSatisfy(bill -> assertThat(bill.get("total_amount_paise")).isEqualTo(60_000L));
        assertThat(electricity.fixedHistory(owner, property)).hasSize(2);
    }

    @Test
    void theModeCannotChangeWhileARoomHasADraft() {
        unitsOnSince(30);
        electricity.saveDraft(owner, property, units("100", 800, null));

        assertThatThrownBy(() -> electricity.updateSettings(owner, property,
                new ElectricityViews.UpdateSettings(ElectricityMode.OFF, null, null, null)))
                .isInstanceOf(ValidationException.class);
    }

    // ----- Billing starts from (user, 2026-11-23) -----

    private ElectricityViews.Settings unitsFrom(LocalDate startsOn) {
        return electricity.updateSettings(owner, property, new ElectricityViews.UpdateSettings(ElectricityMode.UNITS, null, null, startsOn));
    }

    @Test
    void aRoomsFirstPeriodStartsOnTheChosenDay() {
        LocalDate start = LocalDate.now(ElectricityBillingService.ZONE).minusDays(10);

        assertThat(unitsFrom(start).enabledOn()).isEqualTo(start);
        ElectricityViews.EntryView draft = electricity.saveDraft(owner, property, units("100", 800, null));

        assertThat(draft.periodStart()).isEqualTo(start);
    }

    @Test
    void perRoomBillingNeedsAStartDate() {
        assertThatThrownBy(() -> unitsFrom(null))
                .isInstanceOf(ValidationException.class)
                .hasMessage("Pick the day billing starts from");
    }

    @Test
    void aStartDateMustBeWithin60DaysBackAnd90DaysAhead() {
        LocalDate today = LocalDate.now(ElectricityBillingService.ZONE);

        assertThatThrownBy(() -> unitsFrom(today.minusDays(61))).isInstanceOf(ValidationException.class);
        assertThatThrownBy(() -> unitsFrom(today.plusDays(91))).isInstanceOf(ValidationException.class);
        assertThat(unitsFrom(today.plusDays(90)).enabledOn()).isEqualTo(today.plusDays(90));
    }

    @Test
    void aRoomCannotBeBilledBeforeBillingStarts() {
        LocalDate start = LocalDate.now(ElectricityBillingService.ZONE).plusDays(5);
        unitsFrom(start);

        ElectricityViews.RoomView view = electricity.overview(owner, property).rooms().get(0);
        assertThat(view.canBillNow()).isFalse();
        assertThat(view.canBillFrom()).isEqualTo(start.plusDays(1));
        assertThatThrownBy(() -> electricity.saveDraft(owner, property, units("10", 800, null)))
                .isInstanceOf(ValidationException.class)
                .hasMessageStartingWith("Electricity billing starts from ");
        jdbc.update("UPDATE tenancy.tenancies SET status = 'ON_NOTICE' WHERE id = ?", first);
        assertThatThrownBy(() -> electricity.saveDraft(owner, property, units("10", 800, first)))
                .isInstanceOf(ValidationException.class);
    }

    @Test
    void theStartDateMovesUntilARoomIsBilledFromIt() {
        LocalDate today = LocalDate.now(ElectricityBillingService.ZONE);
        unitsFrom(today.minusDays(10));

        assertThat(unitsFrom(today.minusDays(5)).enabledOn()).isEqualTo(today.minusDays(5));
        assertThat(electricity.settings(owner, property).startLocked()).isFalse();

        // A draft holds it until discarded, but does not lock it (user, 2026-11-26).
        electricity.saveDraft(owner, property, units("100", 800, null));
        assertThat(electricity.settings(owner, property).startLocked()).isFalse();
        assertThatThrownBy(() -> unitsFrom(today.minusDays(3)))
                .isInstanceOf(ValidationException.class)
                .hasMessage("A room has a draft from this start date. Discard it before changing the date");

        // Once the first bill goes out, the date is locked for good.
        electricity.issueDue(Instant.now().plus(25, ChronoUnit.HOURS));
        assertThat(electricity.settings(owner, property).startLocked()).isTrue();
        assertThatThrownBy(() -> unitsFrom(today.minusDays(3)))
                .isInstanceOf(ValidationException.class)
                .hasMessage("Bills have gone out from this start date, so it can't change");
    }

    @Test
    void sharesCarryTheTenantsRealName() {
        unitsOnSince(30);
        Map<UUID, String> names = new java.util.HashMap<>();
        tenancyModule.findByIds(List.of(first, second)).forEach((id, stay) -> names.put(id, stay.tenantName()));
        assertThat(names.values()).allSatisfy(name -> assertThat(name).isNotBlank().isNotEqualTo("Tenant"));

        ElectricityViews.EntryView draft = electricity.saveDraft(owner, property, units("100", 800, null));
        assertThat(draft.shares()).allSatisfy(share -> assertThat(share.tenantName()).isEqualTo(names.get(share.tenancyId())));

        // Shares saved before the fix hold the "Tenant" placeholder: history reads the live name (user, 2026-11-26).
        electricity.issueDue(Instant.now().plus(25, ChronoUnit.HOURS));
        jdbc.update("UPDATE billing.room_electricity_shares SET tenant_name = 'Tenant' WHERE bill_id = ?", draft.id());
        assertThat(electricity.roomHistory(owner, property, room).get(0).shares())
                .allSatisfy(share -> assertThat(share.tenantName()).isEqualTo(names.get(share.tenancyId())));
    }

    private int unfinishedEvents() {
        return jdbc.queryForObject("SELECT count(*) FROM event_publication WHERE completion_date IS NULL", Integer.class);
    }
}
