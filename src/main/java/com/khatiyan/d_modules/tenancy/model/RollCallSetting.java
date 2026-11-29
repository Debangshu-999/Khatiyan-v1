package com.khatiyan.d_modules.tenancy.model;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

import com.khatiyan.c_shared.audit.BaseEntity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * A property's roll call (user, 2026-11-15): off by default, a window the owner
 * sets with no default, automatic check-in off by default, a 100 m radius.
 */
@Entity
@Table(name = "roll_call_settings", schema = "tenancy")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class RollCallSetting extends BaseEntity {

    public static final int RADIUS_METERS = 100;

    @Id
    @Column(name = "property_id", nullable = false, updatable = false)
    private UUID propertyId;

    @Column(nullable = false)
    private boolean enabled;

    @Column(name = "auto_check_in", nullable = false)
    private boolean autoCheckIn;

    @Column(name = "window_start_minute")
    private Integer windowStartMinute;

    @Column(name = "window_end_minute")
    private Integer windowEndMinute;

    /**
     * The window that still runs nights before {@link #windowEffectiveFrom}: a change
     * made once tonight's window had opened, or after it closed, starts the next night
     * (user, 2026-11-15). Null when nothing is waiting.
     */
    @Column(name = "previous_window_start_minute")
    private Integer previousWindowStartMinute;

    @Column(name = "previous_window_end_minute")
    private Integer previousWindowEndMinute;

    @Column(name = "window_effective_from")
    private LocalDate windowEffectiveFrom;

    @Column(name = "radius_meters", nullable = false)
    private int radiusMeters = RADIUS_METERS;

    public static RollCallSetting offFor(UUID propertyId) {
        RollCallSetting setting = new RollCallSetting();
        setting.propertyId = propertyId;
        return setting;
    }

    /** The window as saved: the one from {@link #windowEffectiveFrom} on, or now when nothing waits. */
    public RollCallWindow window() {
        return RollCallWindow.of(windowStartMinute, windowEndMinute);
    }

    private RollCallWindow previousWindow() {
        return windowEffectiveFrom == null ? null : RollCallWindow.of(previousWindowStartMinute, previousWindowEndMinute);
    }

    /** The window that runs a given night: the earlier one before a waiting change takes over. */
    public RollCallWindow windowFor(LocalDate night) {
        RollCallWindow previous = previousWindow();
        return previous != null && night.isBefore(windowEffectiveFrom) ? previous : window();
    }

    /** The window in force at this moment, read in India. */
    public RollCallWindow windowAt(LocalDateTime nowIst) {
        RollCallWindow previous = previousWindow();
        if (previous != null && previous.nightOf(nowIst).isBefore(windowEffectiveFrom)) {
            return previous;
        }
        return window();
    }

    /** The night a waiting change starts on, or null when the saved window already runs. */
    public LocalDate pendingWindowFrom(LocalDateTime nowIst) {
        RollCallWindow previous = previousWindow();
        return previous != null && previous.nightOf(nowIst).isBefore(windowEffectiveFrom) ? windowEffectiveFrom : null;
    }

    /** On only with a window: the switch cannot be on without one. */
    public boolean isOn() {
        return enabled && window() != null;
    }

    /**
     * Saves the settings. A new window starts tonight only while tonight's window has
     * not opened yet. Once it has opened, or closed, tonight keeps it and the new one
     * starts the next night (user, 2026-11-15). The first window ever set starts now.
     */
    public void update(boolean enabled, boolean autoCheckIn, Integer windowStartMinute, Integer windowEndMinute,
            LocalDateTime nowIst) {
        RollCallWindow running = windowAt(nowIst);
        RollCallWindow next = RollCallWindow.of(windowStartMinute, windowEndMinute);
        boolean changed = next == null ? running != null : !next.equals(running);
        LocalDate night = running == null ? null : running.nightOf(nowIst);
        boolean started = running != null
                && !nowIst.isBefore(night.atStartOfDay().plusMinutes(running.startMinute()));
        if (changed && started) {
            // Tonight keeps the window it opened with; the new one starts the next night.
            this.previousWindowStartMinute = running.startMinute();
            this.previousWindowEndMinute = running.endMinute();
            this.windowEffectiveFrom = night.plusDays(1);
        } else {
            // Not opened yet tonight, the first window ever, or saved back to what runs now: nothing waits.
            clearWaiting();
        }
        this.enabled = enabled;
        this.autoCheckIn = autoCheckIn;
        this.windowStartMinute = windowStartMinute;
        this.windowEndMinute = windowEndMinute;
    }

    private void clearWaiting() {
        this.previousWindowStartMinute = null;
        this.previousWindowEndMinute = null;
        this.windowEffectiveFrom = null;
    }
}
