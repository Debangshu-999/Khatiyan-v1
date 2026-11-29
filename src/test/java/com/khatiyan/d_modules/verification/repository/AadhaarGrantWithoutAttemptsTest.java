package com.khatiyan.d_modules.verification.repository;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;

import com.khatiyan.support.IntegrationTest;

/**
 * An Aadhaar check has no limit on tries, so it is stored with 0 attempts
 * granted (2026-11-28). The table's own rule must allow that for Aadhaar and
 * nothing else: creating a tenancy with an Aadhaar check failed on it.
 */
@IntegrationTest
class AadhaarGrantWithoutAttemptsTest {

    @Autowired private JdbcTemplate jdbc;

    private final UUID tenancyId = UUID.randomUUID();

    @AfterEach
    void removeFixture() {
        jdbc.update("DELETE FROM verification.verification_grants WHERE tenancy_id = ?", tenancyId);
    }

    private void insertGrant(String serviceCode, int attemptsGranted) {
        jdbc.update("""
                INSERT INTO verification.verification_grants
                    (id, tenancy_id, owner_user_id, property_id, service_code, attempts_granted, attempts_used, status)
                VALUES (?, ?, ?, ?, ?, ?, 0, 'PENDING')
                """,
                UUID.randomUUID(), tenancyId, UUID.randomUUID(), UUID.randomUUID(), serviceCode, attemptsGranted);
    }

    @Test
    void anAadhaarCheckIsStoredWithNoAttempts() {
        assertThatCode(() -> insertGrant("AADHAAR", 0)).doesNotThrowAnyException();
    }

    @Test
    void aPaidCheckStillNeedsAttempts() {
        assertThatThrownBy(() -> insertGrant("AADHAAR_OKYC", 0)).isInstanceOf(DataIntegrityViolationException.class);
    }
}
