package com.khatiyan.a_auth.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.time.LocalDate;

import org.junit.jupiter.api.Test;

import com.khatiyan.c_shared.exception.ValidationException;

/**
 * A verified identity refuses edits instead of quietly ignoring them. The
 * address is not part of it (owner's decision, 2026-09-27) and stays editable.
 *
 * <p>Seen 2026-09-27: on a verified account the settings screen changed the
 * date of birth, the server dropped it without a word, and the screen said
 * "Details saved".
 */
class UserIdentityLockTest {

    private static final LocalDate DOB = LocalDate.of(1995, 6, 15);

    /** Verified and the agreement signed: the date of birth and gender are locked. */
    private static User verified() {
        User user = verifiedNotSigned();
        user.lockVerifiedDetails(Instant.parse("2026-09-27T11:00:00Z"));
        return user;
    }

    private static User verifiedNotSigned() {
        User user = User.create("+919800000002", "Asha Roy", UserRole.USER);
        user.updateIdentity("12 Park Street, Kolkata", "700016", null, null);
        user.applyVerifiedIdentity("Asha Roy", DOB, Gender.FEMALE, "AADHAAR", Instant.parse("2026-09-27T10:00:00Z"));
        return user;
    }

    // ---- unlocked until signing (user, 2026-11-28) -------------------------------

    /** Verified but not signed: the Aadhaar values are written, and still editable. */
    @Test
    void beforeSigningTheDateOfBirthAndGenderStayEditable() {
        User user = verifiedNotSigned();

        assertThat(user.getDateOfBirth()).isEqualTo(DOB);
        user.updateIdentity("12 Park Street, Kolkata", "700016", LocalDate.of(1990, 1, 1), Gender.MALE);

        assertThat(user.getDateOfBirth()).isEqualTo(LocalDate.of(1990, 1, 1));
        assertThat(user.getGender()).isEqualTo(Gender.MALE);
        assertThat(user.areVerifiedDetailsLocked()).isFalse();
    }

    /**
     * The name locks at signing with the rest, no longer at verification (user,
     * 2026-11-28). Before signing a change is allowed and costs the badge.
     */
    @Test
    void theNameLocksAtSigningNotAtVerification() {
        User user = verifiedNotSigned();
        user.updateProfile("Someone Else");
        assertThat(user.hasVerifiedTenantBadge()).isFalse();

        User signed = verified();
        assertThatThrownBy(() -> signed.updateProfile("Someone Else")).isInstanceOf(ValidationException.class);
    }

    @Test
    void signingLocksThemAndLockingAgainChangesNothing() {
        User user = verifiedNotSigned();

        user.lockVerifiedDetails(Instant.parse("2026-11-28T10:00:00Z"));
        user.lockVerifiedDetails(Instant.parse("2026-11-29T10:00:00Z"));

        assertThat(user.areVerifiedDetailsLocked()).isTrue();
        assertThat(user.getIdentityDetailsLockedAt()).isEqualTo(Instant.parse("2026-11-28T10:00:00Z"));
    }

    /** The Aadhaar address fills the profile, and stays the person's own to edit (2026-11-28). */
    @Test
    void theAadhaarAddressPrefillsAndStaysEditable() {
        User user = verifiedNotSigned();

        user.prefillAddressFromId("12, Lake Road, Kolkata, West Bengal", "700029");

        assertThat(user.getPermanentAddress()).isEqualTo("12, Lake Road, Kolkata, West Bengal");
        assertThat(user.getPermanentAddressPincode()).isEqualTo("700029");
        user.lockVerifiedDetails(Instant.parse("2026-11-28T10:00:00Z"));
        user.updateIdentity("Somewhere else", "700091", DOB, Gender.FEMALE);
        assertThat(user.getPermanentAddress()).isEqualTo("Somewhere else");
    }

    /** A pincode that is not six digits is not written, and a blank address changes nothing. */
    @Test
    void aBadPincodeOrBlankAddressIsLeftOut() {
        User user = verifiedNotSigned();

        user.prefillAddressFromId("  ", "70002");

        assertThat(user.getPermanentAddress()).isEqualTo("12 Park Street, Kolkata");
        assertThat(user.getPermanentAddressPincode()).isEqualTo("700016");
    }

    /** Every account locks at signing, verified or not (user, 2026-11-28): the profile must not drift from the deed. */
    @Test
    void anUnverifiedAccountIsLockedBySigningToo() {
        User user = User.create("+919800000002", "Asha Roy", UserRole.USER);

        user.lockVerifiedDetails(Instant.parse("2026-11-28T10:00:00Z"));

        assertThat(user.areVerifiedDetailsLocked()).isTrue();
    }

    @Test
    void aChangedDateOfBirthIsRefused() {
        User user = verified();

        assertThatThrownBy(() -> user.updateIdentity("12 Park Street, Kolkata", "700016", LocalDate.of(1990, 1, 1),
                Gender.FEMALE))
                .isInstanceOf(ValidationException.class);
        assertThat(user.getDateOfBirth()).isEqualTo(DOB);
    }

    /** Not verified, so not locked: the address stays the person's own. */
    @Test
    void theAddressStaysEditable() {
        User user = verified();

        user.updateIdentity("Somewhere else", "700091", DOB, Gender.FEMALE);

        assertThat(user.getPermanentAddress()).isEqualTo("Somewhere else");
        assertThat(user.getPermanentAddressPincode()).isEqualTo("700091");
    }

    @Test
    void verificationLeavesTheAddressAlone() {
        User user = verified();

        assertThat(user.getPermanentAddress()).isEqualTo("12 Park Street, Kolkata");
    }

    @Test
    void aVerifiedGenderIsRefused() {
        User user = verified();

        assertThatThrownBy(() -> user.updateIdentity("12 Park Street, Kolkata", "700016", DOB, Gender.MALE))
                .isInstanceOf(ValidationException.class);
    }

    /** The screen sends every field, so unchanged values must pass. */
    @Test
    void theSameValuesPass() {
        User user = verified();

        assertThatCode(() -> user.updateIdentity("12 Park Street, Kolkata", "700016", DOB, Gender.FEMALE))
                .doesNotThrowAnyException();
    }
}
