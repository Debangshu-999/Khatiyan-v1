package com.khatiyan.d_modules.billing.electricity;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import com.khatiyan.c_shared.audit.BaseEntity;
import com.khatiyan.c_shared.exception.ValidationException;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * One room's units for one period (user, 2026-11-22): units × rate, split by
 * nights. A draft for 24 hours, editable or discarded; then every share is
 * issued as its own one-off Electricity bill.
 */
@Entity
@Table(name = "room_electricity_bills", schema = "billing")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class RoomElectricityBill extends BaseEntity {

    /** How long a draft stays editable before it is billed. */
    public static final Duration DRAFT_WINDOW = Duration.ofHours(24);
    /** Most photos kept per entry. */
    public static final int MAX_PHOTOS = 3;

    @Id
    @Column(nullable = false, updatable = false)
    private UUID id;

    @Column(name = "property_id", nullable = false, updatable = false)
    private UUID propertyId;

    @Column(name = "room_id", nullable = false, updatable = false)
    private UUID roomId;

    @Column(name = "period_start", nullable = false)
    private LocalDate periodStart;

    @Column(name = "period_end", nullable = false)
    private LocalDate periodEnd;

    @Column(name = "units", nullable = false, precision = 10, scale = 2)
    private BigDecimal units;

    @Column(name = "rate_paise", nullable = false)
    private long ratePaise;

    @Column(name = "total_paise", nullable = false)
    private long totalPaise;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "photo_urls", columnDefinition = "jsonb", nullable = false)
    private List<String> photoUrls = new ArrayList<>();

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private RoomElectricityBillStatus status;

    @Column(name = "goes_live_at", nullable = false)
    private Instant goesLiveAt;

    @Column(name = "issued_at")
    private Instant issuedAt;

    /** Drafted from End tenancy, inside the 28 days, so a leaver's share is billed. */
    @Column(name = "early_for_exit", nullable = false)
    private boolean earlyForExit;

    @Column(name = "created_by", nullable = false, updatable = false)
    private UUID createdBy;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "room_electricity_shares", schema = "billing", joinColumns = @JoinColumn(name = "bill_id"))
    @OrderColumn(name = "share_order")
    private List<RoomElectricityShare> shares = new ArrayList<>();

    public static RoomElectricityBill draft(UUID propertyId, UUID roomId, LocalDate periodStart, LocalDate periodEnd,
            BigDecimal units, long ratePaise, List<String> photoUrls, List<ElectricitySplit.Share> shares,
            boolean earlyForExit, UUID actorUserId, Instant now) {
        RoomElectricityBill bill = new RoomElectricityBill();
        bill.id = UUID.randomUUID();
        bill.propertyId = propertyId;
        bill.roomId = roomId;
        bill.status = RoomElectricityBillStatus.DRAFT;
        bill.earlyForExit = earlyForExit;
        bill.createdBy = actorUserId;
        bill.goesLiveAt = now.plus(DRAFT_WINDOW);
        bill.periodStart = periodStart;
        bill.periodEnd = periodEnd;
        bill.write(units, ratePaise, photoUrls, shares);
        return bill;
    }

    /** Units × rate in paise, rounded to the nearest paisa. */
    public static long totalOf(BigDecimal units, long ratePaise) {
        if (units == null || units.signum() <= 0) {
            throw new ValidationException("Enter the units used");
        }
        if (ratePaise <= 0) {
            throw new ValidationException("Enter the rate per unit");
        }
        return units.multiply(BigDecimal.valueOf(ratePaise)).setScale(0, RoundingMode.HALF_UP).longValueExact();
    }

    /** Edits a draft. The period and the 24 hours stay as they were. */
    public void edit(BigDecimal units, long ratePaise, List<String> photoUrls, List<ElectricitySplit.Share> shares) {
        ensureDraft();
        write(units, ratePaise, photoUrls, shares);
    }

    public void discard() {
        ensureDraft();
        this.status = RoomElectricityBillStatus.DISCARDED;
    }

    /** Every share billed (or skipped): the entry is now history. */
    void markIssued(Instant now) {
        ensureDraft();
        this.status = RoomElectricityBillStatus.ISSUED;
        this.issuedAt = now;
    }

    public boolean isDraft() {
        return status == RoomElectricityBillStatus.DRAFT;
    }

    private void write(BigDecimal units, long ratePaise, List<String> photoUrls, List<ElectricitySplit.Share> shares) {
        List<String> photos = photoUrls == null
                ? List.of()
                : photoUrls.stream().filter(url -> url != null && !url.isBlank()).toList();
        if (photos.size() > MAX_PHOTOS) {
            throw new ValidationException("Add up to " + MAX_PHOTOS + " photos");
        }
        long total = totalOf(units, ratePaise);
        if (shares == null || shares.isEmpty()) {
            throw new ValidationException("Nobody stayed in this room in the period, so there is nothing to bill");
        }
        this.units = units.setScale(2, RoundingMode.HALF_UP);
        this.ratePaise = ratePaise;
        this.totalPaise = total;
        this.photoUrls = new ArrayList<>(photos);
        this.shares.clear();
        shares.forEach(share -> this.shares.add(new RoomElectricityShare(share)));
    }

    private void ensureDraft() {
        if (!isDraft()) {
            throw new ValidationException("This entry is already billed");
        }
    }
}
