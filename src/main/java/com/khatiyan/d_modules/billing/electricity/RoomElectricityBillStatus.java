package com.khatiyan.d_modules.billing.electricity;

/** A room's units entry: a 24-hour editable draft, then issued as bills; or discarded. */
public enum RoomElectricityBillStatus {
    DRAFT,
    ISSUED,
    DISCARDED
}
