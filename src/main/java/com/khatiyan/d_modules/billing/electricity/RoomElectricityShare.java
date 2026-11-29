package com.khatiyan.d_modules.billing.electricity;

import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/** One tenant's part of a room's electricity, and its bill once issued. */
@Embeddable
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class RoomElectricityShare {

    @Column(name = "tenancy_id", nullable = false)
    private UUID tenancyId;

    @Column(name = "tenant_name", nullable = false, length = 120)
    private String tenantName;

    @Column(name = "nights", nullable = false)
    private int nights;

    @Column(name = "amount_paise", nullable = false)
    private long amountPaise;

    @Column(name = "billing_cycle_id")
    private UUID billingCycleId;

    RoomElectricityShare(ElectricitySplit.Share share) {
        this.tenancyId = share.tenancyId();
        this.tenantName = share.tenantName();
        this.nights = share.nights();
        this.amountPaise = share.amountPaise();
    }

    void billedAs(UUID billingCycleId) {
        this.billingCycleId = billingCycleId;
    }

    public boolean isBilled() {
        return billingCycleId != null;
    }
}
