package com.khatiyan.d_modules.concerns.analytics;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * The concerns module's answers for owner analytics (P1.2, spec §5.5). Reads the
 * {@code concern} schema only and returns plain records.
 *
 * <p>Every day is an India day: a concern raised at 01:30 on 1 November in India
 * is November's, though it is still 31 October in UTC. Times are whole minutes.
 *
 * <p>How the stored times read (see {@code Concern}): {@code resolved_at} is the
 * FIRST resolution and never moves; a resolution after a reopen goes to
 * {@code reopen_resolved_at}. {@code reopened_at} is kept once set, while the
 * {@code reopened} flag clears on the next resolve, so reopens are counted by the
 * time. {@code escalated_at} is the first escalation and is never cleared, while
 * the level goes back to NONE on resolve.
 */
@Component
public class ConcernAnalytics {

    /** Raised, in India days. */
    private static final String RAISED_ON = "(created_at AT TIME ZONE 'Asia/Kolkata')::date";
    /** First resolved, in India days. */
    private static final String RESOLVED_ON = "(resolved_at AT TIME ZONE 'Asia/Kolkata')::date";

    private final NamedParameterJdbcTemplate jdbc;

    public ConcernAnalytics(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    private static MapSqlParameterSource range(UUID propertyId, LocalDate from, LocalDate to) {
        return new MapSqlParameterSource().addValue("propertyId", propertyId).addValue("from", from).addValue("to", to);
    }

    /** Open concerns (#36) by days since raised: UNDER_1_DAY, D1_3, D4_7, D8_PLUS. A band with none is absent. */
    public record AgeBucket(String bucket, int concerns) {}

    public List<AgeBucket> openAgeing(UUID propertyId, LocalDate today) {
        return jdbc.query("""
                SELECT CASE
                           WHEN age_days < 1 THEN 'UNDER_1_DAY'
                           WHEN age_days <= 3 THEN 'D1_3'
                           WHEN age_days <= 7 THEN 'D4_7'
                           ELSE 'D8_PLUS'
                       END AS bucket,
                       COUNT(*) AS concerns
                FROM (
                    SELECT CAST(:today AS date) - %s AS age_days
                    FROM concern.concerns
                    WHERE property_id = :propertyId AND status IN ('OPEN', 'UNDER_REVIEW', 'IN_PROGRESS')
                ) open_concerns
                GROUP BY 1
                """.formatted(RAISED_ON),
                new MapSqlParameterSource().addValue("propertyId", propertyId).addValue("today", today),
                (rs, i) -> new AgeBucket(rs.getString("bucket"), rs.getInt("concerns")));
    }

    /**
     * Concerns raised in the range (#37), how many someone has acted on, and the
     * median minutes to that first action: the earliest of being assigned, being
     * started and being resolved. Null when none was acted on.
     */
    public record ResponseTimes(int raised, int answered, Long medianMinutes) {}

    public ResponseTimes responseTimes(UUID propertyId, LocalDate from, LocalDate to) {
        return jdbc.queryForObject("""
                SELECT COUNT(*) AS raised,
                       COUNT(first_action) AS answered,
                       percentile_cont(0.5) WITHIN GROUP (ORDER BY minutes) AS median
                FROM (
                    SELECT LEAST(assigned_at, in_progress_at, resolved_at) AS first_action,
                           EXTRACT(EPOCH FROM LEAST(assigned_at, in_progress_at, resolved_at) - created_at) / 60 AS minutes
                    FROM concern.concerns
                    WHERE property_id = :propertyId AND %s BETWEEN :from AND :to
                ) raised
                """.formatted(RAISED_ON), range(propertyId, from, to),
                (rs, i) -> new ResponseTimes(rs.getInt("raised"), rs.getInt("answered"), minutes(rs.getObject("median"))));
    }

    /**
     * Each concern raised in the range that someone acted on (#37's monthly line,
     * 2026-11-25): its India raised day and minutes to the first action, oldest
     * first. Per-row facts, so the analytics module can take a median per bucket.
     */
    public record ResponseMinutes(LocalDate raisedOn, long minutes) {}

    public List<ResponseMinutes> responseMinutes(UUID propertyId, LocalDate from, LocalDate to) {
        return jdbc.query("""
                SELECT %s AS raised_on,
                       ROUND(EXTRACT(EPOCH FROM LEAST(assigned_at, in_progress_at, resolved_at) - created_at) / 60) AS minutes
                FROM concern.concerns
                WHERE property_id = :propertyId AND %s BETWEEN :from AND :to
                  AND LEAST(assigned_at, in_progress_at, resolved_at) IS NOT NULL
                ORDER BY created_at
                """.formatted(RAISED_ON, RAISED_ON), range(propertyId, from, to),
                (rs, i) -> new ResponseMinutes(rs.getObject("raised_on", LocalDate.class), rs.getLong("minutes")));
    }

    /**
     * Concerns first resolved in the range (#38, #41): how many, the median and
     * 90th-percentile minutes from raised to resolved, and how many were reopened.
     */
    public record ResolutionTimes(int resolved, Long medianMinutes, Long p90Minutes, int reopened) {}

    public ResolutionTimes resolutionTimes(UUID propertyId, LocalDate from, LocalDate to) {
        return jdbc.queryForObject("""
                SELECT COUNT(*) AS resolved,
                       percentile_cont(0.5) WITHIN GROUP (ORDER BY minutes) AS median,
                       percentile_cont(0.9) WITHIN GROUP (ORDER BY minutes) AS p90,
                       COUNT(*) FILTER (WHERE reopened_at IS NOT NULL) AS reopened
                FROM (
                    SELECT EXTRACT(EPOCH FROM resolved_at - created_at) / 60 AS minutes, reopened_at
                    FROM concern.concerns
                    WHERE property_id = :propertyId AND resolved_at IS NOT NULL AND %s BETWEEN :from AND :to
                ) resolved
                """.formatted(RESOLVED_ON), range(propertyId, from, to),
                (rs, i) -> new ResolutionTimes(rs.getInt("resolved"), minutes(rs.getObject("median")),
                        minutes(rs.getObject("p90")), rs.getInt("reopened")));
    }

    /**
     * Each concern first resolved in the range (#38's monthly line, 2026-11-25):
     * its India resolved day and minutes from raised to resolved, oldest first.
     */
    public record ResolutionMinutes(LocalDate resolvedOn, long minutes) {}

    public List<ResolutionMinutes> resolutionMinutes(UUID propertyId, LocalDate from, LocalDate to) {
        return jdbc.query("""
                SELECT %s AS resolved_on, ROUND(EXTRACT(EPOCH FROM resolved_at - created_at) / 60) AS minutes
                FROM concern.concerns
                WHERE property_id = :propertyId AND resolved_at IS NOT NULL AND %s BETWEEN :from AND :to
                ORDER BY resolved_at
                """.formatted(RESOLVED_ON, RESOLVED_ON), range(propertyId, from, to),
                (rs, i) -> new ResolutionMinutes(rs.getObject("resolved_on", LocalDate.class), rs.getLong("minutes")));
    }

    /** Concerns raised in the range by category (#39), largest first. A category with none is absent. */
    public record CategoryCount(String category, int concerns) {}

    public List<CategoryCount> categories(UUID propertyId, LocalDate from, LocalDate to) {
        return jdbc.query("""
                SELECT category, COUNT(*) AS concerns
                FROM concern.concerns
                WHERE property_id = :propertyId AND %s BETWEEN :from AND :to
                GROUP BY category
                ORDER BY concerns DESC, category
                """.formatted(RAISED_ON), range(propertyId, from, to),
                (rs, i) -> new CategoryCount(rs.getString("category"), rs.getInt("concerns")));
    }

    /**
     * Who resolved the concerns first resolved in the range (#40), most first, with
     * the median minutes from raised to resolved. The resolver on record is the
     * latest one; a concern reopened and not yet resolved again has none and is
     * left out.
     */
    public record ResolverStats(UUID userId, int resolved, long medianMinutes) {}

    public List<ResolverStats> resolvers(UUID propertyId, LocalDate from, LocalDate to) {
        return jdbc.query("""
                SELECT resolved_by_user_id AS user_id, COUNT(*) AS resolved,
                       percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM resolved_at - created_at) / 60) AS median
                FROM concern.concerns
                WHERE property_id = :propertyId AND resolved_at IS NOT NULL AND resolved_by_user_id IS NOT NULL
                  AND %s BETWEEN :from AND :to
                GROUP BY resolved_by_user_id
                ORDER BY resolved DESC, median
                """.formatted(RESOLVED_ON), range(propertyId, from, to),
                (rs, i) -> new ResolverStats(rs.getObject("user_id", UUID.class), rs.getInt("resolved"),
                        minutes(rs.getObject("median"))));
    }

    /** Concerns raised in the range (#41), and how many of them ever escalated. */
    public record Escalations(int raised, int escalated) {}

    public Escalations escalations(UUID propertyId, LocalDate from, LocalDate to) {
        return jdbc.queryForObject("""
                SELECT COUNT(*) AS raised, COUNT(escalated_at) AS escalated
                FROM concern.concerns
                WHERE property_id = :propertyId AND %s BETWEEN :from AND :to
                """.formatted(RAISED_ON), range(propertyId, from, to),
                (rs, i) -> new Escalations(rs.getInt("raised"), rs.getInt("escalated")));
    }

    /** Raised and first resolved per India day (#42). Days with neither are absent. */
    public record DayCount(LocalDate day, int raised, int resolved) {}

    public List<DayCount> raisedAndResolvedByDay(UUID propertyId, LocalDate from, LocalDate to) {
        return jdbc.query("""
                SELECT day, COUNT(*) FILTER (WHERE kind = 'R') AS raised, COUNT(*) FILTER (WHERE kind = 'S') AS resolved
                FROM (
                    SELECT %s AS day, 'R' AS kind FROM concern.concerns
                    WHERE property_id = :propertyId AND %s BETWEEN :from AND :to
                    UNION ALL
                    SELECT %s AS day, 'S' AS kind FROM concern.concerns
                    WHERE property_id = :propertyId AND resolved_at IS NOT NULL AND %s BETWEEN :from AND :to
                ) events
                GROUP BY day
                ORDER BY day
                """.formatted(RAISED_ON, RAISED_ON, RESOLVED_ON, RESOLVED_ON), range(propertyId, from, to),
                (rs, i) -> new DayCount(rs.getObject("day", LocalDate.class), rs.getInt("raised"), rs.getInt("resolved")));
    }

    /** Whole minutes, rounded; null stays null. */
    private static Long minutes(Object value) {
        return value == null ? null : Math.round(((Number) value).doubleValue());
    }
}
