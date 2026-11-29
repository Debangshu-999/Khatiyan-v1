package com.khatiyan.d_modules.billing.electricity;

/** How a property bills electricity: off, by each room's units, or a fixed charge. Never both. */
public enum ElectricityMode {
    OFF,
    UNITS,
    FIXED
}
