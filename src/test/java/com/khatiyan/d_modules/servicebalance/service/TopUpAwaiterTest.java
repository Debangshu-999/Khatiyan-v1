package com.khatiyan.d_modules.servicebalance.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.khatiyan.d_modules.servicebalance.api.dto.TopUpResponse;
import com.khatiyan.d_modules.servicebalance.model.ServiceBalanceTopUpStatus;

/**
 * The app holds one request open while Razorpay's own screen covers it (user,
 * 2026-11-28): Android pauses the app's timers then, but a reply still lands.
 */
class TopUpAwaiterTest {

    private static TopUpResponse topUp(ServiceBalanceTopUpStatus status) {
        return new TopUpResponse(UUID.randomUUID(), 10_000, status, "order_1", "rzp_key", "INR", "url", null, null);
    }

    /** A clock the sleeper moves, so no test waits for real. */
    private static final class FakeTime {
        Instant now = Instant.parse("2026-11-28T10:00:00Z");
        final List<Duration> slept = new ArrayList<>();
        Clock clock() {
            return new Clock() {
                @Override public ZoneOffset getZone() { return ZoneOffset.UTC; }
                @Override public Clock withZone(java.time.ZoneId zone) { return this; }
                @Override public Instant instant() { return now; }
            };
        }
        TopUpAwaiter.Sleeper sleeper() {
            return (duration) -> {
                slept.add(duration);
                now = now.plus(duration);
            };
        }
    }

    @Test
    void readsOnceWithoutAWait() {
        FakeTime time = new FakeTime();
        TopUpAwaiter awaiter = new TopUpAwaiter(time.clock(), time.sleeper());
        int[] reads = {0};
        TopUpResponse result = awaiter.await(() -> { reads[0]++; return topUp(ServiceBalanceTopUpStatus.CREATED); }, 0);
        assertThat(result.status()).isEqualTo(ServiceBalanceTopUpStatus.CREATED);
        assertThat(reads[0]).isEqualTo(1);
        assertThat(time.slept).isEmpty();
    }

    @Test
    void answersAsSoonAsTheTopUpIsSettled() {
        FakeTime time = new FakeTime();
        TopUpAwaiter awaiter = new TopUpAwaiter(time.clock(), time.sleeper());
        Deque<ServiceBalanceTopUpStatus> statuses = new ArrayDeque<>(List.of(
                ServiceBalanceTopUpStatus.CREATED, ServiceBalanceTopUpStatus.AUTHORIZED, ServiceBalanceTopUpStatus.PAID));
        TopUpResponse result = awaiter.await(() -> topUp(statuses.pop()), 15);
        assertThat(result.status()).isEqualTo(ServiceBalanceTopUpStatus.PAID);
        assertThat(time.slept).hasSize(2);
    }

    @Test
    void givesUpAtTheCapEvenWhenAskedForLonger() {
        FakeTime time = new FakeTime();
        TopUpAwaiter awaiter = new TopUpAwaiter(time.clock(), time.sleeper());
        TopUpResponse result = awaiter.await(() -> topUp(ServiceBalanceTopUpStatus.CREATED), 600);
        assertThat(result.status()).isEqualTo(ServiceBalanceTopUpStatus.CREATED);
        Duration total = time.slept.stream().reduce(Duration.ZERO, Duration::plus);
        assertThat(total).isLessThanOrEqualTo(Duration.ofSeconds(TopUpAwaiter.MOST_WAIT_SECONDS));
    }
}
