package com.khatiyan.d_modules.concerns.repository;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import com.khatiyan.d_modules.analytics.AnalyticsFixtures;
import com.khatiyan.d_modules.concerns.model.Concern;
import com.khatiyan.support.IntegrationTest;

/**
 * Concern history pages in the database (user, 2026-11-27): the screen took long
 * to open because every resolved concern was loaded and built before one page
 * was cut from them. The search by concern ID runs in the same query.
 */
@IntegrationTest
@Transactional
class ConcernHistoryPageTest {

    @Autowired private JdbcTemplate jdbc;
    @Autowired private ConcernRepository concerns;

    private AnalyticsFixtures fx;
    private UUID property;

    @BeforeEach
    void seed() {
        fx = new AnalyticsFixtures(jdbc);
        property = fx.property(Instant.parse("2026-01-01T00:00:00Z"));
    }

    private UUID concern(UUID propertyId, String status) {
        return fx.concern(propertyId, "WIFI", status, Instant.parse("2026-11-01T06:00:00Z"), null, null, null, null, null);
    }

    @Test
    void onlyThisPropertysResolvedAndClosedConcernsInPages() {
        concern(property, "RESOLVED");
        concern(property, "CLOSED");
        concern(property, "RESOLVED");
        concern(property, "OPEN");
        UUID other = fx.property(Instant.parse("2026-01-01T00:00:00Z"));
        concern(other, "RESOLVED");

        Page<Concern> first = concerns.findHistoryPage(property, "", PageRequest.of(0, 2));
        Page<Concern> second = concerns.findHistoryPage(property, "", PageRequest.of(1, 2));

        assertThat(first.getTotalElements()).isEqualTo(3);
        assertThat(first.getContent()).hasSize(2);
        assertThat(first.hasNext()).isTrue();
        assertThat(second.getContent()).hasSize(1);
    }

    @Test
    void searchesByConcernIdInTheSameQuery() {
        UUID wanted = concern(property, "RESOLVED");
        concern(property, "RESOLVED");
        String code = jdbc.queryForObject("SELECT reference_code FROM concern.concerns WHERE id = ?", String.class, wanted);

        Page<Concern> found = concerns.findHistoryPage(property, code.substring(code.length() - 4).toUpperCase(), PageRequest.of(0, 20));

        assertThat(found.getContent()).extracting(Concern::getId).contains(wanted);
        assertThat(found.getTotalElements()).isLessThanOrEqualTo(2);
    }
}
