package com.khatiyan.d_modules.support.repository;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import com.khatiyan.d_modules.support.model.BugReport;

public interface BugReportRepository extends JpaRepository<BugReport, UUID> {

    /** How many this person sent since then: the daily limit. */
    long countByUserIdAndCreatedAtAfter(UUID userId, Instant since);

    /** The oldest of those, to say when the next one is allowed. */
    Optional<BugReport> findFirstByUserIdAndCreatedAtAfterOrderByCreatedAtAsc(UUID userId, Instant since);
}
