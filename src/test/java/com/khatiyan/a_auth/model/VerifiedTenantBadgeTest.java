package com.khatiyan.a_auth.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.time.LocalDate;

import org.junit.jupiter.api.Test;

import com.khatiyan.c_shared.exception.BusinessException;
import com.khatiyan.c_shared.exception.ValidationException;

/**
 * The Verified tenant badge (user, 2026-11-28): earned by the Aadhaar check,
 * kept across tenancies, locked with name, date of birth and gender from signing
 * to the end of the tenancy, and lost on any edit of those three outside it.
 */
class VerifiedTenantBadgeTest {

    private static final LocalDate DOB = LocalDate.of(2001, 3, 12);
    private static final Instant AT = Instant.parse("2026-11-28T10:00:00Z");

    private static User fresh() {
        User user = User.create("+919800000003", "Riya Typed", UserRole.USER);
        user.updateIdentity("12 Park Street, Kolkata", "700016", LocalDate.of(1999, 1, 1), Gender.MALE);
        return user;
    }

    private static User badged() {
        User user = fresh();
        user.earnVerifiedTenantBadge("Riya Sen", DOB, Gender.FEMALE, "1234", "AADHAAR", AT);
        return user;
    }

    @Test
    void earningTheBadgeWritesTheProfileAndTheCopy() {
        User user = badged();

        assertThat(user.hasVerifiedTenantBadge()).isTrue();
        assertThat(user.getFullName()).isEqualTo("Riya Sen");
        assertThat(user.getDateOfBirth()).isEqualTo(DOB);
        assertThat(user.getGender()).isEqualTo(Gender.FEMALE);
        assertThat(user.getVerifiedFullName()).isEqualTo("Riya Sen");
        assertThat(user.getVerifiedDateOfBirth()).isEqualTo(DOB);
        assertThat(user.getVerifiedGender()).isEqualTo(Gender.FEMALE);
        assertThat(user.getVerifiedAadhaarLastFour()).isEqualTo("1234");
    }

    @Test
    void aDifferentAadhaarIsRefused() {
        User user = badged();

        assertThatThrownBy(() -> user.earnVerifiedTenantBadge("Riya Sen", DOB, Gender.FEMALE, "5678", "AADHAAR", AT))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("code", "AADHAAR_DIFFERENT")
                .hasMessage("This account was verified with a different Aadhaar.");
    }

    @Test
    void aCheckDuringASignedTenancyMustMatchTheSignedDetails() {
        User user = fresh();
        user.updateProfile("Riya Sen");
        user.updateIdentity("12 Park Street, Kolkata", "700016", DOB, Gender.FEMALE);
        user.lockVerifiedDetails(AT);

        assertThatThrownBy(() -> user.earnVerifiedTenantBadge(
                "Riya Sen", LocalDate.of(2001, 3, 21), Gender.FEMALE, "1234", "AADHAAR", AT))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("code", "VERIFIED_DETAILS_DIFFER_FROM_AGREEMENT")
                .hasMessage("Your Aadhaar details don't match your signed agreement. "
                        + "You can verify again once this tenancy ends.");
        assertThat(user.hasVerifiedTenantBadge()).isFalse();

        user.earnVerifiedTenantBadge("RIYA  sen", DOB, Gender.FEMALE, "1234", "AADHAAR", AT);
        assertThat(user.hasVerifiedTenantBadge()).isTrue();
        assertThat(user.getFullName()).isEqualTo("Riya Sen");
    }

    @Test
    void theNameLocksWithDobAndGenderAtSigning() {
        User user = badged();
        user.lockVerifiedDetails(AT);

        assertThatThrownBy(() -> user.updateProfile("Other Name")).isInstanceOf(ValidationException.class);
        assertThatThrownBy(() -> user.updateIdentity("12 Park Street, Kolkata", "700016", LocalDate.of(2000, 1, 1), Gender.FEMALE))
                .isInstanceOf(ValidationException.class);
        assertThatThrownBy(() -> user.updateIdentity("12 Park Street, Kolkata", "700016", DOB, Gender.MALE))
                .isInstanceOf(ValidationException.class);

        user.updateIdentity("7 Lake Road, Kolkata", "700029", DOB, Gender.FEMALE);
        assertThat(user.getPermanentAddress()).isEqualTo("7 Lake Road, Kolkata");
        assertThat(user.hasVerifiedTenantBadge()).isTrue();
    }

    @Test
    void anEditWhileUnlockedDropsTheBadge() {
        User byName = badged();
        byName.updateProfile("Riya Sengupta");
        assertThat(byName.getFullName()).isEqualTo("Riya Sengupta");
        assertThat(byName.hasVerifiedTenantBadge()).isFalse();

        User byDob = badged();
        byDob.updateIdentity("12 Park Street, Kolkata", "700016", LocalDate.of(2001, 3, 21), Gender.FEMALE);
        assertThat(byDob.hasVerifiedTenantBadge()).isFalse();

        User byGender = badged();
        byGender.updateIdentity("12 Park Street, Kolkata", "700016", DOB, Gender.MALE);
        assertThat(byGender.hasVerifiedTenantBadge()).isFalse();

        User byAddress = badged();
        byAddress.updateIdentity("7 Lake Road, Kolkata", "700029", DOB, Gender.FEMALE);
        assertThat(byAddress.hasVerifiedTenantBadge()).isTrue();
    }

    @Test
    void aSameNameInOtherCaseKeepsTheBadge() {
        User user = badged();

        user.updateProfile("  riya   SEN ");

        assertThat(user.hasVerifiedTenantBadge()).isTrue();
    }

    @Test
    void revertingDoesNotRestoreTheBadge() {
        User user = badged();
        user.updateProfile("Riya Sengupta");
        user.updateProfile("Riya Sen");

        assertThat(user.hasVerifiedTenantBadge()).isFalse();
    }

    @Test
    void unlockReopensTheFields() {
        User user = badged();
        user.lockVerifiedDetails(AT);
        user.unlockVerifiedDetails();

        user.updateProfile("Riya Sengupta");

        assertThat(user.areVerifiedDetailsLocked()).isFalse();
        assertThat(user.getFullName()).isEqualTo("Riya Sengupta");
        assertThat(user.hasVerifiedTenantBadge()).isFalse();
    }

    @Test
    void anUnverifiedAccountLocksAtSigningToo() {
        User user = fresh();
        user.lockVerifiedDetails(AT);

        assertThat(user.areVerifiedDetailsLocked()).isTrue();
        assertThatThrownBy(() -> user.updateProfile("Someone Else")).isInstanceOf(ValidationException.class);
    }
}
