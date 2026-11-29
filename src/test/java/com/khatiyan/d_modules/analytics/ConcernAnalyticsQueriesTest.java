package com.khatiyan.d_modules.analytics;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import com.khatiyan.d_modules.concerns.analytics.ConcernAnalytics;
import com.khatiyan.d_modules.concerns.analytics.ConcernAnalytics.AgeBucket;
import com.khatiyan.d_modules.concerns.analytics.ConcernAnalytics.CategoryCount;
import com.khatiyan.d_modules.concerns.analytics.ConcernAnalytics.DayCount;
import com.khatiyan.d_modules.concerns.analytics.ConcernAnalytics.Escalations;
import com.khatiyan.d_modules.concerns.analytics.ConcernAnalytics.ResolutionMinutes;
import com.khatiyan.d_modules.concerns.analytics.ConcernAnalytics.ResolutionTimes;
import com.khatiyan.d_modules.concerns.analytics.ConcernAnalytics.ResolverStats;
import com.khatiyan.d_modules.concerns.analytics.ConcernAnalytics.ResponseMinutes;
import com.khatiyan.d_modules.concerns.analytics.ConcernAnalytics.ResponseTimes;
import com.khatiyan.support.IntegrationTest;

/** The concerns module's analytics queries (P1.2, spec §5.5), against a real database. */
@IntegrationTest
@Transactional
class ConcernAnalyticsQueriesTest {

    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");
    private static final LocalDate TODAY = LocalDate.of(2026, 11, 20);
    private static final LocalDate NOV = LocalDate.of(2026, 11, 1);

    @Autowired private JdbcTemplate jdbc;
    @Autowired private ConcernAnalytics concerns;

    private AnalyticsFixtures fx;
    private UUID p;
    private UUID other;

    @BeforeEach
    void seed() {
        fx = new AnalyticsFixtures(jdbc);
        p = fx.property(Instant.parse("2026-01-01T00:00:00Z"));
        other = fx.property(Instant.parse("2026-01-01T00:00:00Z"));
    }

    /** An IST wall-clock time. */
    private static Instant ist(String localDateTime) {
        return LocalDateTime.parse(localDateTime).atZone(IST).toInstant();
    }

    private UUID raised(UUID property, String status, String at) {
        return fx.concern(property, "WIFI", status, ist(at), null, null, null, null, null);
    }

    @Test
    void openConcernsAgeByTheDaysSinceTheyWereRaised() {
        raised(p, "OPEN", "2026-11-20T08:00");
        raised(p, "UNDER_REVIEW", "2026-11-18T23:00");
        raised(p, "IN_PROGRESS", "2026-11-15T10:00");
        raised(p, "OPEN", "2026-11-10T10:00");
        raised(p, "OPEN", "2026-11-01T10:00");
        // Settled concerns and another property's never count.
        raised(p, "RESOLVED", "2026-11-01T10:00");
        raised(p, "CLOSED", "2026-11-01T10:00");
        raised(other, "OPEN", "2026-11-01T10:00");

        assertThat(concerns.openAgeing(p, TODAY)).containsExactlyInAnyOrder(
                new AgeBucket("UNDER_1_DAY", 1),
                new AgeBucket("D1_3", 1),
                new AgeBucket("D4_7", 1),
                new AgeBucket("D8_PLUS", 2));
    }

    @Test
    void responseTimeIsTheMedianWaitForTheFirstAction() {
        fx.concern(p, "WIFI", "UNDER_REVIEW", ist("2026-11-02T10:00"), ist("2026-11-02T11:00"), null, null, null, null);
        // Resolved straight away with no assignment: the resolution is the first action.
        fx.concern(p, "WIFI", "RESOLVED", ist("2026-11-03T10:00"), null, ist("2026-11-03T12:00"), null, null, null);
        fx.concern(p, "WIFI", "UNDER_REVIEW", ist("2026-11-04T10:00"), ist("2026-11-04T10:30"), null, null, null, null);
        // Nobody has acted on it yet: raised, not answered.
        raised(p, "OPEN", "2026-11-05T10:00");
        // Raised before the period.
        fx.concern(p, "WIFI", "UNDER_REVIEW", ist("2026-10-20T10:00"), ist("2026-10-25T10:00"), null, null, null, null);

        assertThat(concerns.responseTimes(p, NOV, TODAY)).isEqualTo(new ResponseTimes(4, 3, 60L));
    }

    @Test
    void eachAnsweredConcernGivesItsRaisedDayAndWaitForTheMonthlyLine() {
        fx.concern(p, "WIFI", "UNDER_REVIEW", ist("2026-11-02T10:00"), ist("2026-11-02T11:00"), null, null, null, null);
        fx.concern(p, "WIFI", "RESOLVED", ist("2026-11-03T10:00"), null, ist("2026-11-03T12:00"), null, null, null);
        raised(p, "OPEN", "2026-11-05T10:00");
        fx.concern(p, "WIFI", "UNDER_REVIEW", ist("2026-10-20T10:00"), ist("2026-10-20T10:30"), null, null, null, null);

        assertThat(concerns.responseMinutes(p, NOV, TODAY)).containsExactly(
                new ResponseMinutes(LocalDate.of(2026, 11, 2), 60),
                new ResponseMinutes(LocalDate.of(2026, 11, 3), 120));
    }

