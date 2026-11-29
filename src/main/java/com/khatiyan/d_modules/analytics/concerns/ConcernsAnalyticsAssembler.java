package com.khatiyan.d_modules.analytics.concerns;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Component;

import com.khatiyan.a_auth.analytics.AuthAnalytics;
import com.khatiyan.d_modules.analytics.metric.AnalyticsContext;
import com.khatiyan.d_modules.analytics.metric.AnalyticsDivision;
import com.khatiyan.d_modules.analytics.metric.DivisionAssembler;
import com.khatiyan.d_modules.analytics.metric.MetricGuard;
import com.khatiyan.d_modules.analytics.metric.MetricKey;
import com.khatiyan.d_modules.analytics.metric.MetricResult;
import com.khatiyan.d_modules.analytics.metric.MetricRules;
import com.khatiyan.d_modules.analytics.metric.MetricStatus;
import com.khatiyan.d_modules.analytics.metric.Unit;
import com.khatiyan.d_modules.analytics.period.DateRange;
import com.khatiyan.d_modules.analytics.period.ResolvedPeriod;
import com.khatiyan.d_modules.concerns.analytics.ConcernAnalytics;
import com.khatiyan.d_modules.property.analytics.PropertyAnalytics;

/**
 * The Concerns division, spec §5.5 (P1.2, 2026-11-25). Every metric is computed in
 * isolation by MetricGuard.
 *
 * <p>Times are whole minutes ({@link Unit#MINUTES}); the app turns them into hours
 * and days. A median needs 5 items and a 90th percentile 10 (MetricRules).
 */
@Component
public class ConcernsAnalyticsAssembler implements DivisionAssembler {

    private static final List<String> AGES = List.of("UNDER_1_DAY", "D1_3", "D4_7", "D8_PLUS");

    private final ConcernAnalytics concerns;
    private final AuthAnalytics auth;
    private final PropertyAnalytics properties;

    public ConcernsAnalyticsAssembler(ConcernAnalytics concerns, AuthAnalytics auth, PropertyAnalytics properties) {
        this.concerns = concerns;
        this.auth = auth;
        this.properties = properties;
    }

    @Override
    public AnalyticsDivision division() {
        return AnalyticsDivision.CONCERNS;
    }

    @Override
    public List<MetricResult> assemble(AnalyticsContext context) {
        UUID p = context.propertyId();
        ResolvedPeriod period = context.period();
        DateRange range = period.range();
        DateRange before = period.comparison();
        List<MetricResult> out = new ArrayList<>();

        MetricGuard.add(out, context, MetricKey.CONCERNS_OPEN_AGEING, () -> openAgeing(p, context.today()));
        MetricGuard.add(out, context, MetricKey.CONCERNS_RAISED_VS_RESOLVED, () -> raisedVsResolved(p, period));
        MetricGuard.add(out, context, MetricKey.CONCERNS_RESPONSE_TIME, () -> responseTime(p, period, before));
        MetricGuard.add(out, context, MetricKey.CONCERNS_RESOLUTION_TIME, () -> resolutionTime(p, period, before));
        MetricGuard.add(out, context, MetricKey.CONCERNS_CATEGORIES, () -> categories(p, range));
        MetricGuard.add(out, context, MetricKey.CONCERNS_ESCALATIONS_REOPENS, () -> escalationsReopens(p, range, before));
        MetricGuard.add(out, context, MetricKey.CONCERNS_STAFF_PERFORMANCE, () -> staff(p, range));
        return out;
    }

    private MetricResult openAgeing(UUID p, LocalDate today) {
        Map<String, Integer> byBand = new HashMap<>();
        concerns.openAgeing(p, today).forEach(bucket -> byBand.put(bucket.bucket(), bucket.concerns()));
        MetricResult.Builder builder = MetricResult.of(MetricKey.CONCERNS_OPEN_AGEING).partUnit(Unit.COUNT);
        int open = 0;
        for (String band : AGES) {
            int count = byBand.getOrDefault(band, 0);
            builder.part(band, null, count, null);
            open += count;
        }
        return builder.figure("open", Unit.COUNT, open, null)
                .sampleSize(open)
                .status(open == 0 ? MetricStatus.NO_DATA : MetricStatus.OK)
                .build();
    }

