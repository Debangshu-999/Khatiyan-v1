package com.khatiyan.d_modules.billing.electricity;

import java.time.LocalDate;
import java.util.UUID;

import com.khatiyan.c_shared.audit.BaseEntity;
import com.khatiyan.c_shared.exception.ValidationException;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * A property's electricity billing (user, 2026-11-22): off, per-room units or a
 * fixed charge. Its start day begins the first period: today for a fixed charge, the
 * owner's pick for per room (2026-11-23).
 */
@Entity
@Table(name = "property_electricity_settings", schema = "billing")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class PropertyElectricitySettings extends BaseEntity {

    @Id
    @Column(name = "property_id", nullable = false, updatable = false)
    private UUID propertyId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private ElectricityMode mode;

    /** The day the current mode was turned on: a room's first period starts here. */
    @Column(name = "enabled_on")
    private LocalDate enabledOn;

    @Column(name = "fixed_amount_paise")
    private Long fixedAmountPaise;

    @Column(name = "fixed_bill_day")
    private Integer fixedBillDay;

    /** The last bill day a fixed charge ran for; the next period starts there. */
    @Column(name = "last_fixed_run_on")
    private LocalDate lastFixedRunOn;

    public static PropertyElectricitySettings off(UUID propertyId) {
        PropertyElectricitySettings settings = new PropertyElectricitySettings();
        settings.propertyId = propertyId;
        settings.mode = ElectricityMode.OFF;
        return settings;
    }

    /** How far back and ahead per-room billing may start (user, 2026-11-23). */
    public static final int START_DAYS_BACK = 60;
    public static final int START_DAYS_AHEAD = 90;

    /**
     * Switches the mode. A fixed charge's first period starts today; per room starts on the
     * day the owner picks, `startsOn` (user, 2026-11-23), which may move while per room stays on.
     */
    public void apply(ElectricityMode next, Long fixedAmountPaise, Integer fixedBillDay, LocalDate startsOn, LocalDate today) {
        if (next == null) {
            throw new ValidationException("Choose how electricity is billed");
        }
        if (next == ElectricityMode.FIXED) {
            if (fixedAmountPaise == null || fixedAmountPaise <= 0) {
                throw new ValidationException("Enter the fixed charge");
            }
            if (fixedBillDay == null || fixedBillDay < 1 || fixedBillDay > 28) {
                throw new ValidationException("Bill day must be between 1 and 28");
            }
        }
        if (next == ElectricityMode.UNITS) {
            if (startsOn == null) {
                throw new ValidationException("Pick the day billing starts from");
            }
            if (startsOn.isBefore(today.minusDays(START_DAYS_BACK))) {
                throw new ValidationException("Billing can start at most " + START_DAYS_BACK + " days back");
            }
            if (startsOn.isAfter(today.plusDays(START_DAYS_AHEAD))) {
                throw new ValidationException("Billing can start at most " + START_DAYS_AHEAD + " days ahead");
            }
        }
        if (next != mode) {
            this.enabledOn = switch (next) {
                case OFF -> null;
                case UNITS -> startsOn;
                case FIXED -> today;
            };
            this.lastFixedRunOn = null;
        } else if (next == ElectricityMode.UNITS) {
            this.enabledOn = startsOn;
        }
        this.mode = next;
        this.fixedAmountPaise = next == ElectricityMode.FIXED ? fixedAmountPaise : null;
        this.fixedBillDay = next == ElectricityMode.FIXED ? fixedBillDay : null;
    }

    /** Where the current fixed period starts: the last bill day, or the day it was turned on. */
    public LocalDate fixedPeriodStart() {
        return lastFixedRunOn != null ? lastFixedRunOn : enabledOn;
    }

    void fixedRanOn(LocalDate billDay) {
        this.lastFixedRunOn = billDay;
    }
}
