package com.khatiyan.d_modules.tenancy;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import com.khatiyan.d_modules.analytics.AnalyticsFixtures;
import com.khatiyan.support.IntegrationTest;
import com.khatiyan.support.QueryCount;

/**
 * Whether a person still has a signed tenancy open once one ends (user,
 * 2026-11-28): the lock on name, date of birth and gender holds while any does.
 */
@IntegrationTest
class SignedOpenTenancyIntegrationTest {

    @Autowired private TenancyModule tenancyModule;
    @Autowired private JdbcTemplate jdbc;

    private final List<UUID> tenancies = new ArrayList<>();
    private final List<UUID> properties = new ArrayList<>();

    @AfterEach
    void removeFixture() {
        tenancies.forEach(id -> jdbc.update("DELETE FROM tenancy.tenancies WHERE id = ?", id));
        properties.forEach(id -> {
            jdbc.update("DELETE FROM property.rooms WHERE property_id = ?", id);
            jdbc.update("DELETE FROM property.properties WHERE id = ?", id);
        });
    }

    private UUID stay(UUID userId, String status, boolean active) {
        AnalyticsFixtures fixtures = new AnalyticsFixtures(jdbc);
        UUID property = fixtures.property(Instant.now());
        properties.add(property);
        UUID room = fixtures.room(property, 3, 1, 0, "AVAILABLE", true);
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO tenancy.tenancies (id, user_id, property_id, room_id, rent_amount_paise, deposit_amount_paise,
                    start_date, status, is_active, created_at, updated_at, billing_type, reference_code)
                VALUES (?, ?, ?, ?, 800000, 100000, ?, ?, ?, now(), now(), 'MONTHLY', ?)
                """, id, userId, property, room, LocalDate.now(), status, active,
                "TST" + UUID.randomUUID().toString().replace("-", "").substring(0, 10).toUpperCase());
        tenancies.add(id);
        return id;
    }

    @Test
    void anotherScheduledTenancyKeepsItSigned() {
        UUID user = UUID.randomUUID();
        UUID ending = stay(user, "ACTIVE", true);
        stay(user, "SCHEDULED", false);

        assertThat(tenancyModule.hasSignedOpenTenancy(user, ending)).isTrue();
        assertThat(QueryCount.of(() -> tenancyModule.hasSignedOpenTenancy(user, ending))).isEqualTo(1);
    }

    @Test
    void anUnacceptedOneDoesNotCount() {
        UUID user = UUID.randomUUID();
        UUID ending = stay(user, "ACTIVE", true);
        stay(user, "PENDING_ACCEPTANCE", false);

        assertThat(tenancyModule.hasSignedOpenTenancy(user, ending)).isFalse();
    }

    @Test
    void anEndedOneDoesNotCount() {
        UUID user = UUID.randomUUID();
        UUID ending = stay(user, "ACTIVE", true);
        stay(user, "EXITED", false);

        assertThat(tenancyModule.hasSignedOpenTenancy(user, ending)).isFalse();
    }
}
