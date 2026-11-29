package com.khatiyan.c_shared.time;

import java.time.Clock;
import java.time.ZoneId;

/**
 * The app's time (user, 2026-11-23): every "now" goes through the injected {@link Clock}
 * bean, never a bare {@code LocalDate.now()} or {@code Instant.now()}, so tests can set
 * the time and "today" always means India's today, whatever zone the server runs in.
 *
 * <p>A service takes the clock by setter, defaulting to {@link #systemClock()}, so
 * tests that build it by hand still run on real India time:
 *
 * <pre>{@code
 * private Clock clock = AppTime.systemClock();
 *
 * @Autowired
 * void setClock(Clock clock) { this.clock = clock; }
 * }</pre>
 *
 * <p>{@code NoDirectNowCallsTest} keeps new bare calls out.
 */
public final class AppTime {

    /** Every calendar decision in the app is made in India time. */
    public static final ZoneId ZONE = ZoneId.of("Asia/Kolkata");

    private AppTime() {
    }

    /** The real clock, in India time. */
    public static Clock systemClock() {
        return Clock.system(ZONE);
    }
}
