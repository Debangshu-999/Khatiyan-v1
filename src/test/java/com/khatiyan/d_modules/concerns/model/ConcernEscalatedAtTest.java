package com.khatiyan.d_modules.concerns.model;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

/**
 * When a concern first escalated is kept for good (2026-11-25, concerns analytics):
 * resolving resets the level to NONE, so the level alone could not say a resolved
 * concern had ever escalated.
 */
class ConcernEscalatedAtTest {

    private static final Instant RAISED = Instant.parse("2026-11-01T00:00:00Z");

    private static Concern concern() {
        Concern concern = Concern.raise(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                ConcernCategory.WIFI, "Connection drops", "Wi-Fi disconnects.");
        ReflectionTestUtils.setField(concern, "createdAt", RAISED);
        return concern;
    }

    @Test
    void theFirstRiseIsStampedAndOutlivesTheResolution() {
        Concern concern = concern();
        Instant firstRise = RAISED.plus(ConcernEscalationLevel.ATTENTION_THRESHOLD);

        assertThat(concern.refreshEscalationLevel(firstRise)).isTrue();
        assertThat(concern.getEscalatedAt()).isEqualTo(firstRise);

        // A later, higher level keeps the first time.
        concern.refreshEscalationLevel(RAISED.plus(ConcernEscalationLevel.CRITICAL_THRESHOLD));
        assertThat(concern.getEscalatedAt()).isEqualTo(firstRise);

        concern.resolve(UUID.randomUUID(), "Router restarted", RAISED.plus(ConcernEscalationLevel.CRITICAL_THRESHOLD).plusSeconds(60));
        assertThat(concern.getEscalationLevel()).isEqualTo(ConcernEscalationLevel.NONE);
        assertThat(concern.getEscalatedAt()).isEqualTo(firstRise);
    }

    @Test
    void aConcernThatNeverRoseHasNoStamp() {
        Concern concern = concern();
        assertThat(concern.refreshEscalationLevel(RAISED.plusSeconds(60))).isFalse();
        assertThat(concern.getEscalatedAt()).isNull();
    }
}
