package com.khatiyan.d_modules.billing.electricity;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * How a room's electricity is shared (user, 2026-11-22): by each tenant's nights in
 * the room during the period. Nights run from the later of the move-in and the
 * period start to the earlier of the exit and the billing day. Stay outs do not
 * count (they are only the tenant's declaration). Paise left by rounding go to
 * the first share. Pure: no clock, no repository.
 */
public final class ElectricitySplit {

    private ElectricitySplit() {
    }

    /** One stay in the room: its id, the tenant's name, move-in and (if any) exit. */
    public record Stay(UUID tenancyId, String tenantName, LocalDate startDate, LocalDate endDate) {
    }

    /** One tenant's part of the bill. */
    public record Share(UUID tenancyId, String tenantName, int nights, long amountPaise) {
    }

    /** Nights a stay spent in the room between the period start and the billing day. */
    public static int nights(Stay stay, LocalDate periodStart, LocalDate billingDay) {
        LocalDate from = stay.startDate().isAfter(periodStart) ? stay.startDate() : periodStart;
        LocalDate to = stay.endDate() != null && stay.endDate().isBefore(billingDay) ? stay.endDate() : billingDay;
        long nights = ChronoUnit.DAYS.between(from, to);
        return (int) Math.max(0, nights);
    }

    /**
     * The shares of {@code totalPaise}, in the order the stays were given, leaving
     * out any stay with no nights. Empty when nobody stayed (no bill is made then).
     */
    public static List<Share> split(long totalPaise, List<Stay> stays, LocalDate periodStart, LocalDate billingDay) {
        List<Stay> present = new ArrayList<>();
        List<Integer> nights = new ArrayList<>();
        for (Stay stay : stays) {
            int stayed = nights(stay, periodStart, billingDay);
            if (stayed > 0) {
                present.add(stay);
                nights.add(stayed);
            }
        }
        long allNights = nights.stream().mapToLong(Integer::longValue).sum();
        if (allNights == 0 || totalPaise <= 0) {
            return List.of();
        }
        List<Share> shares = new ArrayList<>();
        long given = 0;
        for (int index = 0; index < present.size(); index++) {
            long amount = totalPaise * nights.get(index) / allNights;
            given += amount;
            shares.add(new Share(present.get(index).tenancyId(), present.get(index).tenantName(), nights.get(index), amount));
        }
        long left = totalPaise - given;
        if (left != 0) {
            Share first = shares.get(0);
            shares.set(0, new Share(first.tenancyId(), first.tenantName(), first.nights(), first.amountPaise() + left));
        }
        return List.copyOf(shares);
    }

    /** A fixed charge for one stay: the amount for a full period, scaled by its nights in it. */
    public static long fixedShare(long fixedAmountPaise, int nights, int periodNights) {
        if (nights <= 0 || periodNights <= 0) {
            return 0;
        }
        if (nights >= periodNights) {
            return fixedAmountPaise;
        }
        return fixedAmountPaise * nights / periodNights;
    }
}
