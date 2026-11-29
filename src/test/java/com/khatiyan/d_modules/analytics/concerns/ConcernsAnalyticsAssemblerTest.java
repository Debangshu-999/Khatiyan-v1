package com.khatiyan.d_modules.analytics.concerns;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.LocalDate;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.khatiyan.a_auth.analytics.AuthAnalytics;
import com.khatiyan.d_modules.analytics.metric.AnalyticsContext;
import com.khatiyan.d_modules.analytics.metric.Figure;
import com.khatiyan.d_modules.analytics.metric.MetricKey;
import com.khatiyan.d_modules.analytics.metric.MetricResult;
import com.khatiyan.d_modules.analytics.metric.MetricStatus;
import com.khatiyan.d_modules.analytics.metric.Part;
import com.khatiyan.d_modules.analytics.metric.Unit;
import com.khatiyan.d_modules.analytics.period.AnalyticsPeriodResolver;
import com.khatiyan.d_modules.analytics.period.PeriodPreset;
import com.khatiyan.d_modules.concerns.analytics.ConcernAnalytics;
import com.khatiyan.d_modules.property.analytics.PropertyAnalytics;

/** The Concerns division, spec §5.5 (P1.2, 2026-11-25). */
class ConcernsAnalyticsAssemblerTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 11, 20);
    private static final LocalDate JOINED = LocalDate.of(2025, 1, 1);
    private final UUID property = UUID.randomUUID();
    private ConcernAnalytics concerns;
    private AuthAnalytics auth;
    private PropertyAnalytics properties;
    private ConcernsAnalyticsAssembler assembler;

    @BeforeEach
    void setUp() {
        concerns = mock(ConcernAnalytics.class);
        auth = mock(AuthAnalytics.class);
        properties = mock(PropertyAnalytics.class);
        assembler = new ConcernsAnalyticsAssembler(concerns, auth, properties);
    }

    private AnalyticsContext context(PeriodPreset preset, MetricKey first, MetricKey... rest) {
        return new AnalyticsContext(property, AnalyticsPeriodResolver.resolve(preset, null, null, TODAY, JOINED),
                TODAY, EnumSet.of(first, rest));
    }

    private MetricResult only(PeriodPreset preset, MetricKey key) {
        List<MetricResult> results = assembler.assemble(context(preset, key));
        assertThat(results).hasSize(1);
        return results.get(0);
    }

    private static Figure figure(MetricResult result, String key) {
        return result.figures().stream().filter(f -> f.key().equals(key)).findFirst().orElse(null);
    }

    @Test
    void openAgeingZeroFillsEveryBandInOrder() {
        when(concerns.openAgeing(property, TODAY)).thenReturn(List.of(new ConcernAnalytics.AgeBucket("D8_PLUS", 2)));
        MetricResult ageing = only(PeriodPreset.THIS_MONTH, MetricKey.CONCERNS_OPEN_AGEING);
        assertThat(ageing.parts()).extracting(Part::key).containsExactly("UNDER_1_DAY", "D1_3", "D4_7", "D8_PLUS");
        assertThat(ageing.parts()).extracting(Part::value).containsExactly(0L, 0L, 0L, 2L);
        assertThat(figure(ageing, "open").value()).isEqualTo(2);
        assertThat(ageing.status()).isEqualTo(MetricStatus.OK);
    }

    @Test
    void responseTimeNeedsFiveAnsweredConcerns() {
        when(concerns.responseTimes(eq(property), any(), any())).thenReturn(new ConcernAnalytics.ResponseTimes(6, 4, 90L));
        MetricResult response = only(PeriodPreset.THIS_MONTH, MetricKey.CONCERNS_RESPONSE_TIME);
        assertThat(response.status()).isEqualTo(MetricStatus.TOO_FEW);
        assertThat(figure(response, "median").unit()).isEqualTo(Unit.MINUTES);
        assertThat(figure(response, "waiting").value()).isEqualTo(2);
    }

    @Test
    void responseTimeHasEachMonthsMedianAndTheirAverage() {
        when(concerns.responseTimes(eq(property), any(), any())).thenReturn(new ConcernAnalytics.ResponseTimes(6, 5, 60L));
        when(concerns.responseMinutes(eq(property), any(), any())).thenReturn(List.of(
                // September: 30, 60, 90 → median 60. October: none. November: 100, 200 → median 150.
                new ConcernAnalytics.ResponseMinutes(LocalDate.of(2026, 9, 2), 30),
                new ConcernAnalytics.ResponseMinutes(LocalDate.of(2026, 9, 9), 90),
                new ConcernAnalytics.ResponseMinutes(LocalDate.of(2026, 9, 30), 60),
                new ConcernAnalytics.ResponseMinutes(LocalDate.of(2026, 11, 1), 100),
                new ConcernAnalytics.ResponseMinutes(LocalDate.of(2026, 11, 20), 200)));
        MetricResult response = only(PeriodPreset.LAST_3_MONTHS, MetricKey.CONCERNS_RESPONSE_TIME);

        assertThat(response.series()).hasSize(3);
        assertThat(response.series().get(0).values()).containsEntry("median", 60L).containsEntry("answered", 3L);
        // A month nobody was answered in has no median, so the line breaks there.
        assertThat(response.series().get(1).values()).doesNotContainKey("median").containsEntry("answered", 0L);
        assertThat(response.series().get(2).values()).containsEntry("median", 150L);
        assertThat(response.seriesUnit()).isEqualTo(Unit.MINUTES);
        // The average of the months that have a median: (60 + 150) / 2.
        assertThat(figure(response, "average_median").value()).isEqualTo(105);
    }

    @Test
    void aSingleMonthHasNoAverageOfMonths() {
        when(concerns.responseTimes(eq(property), any(), any())).thenReturn(new ConcernAnalytics.ResponseTimes(5, 5, 60L));
        when(concerns.responseMinutes(eq(property), any(), any())).thenReturn(List.of(
                new ConcernAnalytics.ResponseMinutes(LocalDate.of(2026, 11, 2), 60)));
        assertThat(figure(only(PeriodPreset.THIS_MONTH, MetricKey.CONCERNS_RESPONSE_TIME), "average_median")).isNull();
    }

    @Test
    void theSlowestTenPercentIsSentOnlyFromTenResolved() {
        when(concerns.resolutionTimes(eq(property), any(), any())).thenReturn(new ConcernAnalytics.ResolutionTimes(7, 180L, 276L, 1));
        MetricResult seven = only(PeriodPreset.THIS_MONTH, MetricKey.CONCERNS_RESOLUTION_TIME);
        assertThat(figure(seven, "median").value()).isEqualTo(180);
        assertThat(figure(seven, "p90")).isNull();

        when(concerns.resolutionTimes(eq(property), any(), any())).thenReturn(new ConcernAnalytics.ResolutionTimes(10, 180L, 276L, 1));
        assertThat(figure(only(PeriodPreset.THIS_MONTH, MetricKey.CONCERNS_RESOLUTION_TIME), "p90").value()).isEqualTo(276);
    }

    @Test
    void resolutionTimeHasEachMonthsMedianAndTheirAverage() {
        when(concerns.resolutionTimes(eq(property), any(), any())).thenReturn(new ConcernAnalytics.ResolutionTimes(12, 120L, 600L, 0));
        when(concerns.resolutionMinutes(eq(property), any(), any())).thenReturn(List.of(
                new ConcernAnalytics.ResolutionMinutes(LocalDate.of(2026, 9, 2), 100),
                new ConcernAnalytics.ResolutionMinutes(LocalDate.of(2026, 10, 9), 300),
                new ConcernAnalytics.ResolutionMinutes(LocalDate.of(2026, 10, 10), 500)));
        MetricResult resolution = only(PeriodPreset.LAST_3_MONTHS, MetricKey.CONCERNS_RESOLUTION_TIME);

        assertThat(resolution.series()).extracting(point -> point.values().get("median")).containsExactly(100L, 400L, null);
        // (100 + 400) / 2; November has no resolution so it is left out.
        assertThat(figure(resolution, "average_median").value()).isEqualTo(250);
        assertThat(figure(resolution, "p90").value()).isEqualTo(600);
    }

    @Test
    void categoriesAreSortedLargestFirstWithEmptyOnesLeftOut() {
        when(concerns.categories(eq(property), any(), any())).thenReturn(List.of(
                new ConcernAnalytics.CategoryCount("WATER", 1), new ConcernAnalytics.CategoryCount("WIFI", 4)));
        MetricResult categories = only(PeriodPreset.THIS_MONTH, MetricKey.CONCERNS_CATEGORIES);
        assertThat(categories.parts()).extracting(Part::key).containsExactly("WIFI", "WATER");
        assertThat(categories.sampleSize()).isEqualTo(5);
    }

    @Test
    void theOwnerReadsAsYouAndStaffByName() {
        UUID owner = UUID.randomUUID();
        UUID asha = UUID.randomUUID();
        when(properties.ownerId(property)).thenReturn(owner);
        when(concerns.resolvers(eq(property), any(), any())).thenReturn(List.of(
                new ConcernAnalytics.ResolverStats(asha, 3, 120L), new ConcernAnalytics.ResolverStats(owner, 2, 60L)));
        when(auth.fullNames(any())).thenReturn(Map.of(asha, "Asha Roy", owner, "The Owner"));

        MetricResult staff = only(PeriodPreset.THIS_MONTH, MetricKey.CONCERNS_STAFF_PERFORMANCE);
        assertThat(staff.parts()).containsExactly(
                new Part(asha.toString(), "Asha Roy", 120, 3L),
                new Part("OWNER", null, 60, 2L));
        assertThat(staff.partUnit()).isEqualTo(Unit.MINUTES);
    }

    @Test
    void escalationsAndReopensAreSentAsTheirTwoFiguresEach() {
        when(concerns.escalations(eq(property), any(), any())).thenReturn(new ConcernAnalytics.Escalations(8, 2));
        when(concerns.resolutionTimes(eq(property), any(), any())).thenReturn(new ConcernAnalytics.ResolutionTimes(6, 60L, 90L, 1));
        MetricResult rates = only(PeriodPreset.THIS_MONTH, MetricKey.CONCERNS_ESCALATIONS_REOPENS);
        assertThat(rates.figures()).extracting(Figure::key, Figure::value).containsExactly(
                org.assertj.core.groups.Tuple.tuple("escalated", 2L), org.assertj.core.groups.Tuple.tuple("raised", 8L),
                org.assertj.core.groups.Tuple.tuple("reopened", 1L), org.assertj.core.groups.Tuple.tuple("resolved", 6L));
    }

    @Test
    void raisedAndResolvedFillEveryBucket() {
        when(concerns.raisedAndResolvedByDay(eq(property), any(), any())).thenReturn(List.of(
                new ConcernAnalytics.DayCount(LocalDate.of(2026, 9, 3), 2, 1),
                new ConcernAnalytics.DayCount(LocalDate.of(2026, 11, 2), 1, 3)));
        MetricResult trend = only(PeriodPreset.LAST_3_MONTHS, MetricKey.CONCERNS_RAISED_VS_RESOLVED);
        assertThat(figure(trend, "raised").value()).isEqualTo(3);
        assertThat(figure(trend, "resolved").value()).isEqualTo(4);
        // September to November, this month included.
        assertThat(trend.series()).hasSize(3);
        assertThat(trend.series().get(0).values()).containsEntry("raised", 2L).containsEntry("resolved", 1L);
        assertThat(trend.series().get(1).values()).containsEntry("raised", 0L).containsEntry("resolved", 0L);
        assertThat(trend.series().get(2).values()).containsEntry("raised", 1L).containsEntry("resolved", 3L);
    }
}
