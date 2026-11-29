package com.khatiyan.d_modules.compliance.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.khatiyan.a_auth.api.dto.UserIdentityResponse;
import com.khatiyan.a_auth.model.Gender;
import com.khatiyan.d_modules.tenancy.api.dto.IdCheckedParticulars;

class TenantPartyDetailsTest {
    private static final LocalDate START = LocalDate.of(2026, 10, 9);

    private UserIdentityResponse account(LocalDate dob, Gender gender) {
        return new UserIdentityResponse(UUID.randomUUID(), "Tenant Name", "+919800000001", null, false,
                "12 Park Street", "700016", dob, gender, true, false, false, false);
    }

    @Test
    void ekycOnboardingAllowsDateOfBirthAndGenderToBeAbsent() {
        PartyDetails party = TenancyAgreementService.tenantPartyDetails(account(null, null), START, IdCheckedParticulars.NONE);
        assertThat(party.age()).isNull();
        assertThat(party.gender()).isNull();
        assertThat(party.known()).isTrue();
        assertThat(party.name()).isEqualTo("Tenant Name");
    }

    @Test
    void ekycOnboardingUsesExistingAccountParticularsWhenPresent() {
        PartyDetails party = TenancyAgreementService.tenantPartyDetails(
                account(LocalDate.of(1998, 4, 17), Gender.MALE), START, IdCheckedParticulars.NONE);
        assertThat(party.age()).isEqualTo(28);
        assertThat(party.gender()).isEqualTo("Male");
    }

    /**
     * After an Aadhaar check passes, the deed names the tenant from the verified
     * copy, not the profile (user, 2026-11-28). Only the phone and email, which
     * the Aadhaar does not carry, come from the account.
     */
    @Test
    void aVerifiedCheckNamesTheTenantFromTheAadhaar() {
        PartyDetails party = TenancyAgreementService.verifiedPartyDetails(
                "Debangshu Das", LocalDate.of(2003, 2, 4), Gender.MALE,
                "174/2, Panchanantala Road, Kolkata, West Bengal", "700041",
                account(LocalDate.of(1990, 1, 1), Gender.FEMALE), START);

        assertThat(party.name()).isEqualTo("Debangshu Das");
        assertThat(party.age()).isEqualTo(23);
        assertThat(party.gender()).isEqualTo("Male");
        assertThat(party.permanentAddress()).isEqualTo("174/2, Panchanantala Road, Kolkata, West Bengal");
        assertThat(party.pincode()).isEqualTo("700041");
        assertThat(party.phone()).isEqualTo("+919800000001");
        assertThat(party.known()).isTrue();
    }

    /** A check that returned no address or gender keeps the account's for those. */
    @Test
    void whatTheCheckDidNotCarryComesFromTheAccount() {
        PartyDetails party = TenancyAgreementService.verifiedPartyDetails(
                "Debangshu Das", LocalDate.of(2003, 2, 4), null, null, null,
                account(LocalDate.of(1990, 1, 1), Gender.MALE), START);

        assertThat(party.gender()).isEqualTo("Male");
        assertThat(party.permanentAddress()).isEqualTo("12 Park Street");
        assertThat(party.pincode()).isEqualTo("700016");
    }

    @Test
    void manualOnboardingUsesCheckedParticulars() {
        PartyDetails party = TenancyAgreementService.tenantPartyDetails(account(null, null), START,
                new IdCheckedParticulars(Gender.FEMALE, LocalDate.of(2000, 10, 10)));
        assertThat(party.age()).isEqualTo(25);
        assertThat(party.gender()).isEqualTo("Female");
    }
}
