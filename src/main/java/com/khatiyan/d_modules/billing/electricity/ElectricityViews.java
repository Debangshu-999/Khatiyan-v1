package com.khatiyan.d_modules.billing.electricity;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** What the electricity screens send and read (user, 2026-11-22). */
public final class ElectricityViews {

    private ElectricityViews() {
    }

    public record Settings(
            UUID propertyId,
            ElectricityMode mode,
            LocalDate enabledOn,
            Long fixedAmountPaise,
            Integer fixedBillDay,
            /** The next day a fixed charge is billed. Null unless the mode is FIXED. */
            LocalDate nextFixedBillOn,
            /** True while a room has a draft: the mode cannot change until it goes live or is discarded. */
            boolean hasDrafts,
            /** Per room: a bill has gone out from the start day, so it can no longer change (user, 2026-11-26). */
            boolean startLocked,
            long version) {
    }

    public record UpdateSettings(ElectricityMode mode, Long fixedAmountPaise, Integer fixedBillDay,
            /** Per room: the day billing starts from, a room's first period (user, 2026-11-23). */
            LocalDate startsOn) {
    }

    public record ShareView(UUID tenancyId, String tenantName, int nights, long amountPaise,
            String billReferenceCode) {
    }

    public record EntryView(
            UUID id,
            UUID roomId,
            String roomNumber,
            LocalDate periodStart,
            LocalDate periodEnd,
            BigDecimal units,
            long ratePaise,
            long totalPaise,
            List<String> photoUrls,
            RoomElectricityBillStatus status,
            Instant goesLiveAt,
            Instant issuedAt,
            boolean earlyForExit,
            List<ShareView> shares,
            long version) {
    }

    public record RoomView(
            UUID roomId,
            String roomNumber,
            String floor,
            /** Monthly tenants in the room now: daily guests are never charged. */
            int tenants,
            /** Where the next period starts: the last bill's day, or the day billing was turned on. */
            LocalDate periodStart,
            /** The first day the room can be billed again (28 days after its last bill). */
            LocalDate canBillFrom,
            boolean canBillNow,
            EntryView lastIssued,
            EntryView draft) {
    }

    public record Overview(Settings settings, List<RoomView> rooms) {
    }

    public record PreviewRequest(UUID roomId, BigDecimal units, Long ratePaise, UUID exitTenancyId) {
    }

    public record Preview(LocalDate periodStart, LocalDate periodEnd, long totalPaise, List<ShareView> shares) {
    }

    public record SaveDraft(UUID roomId, BigDecimal units, Long ratePaise, List<String> photoUrls,
            /** Set when drafted from End tenancy: allowed inside the 28 days, for this leaver's room. */
            UUID exitTenancyId) {
    }

    public record FixedChargeView(UUID tenancyId, String tenantName, LocalDate periodStart, LocalDate periodEnd,
            int nights, long amountPaise, String billReferenceCode) {
    }

    /** What End tenancy needs to know about this stay's electricity. */
    public record ExitView(
            ElectricityMode mode,
            UUID roomId,
            String roomNumber,
            /** This stay's share in a draft not yet billed. Null when there is none. */
            ShareView draftShare,
            /** Its share already billed from a draft (its bill is among the stay's unpaid bills). */
            boolean shareBilled,
            /** True when the room can be drafted now for this exit. */
            boolean canDraftForExit,
            LocalDate periodStart) {
    }
}
