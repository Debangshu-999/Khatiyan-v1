package com.khatiyan.d_modules.dashboard.api.dto;

import com.khatiyan.d_modules.billing.api.dto.PaymentIntentDigestResponse;
import java.time.Instant;
import java.util.List;

/**
 * Composite owner action center for a single property. Aggregates read-only
 * snapshots across the property, tenancy, billing, concern, and notice modules.
 */
public record ActionCenterResponse(
    ActionCenterProperty property,
    OccupancySnapshot occupancy,
    TenancySnapshot tenancy,
    MoneySnapshot money,
    TodayDigest today,
    AttentionSummary attention,
    /**
     * Booked stays that can't start because their bed is not free yet. A list,
     * not a count on {@code attention}: each item names its room.
     */
    List<BlockedBookingItem> blockedBookings,
    BudgetAttention budget,
    ConcernQueueSummary concerns,

    /**
     * UPI payment claims waiting on the owner — the Live digest tile.
     *
     * <p>Its own block rather than another count on {@code attention}: the tile
     * shows three figures, and the action centre's summary is a list of single
     * numbers.
     */
    PaymentIntentDigestResponse paymentIntents,
    com.khatiyan.d_modules.booking.api.dto.BookingAttentionSummary bookings,
    com.khatiyan.d_modules.lead.api.dto.VisitAttentionSummary visits,
    com.khatiyan.d_modules.enquiry.api.dto.EnquiryAttentionSummary enquiries,
    List<RecentActivityItem> recentActivity,
    /** Move-in checklists a tenant disputed, waiting on management (2026-11-21). */
    List<MoveInDisputeItem> moveInDisputes,
    Instant generatedAt
) {
}