    /** The period's median, and over more than one bucket each bucket's median as a line (see medianLine). */
    private MetricResult responseTime(UUID p, ResolvedPeriod period, DateRange before) {
        DateRange range = period.range();
        ConcernAnalytics.ResponseTimes now = concerns.responseTimes(p, range.from(), range.to());
        ConcernAnalytics.ResponseTimes then = before == null ? null : concerns.responseTimes(p, before.from(), before.to());
        MetricResult.Builder builder = MetricResult.of(MetricKey.CONCERNS_RESPONSE_TIME)
                .status(MetricRules.statusForSample(now.answered()))
                .sampleSize(now.answered());
        if (now.medianMinutes() != null) {
            builder.figure("median", Unit.MINUTES, now.medianMinutes(),
                    MetricRules.previousIfComparable(then == null ? null : then.medianMinutes(), then == null ? 0 : then.answered()));
        }
        builder.figure("answered", Unit.COUNT, now.answered(), null)
                .figure("waiting", Unit.COUNT, now.raised() - now.answered(), null);

        if (period.buckets().size() > 1) {
            medianLine(builder, period.buckets(), "answered", concerns.responseMinutes(p, range.from(), range.to()).stream()
                    .map(row -> new DayMinutes(row.raisedOn(), row.minutes())).toList());
        }
        return builder.build();
    }

    /** One concern's day (raised or resolved) and its minutes, for a median line. */
    private record DayMinutes(LocalDate day, long minutes) {}

    /**
     * Each bucket's median as a line, and {@code average_median}, the mean of the
     * buckets that have one (user, 2026-11-25). A bucket with no concern has no
     * median, so the line breaks there and the average leaves it out. Not the
     * period's median: a quiet month counts as much as a busy one.
     */
    private static void medianLine(MetricResult.Builder builder, List<DateRange> buckets, String countKey, List<DayMinutes> rows) {
        long sum = 0;
        int withMedian = 0;
        builder.seriesUnit(Unit.MINUTES);
        for (DateRange bucket : buckets) {
            List<Long> minutes = rows.stream().filter(row -> inside(row.day(), bucket))
                    .map(DayMinutes::minutes).sorted().toList();
            Map<String, Long> values = new LinkedHashMap<>();
            if (!minutes.isEmpty()) {
                long median = median(minutes);
                values.put("median", median);
                sum += median;
                withMedian++;
            }
            values.put(countKey, (long) minutes.size());
            builder.point(bucket.from(), bucket.to(), values);
        }
        if (withMedian > 0) {
            builder.figure("average_median", Unit.MINUTES, Math.round((double) sum / withMedian), null);
        }
    }

    /** The middle of a sorted list; the mean of the middle two when even, like percentile_cont(0.5). */
    private static long median(List<Long> sorted) {
        int n = sorted.size();
        return n % 2 == 1 ? sorted.get(n / 2) : Math.round((sorted.get(n / 2 - 1) + sorted.get(n / 2)) / 2.0);
    }

    /** The median and slowest tenth, and over more than one bucket each bucket's median as a line (user, 2026-11-25). */
    private MetricResult resolutionTime(UUID p, ResolvedPeriod period, DateRange before) {
        DateRange range = period.range();
        ConcernAnalytics.ResolutionTimes now = concerns.resolutionTimes(p, range.from(), range.to());
        ConcernAnalytics.ResolutionTimes then = before == null ? null : concerns.resolutionTimes(p, before.from(), before.to());
        MetricResult.Builder builder = MetricResult.of(MetricKey.CONCERNS_RESOLUTION_TIME)
                .status(MetricRules.statusForSample(now.resolved()))
                .sampleSize(now.resolved());
        if (now.medianMinutes() != null) {
            builder.figure("median", Unit.MINUTES, now.medianMinutes(),
                    MetricRules.previousIfComparable(then == null ? null : then.medianMinutes(), then == null ? 0 : then.resolved()));
        }
        // The slowest tenth means nothing on fewer than ten.
        if (now.p90Minutes() != null && now.resolved() >= MetricRules.MIN_SAMPLE_P90) {
            Long previous = then != null && then.resolved() >= MetricRules.MIN_SAMPLE_P90 ? then.p90Minutes() : null;
            builder.figure("p90", Unit.MINUTES, now.p90Minutes(), previous);
        }
        builder.figure("resolved", Unit.COUNT, now.resolved(), null);
        if (period.buckets().size() > 1) {
            medianLine(builder, period.buckets(), "resolved", concerns.resolutionMinutes(p, range.from(), range.to()).stream()
                    .map(row -> new DayMinutes(row.resolvedOn(), row.minutes())).toList());
        }
        return builder.build();
    }

    private MetricResult categories(UUID p, DateRange range) {
        MetricResult.Builder builder = MetricResult.of(MetricKey.CONCERNS_CATEGORIES).partUnit(Unit.COUNT);
        long raised = 0;
        List<ConcernAnalytics.CategoryCount> rows = new ArrayList<>(concerns.categories(p, range.from(), range.to()));
        rows.sort((a, b) -> Integer.compare(b.concerns(), a.concerns()));
        for (ConcernAnalytics.CategoryCount row : rows) {
            if (row.concerns() > 0) {
                builder.part(row.category(), null, row.concerns(), null);
                raised += row.concerns();
            }
        }
        return builder.sampleSize(raised).status(raised == 0 ? MetricStatus.NO_DATA : MetricStatus.OK).build();
    }

