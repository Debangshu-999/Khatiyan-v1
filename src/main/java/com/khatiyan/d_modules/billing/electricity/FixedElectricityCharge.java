package com.khatiyan.d_modules.billing.electricity;

import java.time.LocalDate;
import java.util.UUID;

import com.khatiyan.c_shared.audit.BaseEntity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/** A fixed electricity charge billed to one stay on a bill day (user, 2026-11-22). */
@Entity
@Table(name = "fixed_electricity_charges", schema = "billing")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class FixedElectricityCharge extends BaseEntity {

    @Id
    @Column(nullable = false, updatable = false)
    private UUID id;

    @Column(name = "property_id", nullable = false, updatable = false)
    private UUID propertyId;

    @Column(name = "tenancy_id", nullable = false, updatable = false)
    private UUID tenancyId;

    @Column(name = "period_start", nullable = false)
    private LocalDate periodStart;

    @Column(name = "period_end", nullable = false)
    private LocalDate periodEnd;

    @Column(name = "nights", nullable = false)
    private int nights;

    @Column(name = "amount_paise", nullable = false)
    private long amountPaise;

    @Column(name = "billing_cycle_id", nullable = false)
    private UUID billingCycleId;

    public static FixedElectricityCharge of(UUID propertyId, UUID tenancyId, LocalDate periodStart, LocalDate periodEnd,
            int nights, long amountPaise, UUID billingCycleId) {
        FixedElectricityCharge charge = new FixedElectricityCharge();
        charge.id = UUID.randomUUID();
        charge.propertyId = propertyId;
        charge.tenancyId = tenancyId;
        charge.periodStart = periodStart;
        charge.periodEnd = periodEnd;
        charge.nights = nights;
        charge.amountPaise = amountPaise;
        charge.billingCycleId = billingCycleId;
        return charge;
    }
}