    @Test
    void resolutionTimeCountsConcernsResolvedInThePeriodWithTheirReopens() {
        UUID someone = UUID.randomUUID();
        for (int hours = 1; hours <= 5; hours++) {
            fx.concern(p, "WIFI", "RESOLVED", ist("2026-11-02T08:00"), null,
                    ist("2026-11-02T08:00").plusSeconds(hours * 3600L), someone,
                    hours == 2 ? ist("2026-11-04T08:00") : null, null);
        }
        // Resolved in October: not this period's.
        fx.concern(p, "WIFI", "CLOSED", ist("2026-10-02T08:00"), null, ist("2026-10-03T08:00"), someone, null, null);

        // Minutes 60, 120, 180, 240, 300: median 180, 90th percentile 276.
        assertThat(concerns.resolutionTimes(p, NOV, TODAY)).isEqualTo(new ResolutionTimes(5, 180L, 276L, 1));
    }

    @Test
    void eachResolvedConcernGivesItsResolvedDayAndTimeForTheMonthlyLine() {
        fx.concern(p, "WIFI", "RESOLVED", ist("2026-10-30T10:00"), null, ist("2026-11-02T10:00"), null, null, null);
        fx.concern(p, "WIFI", "CLOSED", ist("2026-11-03T10:00"), null, ist("2026-11-03T11:30"), null, null, null);
        fx.concern(p, "WIFI", "RESOLVED", ist("2026-10-01T10:00"), null, ist("2026-10-02T10:00"), null, null, null);

        assertThat(concerns.resolutionMinutes(p, NOV, TODAY)).containsExactly(
                new ResolutionMinutes(LocalDate.of(2026, 11, 2), 3 * 24 * 60),
                new ResolutionMinutes(LocalDate.of(2026, 11, 3), 90));
    }

    @Test
    void categoriesCountWhatWasRaisedInThePeriodInIndiaTime() {
        fx.concern(p, "WIFI", "OPEN", ist("2026-11-02T10:00"), null, null, null, null, null);
        fx.concern(p, "WIFI", "OPEN", ist("2026-11-03T10:00"), null, null, null, null, null);
        // 1 Nov at 01:30 in India, still 31 Oct in UTC: November's.
        fx.concern(p, "WATER", "OPEN", Instant.parse("2026-10-31T20:00:00Z"), null, null, null, null, null);
        fx.concern(p, "MESS", "OPEN", ist("2026-10-31T23:00"), null, null, null, null, null);

        assertThat(concerns.categories(p, NOV, TODAY)).containsExactly(
                new CategoryCount("WIFI", 2), new CategoryCount("WATER", 1));
    }

    @Test
    void resolversAreCountedWithTheirMedianTime() {
        UUID asha = fx.namedUser("Asha Roy");
        UUID ravi = fx.namedUser("Ravi Sen");
        fx.concern(p, "WIFI", "RESOLVED", ist("2026-11-02T08:00"), null, ist("2026-11-02T09:00"), asha, null, null);
        fx.concern(p, "WIFI", "RESOLVED", ist("2026-11-02T08:00"), null, ist("2026-11-02T11:00"), asha, null, null);
        fx.concern(p, "WIFI", "RESOLVED", ist("2026-11-02T08:00"), null, ist("2026-11-02T09:00"), ravi, null, null);

        assertThat(concerns.resolvers(p, NOV, TODAY)).containsExactly(
                new ResolverStats(asha, 2, 120L), new ResolverStats(ravi, 1, 60L));
    }

    @Test
    void escalationsCountConcernsRaisedInThePeriodThatEverEscalated() {
        // Escalated, then resolved: its level went back to NONE, its escalation stands.
        fx.concern(p, "WIFI", "RESOLVED", ist("2026-11-02T08:00"), null, ist("2026-11-05T08:00"), null, null,
                ist("2026-11-03T08:00"));
        raised(p, "OPEN", "2026-11-04T08:00");
        raised(p, "OPEN", "2026-11-05T08:00");
        fx.concern(p, "WIFI", "OPEN", ist("2026-10-02T08:00"), null, null, null, null, ist("2026-10-04T08:00"));

        assertThat(concerns.escalations(p, NOV, TODAY)).isEqualTo(new Escalations(3, 1));
    }

    @Test
    void raisedAndResolvedAreCountedOnTheirOwnDays() {
        fx.concern(p, "WIFI", "RESOLVED", ist("2026-11-01T10:00"), null, ist("2026-11-03T10:00"), null, null, null);
        raised(p, "OPEN", "2026-11-03T18:00");
        fx.concern(p, "WIFI", "RESOLVED", ist("2026-10-28T10:00"), null, ist("2026-11-01T09:00"), null, null, null);

        assertThat(concerns.raisedAndResolvedByDay(p, NOV, TODAY)).containsExactly(
                new DayCount(LocalDate.of(2026, 11, 1), 1, 1),
                new DayCount(LocalDate.of(2026, 11, 3), 1, 1));
    }
}
