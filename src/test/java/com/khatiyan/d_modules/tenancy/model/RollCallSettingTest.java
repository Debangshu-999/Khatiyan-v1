package com.khatiyan.d_modules.tenancy.model;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

import org.junit.jupiter.api.Test;

/**
 * A window change waits for the next night once tonight's window has opened
 * (user, 2026-11-15): before it opens the change runs tonight; once it is open,
 * or over, tonight keeps it and the new one starts the next night.
 */
class RollCallSettingTest {

    private static final LocalDate DAY = LocalDate.of(2026, 11, 15);

    private static LocalDateTime at(LocalDate day, int hour, int minute) {
        return day.atTime(hour, minute);
    }

    private static RollCallSetting windowed(int start, int end) {
        RollCallSetting setting = RollCallSetting.offFor(UUID.randomUUID());
        setting.update(true, false, start, end, at(DAY, 0, 0));
        return setting;
    }

    @Test
    void theFirstWindowEverSetRunsAtOnce() {
        RollCallSetting setting = RollCallSetting.offFor(UUID.randomUUID());

        setting.update(true, false, 21 * 60, 23 * 60, at(DAY, 21, 30));

        assertThat(setting.windowAt(at(DAY, 21, 30)).isOpen(at(DAY, 21, 30))).isTrue();
        assertThat(setting.pendingWindowFrom(at(DAY, 21, 30))).isNull();
    }

    @Test
    void aChangeBeforeTonightsWindowOpensRunsTonight() {
        RollCallSetting setting = windowed(21 * 60, 23 * 60);

        setting.update(true, false, 20 * 60, 22 * 60, at(DAY, 18, 0));

        assertThat(setting.windowAt(at(DAY, 20, 30))).isEqualTo(new RollCallWindow(20 * 60, 22 * 60));
        assertThat(setting.pendingWindowFrom(at(DAY, 18, 0))).isNull();
    }

    @Test
    void aChangeWhileTheWindowIsOpenWaitsForTheNextNight() {
        RollCallSetting setting = windowed(21 * 60, 23 * 60);

        setting.update(true, false, 22 * 60 + 30, 23 * 60 + 30, at(DAY, 21, 30));

        assertThat(setting.windowAt(at(DAY, 21, 45))).isEqualTo(new RollCallWindow(21 * 60, 23 * 60));
        assertThat(setting.windowFor(DAY)).isEqualTo(new RollCallWindow(21 * 60, 23 * 60));
        assertThat(setting.pendingWindowFrom(at(DAY, 21, 45))).isEqualTo(DAY.plusDays(1));
        assertThat(setting.windowAt(at(DAY.plusDays(1), 22, 45))).isEqualTo(new RollCallWindow(22 * 60 + 30, 23 * 60 + 30));
        assertThat(setting.windowFor(DAY.plusDays(1))).isEqualTo(new RollCallWindow(22 * 60 + 30, 23 * 60 + 30));
    }

    /** The case that started this: moved to 12:00 to 14:30 at 14:12, after 13:00 to 14:00 had run. */
    @Test
    void aChangeAfterTheWindowClosedDoesNotReopenItToday() {
        RollCallSetting setting = windowed(13 * 60, 14 * 60);

        setting.update(true, false, 12 * 60, 14 * 60 + 30, at(DAY, 14, 12));

        assertThat(setting.windowAt(at(DAY, 14, 15)).isOpen(at(DAY, 14, 15))).isFalse();
        assertThat(setting.windowAt(at(DAY.plusDays(1), 14, 15)).isOpen(at(DAY.plusDays(1), 14, 15))).isTrue();
    }

    /** Past midnight the open window still belongs to last night, so tonight takes the change. */
    @Test
    void aChangeAfterMidnightInsideACrossingWindowStartsTonight() {
        RollCallSetting setting = windowed(22 * 60, 60);
        LocalDate next = DAY.plusDays(1);

        setting.update(true, false, 23 * 60, 2 * 60, at(next, 0, 30));

        assertThat(setting.windowAt(at(next, 0, 40))).isEqualTo(new RollCallWindow(22 * 60, 60));
        assertThat(setting.windowAt(at(next, 23, 30))).isEqualTo(new RollCallWindow(23 * 60, 2 * 60));
    }

    @Test
    void savingBackTheWindowThatRunsTonightCancelsTheWait() {
        RollCallSetting setting = windowed(21 * 60, 23 * 60);
        setting.update(true, false, 22 * 60, 23 * 60, at(DAY, 21, 30));

        setting.update(true, false, 21 * 60, 23 * 60, at(DAY, 21, 40));

        assertThat(setting.pendingWindowFrom(at(DAY, 21, 40))).isNull();
        assertThat(setting.windowAt(at(DAY.plusDays(1), 21, 30))).isEqualTo(new RollCallWindow(21 * 60, 23 * 60));
    }

    @Test
    void anOnOffSwitchAloneMovesNoWindow() {
        RollCallSetting setting = windowed(21 * 60, 23 * 60);

        setting.update(false, true, 21 * 60, 23 * 60, at(DAY, 21, 30));

        assertThat(setting.pendingWindowFrom(at(DAY, 21, 30))).isNull();
        assertThat(setting.isOn()).isFalse();
        assertThat(setting.isAutoCheckIn()).isTrue();
    }
}