    /**
     * Rates as their two figures each: escalated of raised, reopened of resolved.
     * Each rate needs 5 behind it to be read as one; the app shows the counts below that.
     */
    private MetricResult escalationsReopens(UUID p, DateRange range, DateRange before) {
        ConcernAnalytics.Escalations now = concerns.escalations(p, range.from(), range.to());
        ConcernAnalytics.ResolutionTimes resolved = concerns.resolutionTimes(p, range.from(), range.to());
        ConcernAnalytics.Escalations then = before == null ? null : concerns.escalations(p, before.from(), before.to());
        long thenRaised = then == null ? 0 : then.raised();
        return MetricResult.of(MetricKey.CONCERNS_ESCALATIONS_REOPENS)
                .status(now.raised() + resolved.resolved() == 0
                        ? MetricStatus.NO_DATA
                        : MetricRules.statusForSample(Math.max(now.raised(), resolved.resolved())))
                .sampleSize(now.raised())
                .figure("escalated", Unit.COUNT, now.escalated(),
                        MetricRules.previousIfComparable(then == null ? null : (long) then.escalated(), thenRaised))
                .figure("raised", Unit.COUNT, now.raised(),
                        MetricRules.previousIfComparable(then == null ? null : (long) then.raised(), thenRaised))
                .figure("reopened", Unit.COUNT, resolved.reopened(), null)
                .figure("resolved", Unit.COUNT, resolved.resolved(), null)
                .build();
    }

    /**
     * Who resolved what (owner only). Each part's value is the person's median
     * minutes and its count the concerns behind it. The owner's key is OWNER, which
     * the app shows as "You"; a staff member's key is their id, with their name.
     */
    private MetricResult staff(UUID p, DateRange range) {
        List<ConcernAnalytics.ResolverStats> rows = concerns.resolvers(p, range.from(), range.to());
        MetricResult.Builder builder = MetricResult.of(MetricKey.CONCERNS_STAFF_PERFORMANCE).partUnit(Unit.MINUTES);
        if (rows.isEmpty()) {
            return builder.status(MetricStatus.NO_DATA).build();
        }
        UUID owner = properties.ownerId(p);
        Map<UUID, String> names = auth.fullNames(rows.stream().map(ConcernAnalytics.ResolverStats::userId).toList());
        long resolved = 0;
        for (ConcernAnalytics.ResolverStats row : rows) {
            boolean isOwner = row.userId().equals(owner);
            builder.part(isOwner ? "OWNER" : row.userId().toString(), isOwner ? null : names.get(row.userId()),
                    row.medianMinutes(), (long) row.resolved());
            resolved += row.resolved();
        }
        return builder.sampleSize(resolved).status(MetricStatus.OK).build();
    }

    private MetricResult raisedVsResolved(UUID p, ResolvedPeriod period) {
        List<ConcernAnalytics.DayCount> now = concerns.raisedAndResolvedByDay(p, period.range().from(), period.range().to());
        List<ConcernAnalytics.DayCount> before = period.hasComparison()
                ? concerns.raisedAndResolvedByDay(p, period.comparison().from(), period.comparison().to()) : null;
        long raised = now.stream().mapToLong(ConcernAnalytics.DayCount::raised).sum();
        long resolved = now.stream().mapToLong(ConcernAnalytics.DayCount::resolved).sum();
        Long previousRaised = before == null ? null : before.stream().mapToLong(ConcernAnalytics.DayCount::raised).sum();
        Long previousResolved = before == null ? null : before.stream().mapToLong(ConcernAnalytics.DayCount::resolved).sum();
        MetricResult.Builder builder = MetricResult.of(MetricKey.CONCERNS_RAISED_VS_RESOLVED)
                .status(raised + resolved > 0 ? MetricStatus.OK : MetricStatus.NO_DATA)
                .sampleSize(raised + resolved)
                .figure("raised", Unit.COUNT, raised, previousRaised)
                .figure("resolved", Unit.COUNT, resolved, previousResolved)
                .seriesUnit(Unit.COUNT);
        for (DateRange bucket : period.buckets()) {
            Map<String, Long> values = new LinkedHashMap<>();
            values.put("raised", now.stream().filter(row -> inside(row.day(), bucket)).mapToLong(ConcernAnalytics.DayCount::raised).sum());
            values.put("resolved", now.stream().filter(row -> inside(row.day(), bucket)).mapToLong(ConcernAnalytics.DayCount::resolved).sum());
            builder.point(bucket.from(), bucket.to(), values);
        }
        return builder.build();
    }

    private static boolean inside(LocalDate day, DateRange range) {
        return !day.isBefore(range.from()) && !day.isAfter(range.to());
    }
}
