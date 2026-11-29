package com.khatiyan.d_modules.concerns.model;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

/**
 * A taken-up concern escalates when it stays in progress (user, 2026-11-27):
 * Urgent 5 days after it was picked up or reopened, Critical after 7. A status
 * note does not restart the clock (see ConcernServiceTest). Untaken concerns keep
 * the 24/48/72 hour rule from when they were raised.
 */
class ConcernStalledEscalationTest {

    private static final Instant RAISED = Instant.parse("2026-11-01T00:00:00Z");
    private static final Instant TAKEN = RAISED.plus(Duration.ofHours(2));
    private static final UUID WORKER = UUID.randomUUID();

    private static Concern takenUp() {
        Concern concern = Concern.raise(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                ConcernCategory.WIFI, "Connection drops", "Wi-Fi disconnects.");
        ReflectionTestUtils.setField(concern, "createdAt", RAISED);
        concern.markInProgress(WORKER, TAKEN);
        return concern;
    }

    @Test
    void aTakenUpConcernStaysQuietForFiveDays() {
        Concern concern = takenUp();
        assertThat(concern.refreshEscalationLevel(TAKEN.plus(Duration.ofDays(5)).minusSeconds(1))).isFalse();
        assertThat(concern.getEscalationLevel()).isEqualTo(ConcernEscalationLevel.NONE);
    }

    @Test
    void fiveIdleDaysIsTheSecondLevelAndSevenTheThird() {
        Concern concern = takenUp();

        assertThat(concern.refreshEscalationLevel(TAKEN.plus(Duration.ofDays(5)))).isTrue();
        assertThat(concern.getEscalationLevel()).isEqualTo(ConcernEscalationLevel.ESCALATED);
        assertThat(concern.getEscalatedAt()).isEqualTo(TAKEN.plus(Duration.ofDays(5)));

        assertThat(concern.refreshEscalationLevel(TAKEN.plus(Duration.ofDays(7)))).isTrue();
        assertThat(concern.getEscalationLevel()).isEqualTo(ConcernEscalationLevel.CRITICAL);
    }

    @Test
    void aLevelEarnedWhileWaitingIsNotLoweredByBeingTakenUp() {
        Concern concern = Concern.raise(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                ConcernCategory.WIFI, "Connection drops", "Wi-Fi disconnects.");
        ReflectionTestUtils.setField(concern, "createdAt", RAISED);
        concern.refreshEscalationLevel(RAISED.plus(ConcernEscalationLevel.ATTENTION_THRESHOLD));
        Instant taken = RAISED.plus(Duration.ofHours(30));
        concern.markInProgress(WORKER, taken);

        assertThat(concern.refreshEscalationLevel(taken.plus(Duration.ofDays(1)))).isFalse();
        assertThat(concern.getEscalationLevel()).isEqualTo(ConcernEscalationLevel.ATTENTION);
    }

    @Test
    void aReopenedConcernCountsFromTheReopen() {
        Concern concern = takenUp();
        concern.resolve(WORKER, "Router restarted", TAKEN.plus(Duration.ofDays(1)));
        Instant reopened = TAKEN.plus(Duration.ofDays(2));
        concern.reopen("Still drops", reopened);

        assertThat(concern.refreshEscalationLevel(reopened.plus(Duration.ofDays(4)))).isFalse();
        assertThat(concern.refreshEscalationLevel(reopened.plus(Duration.ofDays(7)))).isTrue();
        assertThat(concern.getEscalationLevel()).isEqualTo(ConcernEscalationLevel.CRITICAL);
    }

    @Test
    void theLevelsHaveDisplayNamesAndNoneIsCalledEscalated() {
        assertThat(ConcernEscalationLevel.ATTENTION.displayName()).isEqualTo("Attention");
        assertThat(ConcernEscalationLevel.ESCALATED.displayName()).isEqualTo("Urgent");
        assertThat(ConcernEscalationLevel.CRITICAL.displayName()).isEqualTo("Critical");
    }
}
