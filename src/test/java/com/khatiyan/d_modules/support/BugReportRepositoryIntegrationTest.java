package com.khatiyan.d_modules.support;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import com.khatiyan.d_modules.support.repository.BugReportRepository;
import com.khatiyan.support.IntegrationTest;

/** The daily limit counts only that person's reports from the last 24 hours (2026-11-28). */
@IntegrationTest
class BugReportRepositoryIntegrationTest {

    @Autowired private BugReportRepository repository;
    @Autowired private JdbcTemplate jdbc;

    private final UUID user = UUID.randomUUID();
    private final UUID someoneElse = UUID.randomUUID();

    @AfterEach
    void removeFixture() {
        jdbc.update("DELETE FROM support.bug_reports WHERE user_id IN (?, ?)", user, someoneElse);
    }

    private void insert(UUID userId, Instant at) {
        jdbc.update("""
                INSERT INTO support.bug_reports
                    (id, reference_code, user_id, area_key, area_label, description, created_at, updated_at)
                VALUES (?, ?, ?, 'other', 'Other', 'Something went wrong here.', ?, ?)
                """, UUID.randomUUID(), "BUG-TEST-" + UUID.randomUUID().toString().substring(0, 8), userId,
                Timestamp.from(at), Timestamp.from(at));
    }

    @Test
    void countsOnlyTheLastDayForThatUser() {
        Instant now = Instant.now();
        insert(user, now.minus(Duration.ofHours(25)));
        insert(user, now.minus(Duration.ofHours(1)));
        insert(someoneElse, now.minus(Duration.ofHours(1)));

        Instant since = now.minus(Duration.ofHours(24));
        assertThat(repository.countByUserIdAndCreatedAtAfter(user, since)).isEqualTo(1);
        assertThat(repository.findFirstByUserIdAndCreatedAtAfterOrderByCreatedAtAsc(user, since)).isPresent();
    }
}
