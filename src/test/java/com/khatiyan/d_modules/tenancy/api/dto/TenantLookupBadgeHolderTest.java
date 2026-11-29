package com.khatiyan.d_modules.tenancy.api.dto;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;

import org.junit.jupiter.api.Test;

import com.khatiyan.a_auth.api.dto.VerifiedTenantBadge;
import com.khatiyan.a_auth.model.Gender;

/**
 * The green badge on the number search whatever the lookup decided (user,
 * 2026-11-29). A refused lookup says only that the account holds the badge,
 * never the badge's details.
 */
class TenantLookupBadgeHolderTest {

    @Test
    void aRefusedLookupCarriesTheFlagButNoBadgeDetails() {
        var refused = TenantLookupResponse.existing("Riya Sen", true, false,
                "This user already has an active tenancy.", null).withBadgeHolder(true);
        assertThat(refused.badgeHolder()).isTrue();
        assertThat(refused.verifiedTenant()).isNull();
    }

    @Test
    void anOnboardableLookupWithTheBadgeIsAHolder() {
        var badge = new VerifiedTenantBadge(Instant.parse("2026-11-01T10:00:00Z"), "Riya Sen",
                LocalDate.of(2001, 3, 12), Gender.FEMALE, "1234");
        var open = TenantLookupResponse.existing("Riya Sen", false, true, "Existing user", null)
                .withVerifiedTenant(badge);
        assertThat(open.badgeHolder()).isTrue();
        assertThat(open.verifiedTenant()).isEqualTo(badge);
    }

    @Test
    void aNewNumberHoldsNoBadge() {
        assertThat(TenantLookupResponse.newUser("An account will be created.").badgeHolder()).isFalse();
    }
}
