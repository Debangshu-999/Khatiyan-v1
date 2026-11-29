package com.khatiyan.d_modules.servicebalance.service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.function.Supplier;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import com.khatiyan.d_modules.servicebalance.api.dto.TopUpResponse;
import com.khatiyan.d_modules.servicebalance.model.ServiceBalanceTopUpStatus;

/**
 * Holds a top-up read open until the payment is settled, for a short while
 * (user, 2026-11-28).
 *
 * <p>While Razorpay's own checkout screen covers the app, Android pauses the
 * app's timers, so it cannot poll; but a reply to a request already in flight
 * still lands. The app asks with a wait, and this answers the moment the top-up
 * is PAID, FAILED or EXPIRED, or when the wait runs out, whichever is first.
 * Each look reconciles with the gateway, as an ordinary read does.
 *
 * <p>Capped below the app's 20 second request timeout.
 */
@Component
public class TopUpAwaiter {

    /** The longest a read is held, whatever is asked for. */
    public static final int MOST_WAIT_SECONDS = 15;
    static final Duration LOOK_EVERY = Duration.ofMillis(2500);

    /** Sleeps between looks. A seam, so tests do not wait for real. */
    interface Sleeper {
        void sleep(Duration duration) throws InterruptedException;
    }

    private final Clock clock;
    private final Sleeper sleeper;

    @Autowired
    public TopUpAwaiter(Clock clock) {
        this(clock, duration -> Thread.sleep(duration));
    }

    TopUpAwaiter(Clock clock, Sleeper sleeper) {
        this.clock = clock;
        this.sleeper = sleeper;
    }

    public TopUpResponse await(Supplier<TopUpResponse> read, int waitSeconds) {
        Instant until = clock.instant().plusSeconds(Math.min(Math.max(waitSeconds, 0), MOST_WAIT_SECONDS));
        TopUpResponse latest = read.get();
        while (!settled(latest.status())) {
            Duration left = Duration.between(clock.instant(), until);
            if (left.isNegative() || left.isZero()) {
                return latest;
            }
            try {
                sleeper.sleep(left.compareTo(LOOK_EVERY) < 0 ? left : LOOK_EVERY);
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                return latest;
            }
            latest = read.get();
        }
        return latest;
    }

    private static boolean settled(ServiceBalanceTopUpStatus status) {
        return status == ServiceBalanceTopUpStatus.PAID
                || status == ServiceBalanceTopUpStatus.FAILED
                || status == ServiceBalanceTopUpStatus.EXPIRED;
    }
}
