package com.khatiyan.a_auth.model;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Period;
import java.util.Objects;
import java.util.UUID;

import com.khatiyan.c_shared.audit.BaseEntity;
import com.khatiyan.c_shared.exception.BusinessException;
import com.khatiyan.c_shared.exception.ValidationException;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * Application user owned by the auth module.
 *
 * <p>A user represents an owner, manager, or tenant identified by
 * phone number. The auth module owns credential state such as PIN hash,
 * phone verification, active status, active tenancy state, credential version,
 * and profile metadata such as the Cloudinary profile photo reference. Other
 * modules should access user information through {@code AuthModule} rather
 * than importing this entity directly.
 */
@Entity
@EntityListeners(com.khatiyan.a_auth.service.UserAuthCacheListener.class)
@Table(name = "users", schema = "auth")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class User extends BaseEntity {

    @Id
    @Column(nullable = false, updatable = false)
    private UUID id;

    @Column(nullable = false, length = 15)
    private String phone;

    @Column(name = "full_name", nullable = false, length = 120)
    private String fullName;

    @Column(length = 254)
    private String email;

    /**
     * Where this person actually lives, as opposed to where they are staying.
     *
     * <p>On the user rather than the tenancy because every role needs one: an
     * agreement names both parties by their permanent address, and the Landlord
     * is an owner, not a tenant.
     *
     * <p>Nullable for every role. Existing accounts have none, and a profile
     * screen that refused to save until four new fields were filled would lock
     * people out of their own settings; onboarding enforces its own requirements
     * instead.
     */
    @Column(name = "permanent_address", length = 300)
    private String permanentAddress;

    @Column(name = "permanent_address_pincode", length = 6)
    private String permanentAddressPincode;

    /**
     * Stored as a birth date, never as an age.
     *
     * <p>A deed prints "Age: 34 Years". Storing 34 makes that wrong within a year
     * and wrong on every agreement issued afterwards, so the age is computed at
     * the moment a document is assembled.
     */
    @Column(name = "date_of_birth")
    private LocalDate dateOfBirth;

    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private Gender gender;

    /**
     * When a government record established who this person is.
     *
     * <p>Non-null means the name, date of birth and permanent address above
     * were written FROM that record and are now frozen. Leaving them editable
     * afterwards would make the whole check decorative: somebody could pass a
     * verification as one person and rename themselves the next day, and every
     * agreement, notice and deposit dispute after that would cite a name no
     * document supports.
     *
     * <p>There is no unlock. An unlock an owner or a tenant can reach is not a
     * lock, and correcting a genuinely wrong record is rare enough to be worth
     * a support ticket and important enough to leave a trail.
     */
    @Column(name = "identity_verified_at")
    private Instant identityVerifiedAt;

    /** Which check established it, so the record can say what it rests on. */
    @Column(name = "identity_verified_source", length = 40)
    private String identityVerifiedSource;

    /**
     * Whether the gender came from a verified credential (2026-09-27). The OTP
     * check never returned one, so accounts verified by it keep their own
     * answer, and only a credential that carried a gender locks it.
     */
    @Column(name = "identity_gender_verified", nullable = false)
    private boolean identityGenderVerified;

    /**
     * When the verified date of birth and gender were locked: at signing the
     * agreement, not at verification (user, 2026-11-28). Until then they stay
     * editable, and signing refuses them if they moved off the verified copy
     * the check kept. The name still locks at verification.
     */
    @Column(name = "identity_details_locked_at")
    private Instant identityDetailsLockedAt;

    /**
     * The Verified tenant badge's own copy of what the Aadhaar said (user,
     * 2026-11-28). The badge itself is {@code identity_verified_at}: null means
     * none. The copy is what an owner reuses and what signing compares with.
     */
    @Column(name = "verified_full_name", length = 200)
    private String verifiedFullName;

    @Column(name = "verified_date_of_birth")
    private LocalDate verifiedDateOfBirth;

    @Enumerated(EnumType.STRING)
    @Column(name = "verified_gender", length = 20)
    private Gender verifiedGender;

    /**
     * The last four of the Aadhaar the account was first verified with. Kept
     * after the badge is lost: one mobile can be linked to several family
     * members' Aadhaars, so a later check must be the same Aadhaar.
     */
    @Column(name = "verified_aadhaar_last_four", length = 4)
    private String verifiedAadhaarLastFour;

    @Column(name = "profile_photo_url", length = 500)
    private String profilePhotoUrl;

    @Column(name = "profile_photo_public_id", length = 255)
    private String profilePhotoPublicId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private UserRole role;

    @Column(name = "pin_hash")
    private String pinHash;

    @Column(name = "is_active", nullable = false)
    private boolean active;

    @Column(name = "is_phone_verified", nullable = false)
    private boolean phoneVerified;

    @Column(name = "is_email_verified", nullable = false)
    private boolean emailVerified;

    @Column(name = "email_verification_token_hash", length = 64)
    private String emailVerificationTokenHash;

    @Column(name = "email_verification_expires_at")
    private Instant emailVerificationExpiresAt;

    @Column(name = "is_profile_completed", nullable = false)
    private boolean profileCompleted;

    @Column(name = "is_active_tenant", nullable = false)
    private boolean activeTenant;

    @Column(name = "credential_version", nullable = false)
    private int credentialVersion;

    @Column(name = "failed_login_attempts", nullable = false)
    private int failedLoginAttempts;

    @Column(name = "login_locked", nullable = false)
    private boolean loginLocked;

    @Column(name = "login_locked_at")
    private Instant loginLockedAt;

    @Column(name = "login_locked_until")
    private Instant loginLockedUntil;

    @Column(name = "last_failed_login_at")
    private Instant lastFailedLoginAt;

    @Column(name = "last_successful_login_at")
    private Instant lastSuccessfulLoginAt;

    private User(String phone, String fullName, UserRole role) {
        this.id = UUID.randomUUID();
        this.phone = phone;
        this.fullName = fullName;
        this.role = role;
        this.active = true;
        this.phoneVerified = false;
        this.emailVerified = false;
        this.profileCompleted = false;
        this.activeTenant = false;
        this.credentialVersion = 0;
        this.failedLoginAttempts = 0;
        this.loginLocked = false;
    }

    public static User create(String phone, String fullName, UserRole role) {
        return new User(phone, fullName, role);
    }

    public void updateProfile(String fullName) {
        boolean changed = !sameName(fullName, this.fullName);
        // Locked from signing to the end of the tenancy, with the date of birth
        // and gender (user, 2026-11-28). The same name in other case is no change.
        if (areVerifiedDetailsLocked()) {
            if (changed) {
                throw new ValidationException(
                        "Your name is locked during your tenancy and cannot be changed here");
            }
            return;
        }
        if (changed) {
            dropVerifiedTenantBadge();
        }
        this.fullName = fullName;
        this.profileCompleted = true;
    }

    /** Whether a government record has settled who this person is. Locks the name. */
    public boolean isIdentityLocked() {
        return identityVerifiedAt != null;
    }

    /**
     * The address from the Aadhaar the person verified with (user, 2026-11-28:
     * everything the Aadhaar carries prefills the profile). It replaces what was
     * typed, like the rest, but is not verified and stays the person's own to
     * edit. A blank part or a pincode that is not six digits is left out.
     */
    public void prefillAddressFromId(String address, String pincode) {
        if (!isBlank(address)) {
            String line = address.trim();
            this.permanentAddress = line.length() > 300 ? line.substring(0, 300) : line;
        }
        if (pincode != null && pincode.trim().matches("[0-9]{6}")) {
            this.permanentAddressPincode = pincode.trim();
        }
    }

    /** Whether the verified date of birth and gender are locked: only once signed. */
    public boolean areVerifiedDetailsLocked() {
        return identityDetailsLockedAt != null;
    }

    /**
     * Locks the verified date of birth and gender, at signing (user, 2026-11-28).
     * Nothing to lock on an unverified account, and the first lock stands.
     */
    public void lockVerifiedDetails(Instant at) {
        // Every account, verified or not (user, 2026-11-28): after signing the
        // profile must not drift from the agreement.
        if (identityDetailsLockedAt == null) {
            this.identityDetailsLockedAt = at;
        }
    }

    /** Reopens name, date of birth and gender: the last signed tenancy has ended. */
    public void unlockVerifiedDetails() {
        this.identityDetailsLockedAt = null;
    }

    /** Whether this account holds the Verified tenant badge. */
    public boolean hasVerifiedTenantBadge() {
        return identityVerifiedAt != null;
    }

    /**
     * Awards the Verified tenant badge from a passed Aadhaar check (user,
     * 2026-11-28).
     *
     * <ul>
     * <li>Only the Aadhaar the account was first verified with: a different last
     * four is refused, since one mobile can be linked to a whole family.</li>
     * <li>During a signed tenancy the profile cannot move, so the Aadhaar must
     * match it (name ignoring case and spacing) or the badge is refused.</li>
     * <li>Otherwise the Aadhaar's name, date of birth and gender replace the
     * profile's.</li>
     * </ul>
     */
    public void earnVerifiedTenantBadge(
            String fullName, LocalDate dateOfBirth, Gender gender, String aadhaarLastFour, String source, Instant at) {
        BusinessException refusal = verifiedTenantRefusal(fullName, dateOfBirth, gender, aadhaarLastFour);
        if (refusal != null) {
            throw refusal;
        }
        if (!areVerifiedDetailsLocked()) {
            this.fullName = fullName;
            this.dateOfBirth = dateOfBirth;
            if (gender != null) {
                this.gender = gender;
            }
        }
        this.verifiedFullName = fullName;
        this.verifiedDateOfBirth = dateOfBirth;
        this.verifiedGender = gender;
        if (aadhaarLastFour != null) {
            this.verifiedAadhaarLastFour = aadhaarLastFour;
        }
        this.identityGenderVerified = gender != null;
        this.identityVerifiedSource = source;
        this.identityVerifiedAt = at;
        this.profileCompleted = true;
    }

    /**
     * Why this Aadhaar cannot earn the badge on this account, or null when it can:
     * a different Aadhaar, or details that differ from a signed agreement.
     */
    public BusinessException verifiedTenantRefusal(
            String fullName, LocalDate dateOfBirth, Gender gender, String aadhaarLastFour) {
        if (verifiedAadhaarLastFour != null && aadhaarLastFour != null
                && !verifiedAadhaarLastFour.equals(aadhaarLastFour)) {
            return new BusinessException("AADHAAR_DIFFERENT", "This account was verified with a different Aadhaar.");
        }
        if (areVerifiedDetailsLocked()) {
            boolean matches = sameName(fullName, this.fullName)
                    && Objects.equals(dateOfBirth, this.dateOfBirth)
                    && (gender == null || gender == this.gender);
            if (!matches) {
                return new BusinessException("VERIFIED_DETAILS_DIFFER_FROM_AGREEMENT",
                        "Your Aadhaar details don't match your signed agreement. "
                                + "You can verify again once this tenancy ends.");
            }
        }
        return null;
    }

    /**
     * Any change to name, date of birth or gender outside a signed tenancy
     * (user, 2026-11-28). Putting the verified values back does not restore it:
     * only a new check does. The last four stays, for the same-Aadhaar rule.
     */
    private void dropVerifiedTenantBadge() {
        this.identityVerifiedAt = null;
        this.identityVerifiedSource = null;
        this.identityGenderVerified = false;
    }

    /** The same name as typed: case and spacing are not a change. */
    private static boolean sameName(String left, String right) {
        return normalisedName(left).equalsIgnoreCase(normalisedName(right));
    }

    private static String normalisedName(String name) {
        return name == null ? "" : name.trim().replaceAll("[ \\t\\n\\x0B\\f\\r]+", " ");
    }

    /**
     * Writes the identity a government record established, and closes it.
     *
     * <p>The verified values REPLACE whatever was typed, rather than being
     * compared with it. A free-text address someone entered on a form and a
     * structured one from UIDAI will never agree character for character, and
     * the government's is the one worth keeping — so this is the moment the
     * app stops holding an approximation of who somebody is.
     *
     * <p>Idempotent on the same source: a retried verification writes the same
     * values and changes nothing. A DIFFERENT source is refused, because two
     * documents disagreeing about a person is not something code should pick a
     * winner for.
     */
    public void applyVerifiedIdentity(
            String fullName,
            LocalDate dateOfBirth,
            Gender gender,
            String source,
            Instant verifiedAt) {
        // The badge path, without a last four (user, 2026-11-28). The old refusal
        // of a different source gave way to the same-Aadhaar rule.
        earnVerifiedTenantBadge(fullName, dateOfBirth, gender, null, source, verifiedAt);
    }

    /**
     * The person's own edit of their identity details.
     *
     * <p>Blanks clear. This is somebody editing their own profile, so an empty
     * field means they removed it — unlike {@link #fillMissingIdentity}, which is
     * somebody else supplying what they know.
     */
    public void updateIdentity(
            String permanentAddress, String permanentAddressPincode, LocalDate dateOfBirth, Gender gender) {
        // Locked from signing to the end of the tenancy (user, 2026-11-28).
        if (areVerifiedDetailsLocked()) {
            // Refused, not quietly ignored: the settings screen said "Details
            // saved" while nothing changed (seen 2026-09-27). Unchanged values
            // pass, since the screen sends every field. The address is never
            // locked.
            if (!Objects.equals(dateOfBirth, this.dateOfBirth)) {
                throw new ValidationException(
                        "Your date of birth is locked during your tenancy and cannot be changed here");
            }
            if (gender != this.gender) {
                throw new ValidationException(
                        "Your gender is locked during your tenancy and cannot be changed here");
            }
            this.permanentAddress = blankToNull(permanentAddress);
            this.permanentAddressPincode = blankToNull(permanentAddressPincode);
            return;
        }
        if (!Objects.equals(dateOfBirth, this.dateOfBirth) || gender != this.gender) {
            dropVerifiedTenantBadge();
        }
        this.permanentAddress = blankToNull(permanentAddress);
        this.permanentAddressPincode = blankToNull(permanentAddressPincode);
        this.dateOfBirth = dateOfBirth;
        this.gender = gender;
    }

    /**
     * Fills only what is missing, from an owner onboarding this tenant.
     *
     * <p>Deliberately one-directional. An owner typing into an onboarding form is
     * not editing the tenant's profile, and a form that prefilled from the account
     * and then wrote back would let them silently overwrite an address the tenant
     * set themselves. Fields already holding a value are left exactly as they are;
     * the screen renders those read-only to match.
     *
     * @return true when anything was actually written
     */
    public boolean fillMissingIdentity(
            String permanentAddress, String permanentAddressPincode, LocalDate dateOfBirth, Gender gender) {
        boolean changed = false;
        if (isIdentityLocked()) {
            // A verified profile holds its date of birth from the ID, so an
            // owner's onboarding form never writes over it. The address is
            // not verified (2026-09-27), so a missing one can still be filled.
            if (isBlank(this.permanentAddress) && !isBlank(permanentAddress)) {
                this.permanentAddress = permanentAddress.trim();
                changed = true;
            }
            if (isBlank(this.permanentAddressPincode) && !isBlank(permanentAddressPincode)) {
                this.permanentAddressPincode = permanentAddressPincode.trim();
                changed = true;
            }
            if (this.gender == null && gender != null) {
                this.gender = gender;
                changed = true;
            }
            return changed;
        }
        if (isBlank(this.permanentAddress) && !isBlank(permanentAddress)) {
            this.permanentAddress = permanentAddress.trim();
            changed = true;
        }
        if (isBlank(this.permanentAddressPincode) && !isBlank(permanentAddressPincode)) {
            this.permanentAddressPincode = permanentAddressPincode.trim();
            changed = true;
        }
        if (this.dateOfBirth == null && dateOfBirth != null) {
            this.dateOfBirth = dateOfBirth;
            changed = true;
        }
        if (this.gender == null && gender != null) {
            this.gender = gender;
            changed = true;
        }
        return changed;
    }

    /** Age in whole years on a given day, or null when no birth date is held. */
    public Integer ageOn(LocalDate on) {
        return dateOfBirth == null ? null : Period.between(dateOfBirth, on).getYears();
    }

    /**
     * Whether this person can be named as the Landlord of an agreement.
     *
     * <p>A name, a VERIFIED email, and a permanent address. The email has to be
     * verified rather than merely present because it is printed on the deed as the
     * Landlord's contact — an address nobody has proved control of is not a way to
     * reach the other party to a contract.
     *
     * <p>Age and gender are NOT required. They are optional on a profile and the
     * deed omits them when absent, so demanding them would gate onboarding on
     * details the document does not need.
     */
    public boolean hasAgreementIdentity() {
        return !isBlank(fullName)
                && emailVerified
                && !isBlank(permanentAddress)
                && !isBlank(permanentAddressPincode);
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private static String blankToNull(String value) {
        return isBlank(value) ? null : value.trim();
    }
    /**
     * Sets the recovery address, dropping verification only when it changes.
     *
     * <p>Verification asserts control of an address at a moment in time, so a
     * genuinely different address must be proved again — including one that was
     * verified before and is being returned to, since addresses get reassigned
     * and this one is the PIN-reset channel.
     *
     * <p>But re-saving the address already on file proves nothing new and must
     * not cost the verification. This used to clear the flag unconditionally,
     * so opening the field and saving without editing — or correcting nothing
     * more than the capitalisation — silently unverified an address that had
     * not changed at all. Comparison is on the normalised form for that reason.
     */
    public void updateRecoveryEmail(String email) {
        String normalized = normalizeEmail(email);
        if (Objects.equals(this.email, normalized)) {
            return;
        }
        this.email = normalized;
        this.emailVerified = false;
    }

    public void beginEmailVerification(String tokenHash, Instant expiresAt) {
        this.emailVerificationTokenHash = tokenHash;
        this.emailVerificationExpiresAt = expiresAt;
    }

    public boolean hasActiveEmailVerificationToken(String tokenHash, Instant now) {
        return !emailVerified
                && tokenHash != null
                && tokenHash.equals(emailVerificationTokenHash)
                && emailVerificationExpiresAt != null
                && emailVerificationExpiresAt.isAfter(now);
    }

    public void markEmailVerified() {
        if (this.email == null || this.email.isBlank()) {
            return;
        }
        this.emailVerified = true;
    }

    private String normalizeEmail(String email) {
        if (email == null || email.isBlank()) {
            return null;
        }
        return email.trim().toLowerCase();
    }

    public void updateProfilePhoto(String profilePhotoUrl, String profilePhotoPublicId) {
        this.profilePhotoUrl = profilePhotoUrl;
        this.profilePhotoPublicId = profilePhotoPublicId;
    }

    public void clearProfilePhoto() {
        this.profilePhotoUrl = null;
        this.profilePhotoPublicId = null;
    }

    public void markActiveTenant() {
        this.activeTenant = true;
    }

    public void clearActiveTenant() {
        this.activeTenant = false;
    }

    public void setPin(String pinHash) {
        this.pinHash = pinHash;
        this.phoneVerified = true;
        this.credentialVersion++;
        clearLoginLock();
    }

    public void markPhoneVerified() {
        this.phoneVerified = true;
    }

    public boolean hasPin() {
        return pinHash != null && !pinHash.isBlank();
    }

    public boolean isCurrentlyActive() {
        return active;
    }

    public void recordSuccessfulLogin(Instant now) {
        this.lastSuccessfulLoginAt = now;
        clearLoginLock();
    }

    public void recordFailedLoginAttempt(int lockThreshold, Duration lockDuration, Instant now) {
        this.failedLoginAttempts++;
        this.lastFailedLoginAt = now;

        if (this.failedLoginAttempts >= lockThreshold && !lockDuration.isZero() && !lockDuration.isNegative()) {
            this.loginLocked = true;
            this.loginLockedAt = now;
            this.loginLockedUntil = now.plus(lockDuration);
        }
    }

    public boolean isLoginTemporarilyLocked(Instant now) {
        return loginLocked && loginLockedUntil != null && loginLockedUntil.isAfter(now);
    }

    public void releaseExpiredLoginLock(Instant now) {
        if (loginLocked && loginLockedUntil != null && !loginLockedUntil.isAfter(now)) {
            this.loginLocked = false;
            this.loginLockedAt = null;
            this.loginLockedUntil = null;
        }
    }

    public void clearLoginLock() {
        this.failedLoginAttempts = 0;
        this.loginLocked = false;
        this.loginLockedAt = null;
        this.loginLockedUntil = null;
    }
}
