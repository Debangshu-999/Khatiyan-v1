package com.khatiyan.d_modules.discovery.service;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.khatiyan.d_modules.property.model.PgFor;

/** "PG / Hostel for" is a hard filter: only properties for exactly that audience (user, 2026-11-21). */
class PgForFilterTest {

    @Test
    @DisplayName("female shows only female-only properties, never co-ed or male ones")
    void femaleIsExclusive() {
        assertThat(PropertyDiscoveryService.pgForAllows(PgFor.FEMALE, PgFor.FEMALE)).isTrue();
        assertThat(PropertyDiscoveryService.pgForAllows(PgFor.ANYONE, PgFor.FEMALE)).isFalse();
        assertThat(PropertyDiscoveryService.pgForAllows(PgFor.MALE, PgFor.FEMALE)).isFalse();
    }

    @Test
    @DisplayName("male shows only male-only properties")
    void maleIsExclusive() {
        assertThat(PropertyDiscoveryService.pgForAllows(PgFor.MALE, PgFor.MALE)).isTrue();
        assertThat(PropertyDiscoveryService.pgForAllows(PgFor.ANYONE, PgFor.MALE)).isFalse();
    }

    @Test
    @DisplayName("no choice, or anyone, filters nothing")
    void noChoiceAllowsAll() {
        for (PgFor property : PgFor.values()) {
            assertThat(PropertyDiscoveryService.pgForAllows(property, null)).isTrue();
            assertThat(PropertyDiscoveryService.pgForAllows(property, PgFor.ANYONE)).isTrue();
        }
    }
}
