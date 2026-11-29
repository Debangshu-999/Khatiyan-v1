package com.khatiyan.d_modules.concerns.repository;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import com.khatiyan.d_modules.analytics.AnalyticsFixtures;
import com.khatiyan.d_modules.concerns.model.Concern;
import com.khatiyan.support.IntegrationTest;

/**
 * Escalated concerns that someone has taken up (user, 2026-11-27): an action
 * center item counts them per property, and a reminder goes out three times a
 * day for each. Only IN_PROGRESS with a level counts.
 */
@IntegrationTest
@Transactional
class ConcernStalledEscalationQueriesTest {

    @Autowired private JdbcTemplate jdbc;
    @Autowired private ConcernRepository concerns;

    private AnalyticsFixtures fx;
    private UUID property;

    @BeforeEach
    void seed() {
        fx = new AnalyticsFixtures(jdbc);
        property = fx.property(Instant.parse("2026-01-01T00:00:00Z"));
    }

    private UUID concern(UUID propertyId, String status, String level) {
        UUID id = fx.concern(propertyId, "WIFI", status, Instant.parse("2026-11-01T06:00:00Z"), null, null, null, null, null);
        jdbc.update("UPDATE concern.concerns SET escalation_level = ? WHERE id = ?", level, id);
        return id;
    }

    @Test
    void countsOnlyTakenUpConcernsThatEscalated() {
        concern(property, "IN_PROGRESS", "ESCALATED");
        concern(property, "IN_PROGRESS", "CRITICAL");
        concern(property, "IN_PROGRESS", "NONE");
        concern(property, "OPEN", "CRITICAL");
        concern(fx.property(Instant.parse("2026-01-01T00:00:00Z")), "IN_PROGRESS", "CRITICAL");

        assertThat(concerns.countStalledEscalatedByPropertyId(property)).isEqualTo(2);
    }

    @Test
    void theReminderListHoldsEveryTakenUpEscalatedConcern() {
        UUID urgent = concern(property, "IN_PROGRESS", "ESCALATED");
        concern(property, "IN_PROGRESS", "NONE");
        concern(property, "UNDER_REVIEW", "CRITICAL");

        assertThat(concerns.findStalledEscalated()).extracting(Concern::getId).contains(urgent)
                .allSatisfy(id -> assertThat(id).isNotNull());
        assertThat(concerns.findStalledEscalated()).allSatisfy(concern -> {
            assertThat(concern.getStatus().name()).isEqualTo("IN_PROGRESS");
            assertThat(concern.getEscalationLevel().name()).isNotEqualTo("NONE");
        });
    }
}
