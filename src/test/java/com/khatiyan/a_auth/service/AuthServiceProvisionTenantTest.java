package com.khatiyan.a_auth.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import com.khatiyan.a_auth.model.Gender;
import com.khatiyan.a_auth.model.User;
import com.khatiyan.a_auth.model.UserRole;
import com.khatiyan.a_auth.repository.UserRepository;
import com.khatiyan.c_shared.rate_limit.RateLimitService;

/**
 * Onboarding an existing account never edits who that person is.
 *
 * <p>Seen 2026-11-21: onboarding a tenant whose identity was already verified
 * failed with "These details come from your verified ID and cannot be changed
 * here". The owner's form sends the name back, and provisioning ran it through
 * the person's own profile edit, which a verified identity refuses.
 */
@ExtendWith(MockitoExtension.class)
class AuthServiceProvisionTenantTest {

    private static final String PHONE = "+919800000002";

    @Mock
    private UserRepository userRepository;

    @Mock
    private OtpService otpService;

    @Mock
    private PinService pinService;

    @Mock
    private JwtService jwtService;

    @Mock
    private ApplicationEventPublisher eventPublisher;

    @Mock
    private RateLimitService rateLimitService;

    @Mock
    private LoginAttemptService loginAttemptService;

    @Mock
    private PhoneLoginLockService phoneLoginLockService;

    @Mock
    private UserSessionService userSessionService;

    @Mock
    private DeviceDescriptor deviceDescriptor;

    @Mock
    private EmailVerificationLinkSender emailVerificationLinkSender;

    @Mock
    private RecoveryEmailChangeNotifier recoveryEmailChangeNotifier;

    private AuthService authService;

    @BeforeEach
    void setUp() {
        authService = new AuthService(
                userRepository,
                otpService,
                pinService,
                jwtService,
                new PhoneNumberNormalizer(),
                eventPublisher,
                rateLimitService,
                new LoginRateLimitProperties(),
                loginAttemptService,
                phoneLoginLockService,
                userSessionService,
                deviceDescriptor,
                emailVerificationLinkSender,
                recoveryEmailChangeNotifier);
    }

    private User verifiedTenant() {
        User user = User.create(PHONE, "Asha Roy", UserRole.USER);
        user.applyVerifiedIdentity("Asha Roy", LocalDate.of(1995, 6, 15), Gender.FEMALE, "AADHAAR",
                Instant.parse("2026-09-27T10:00:00Z"));
        when(userRepository.findByPhoneAndActiveTrue(PHONE)).thenReturn(Optional.of(user));
        return user;
    }

    @Test
    void aVerifiedTenantCanBeOnboarded() {
        User user = verifiedTenant();

        assertThatCode(() -> authService.provisionTenantUser(PHONE, "Asha Roy", null)).doesNotThrowAnyException();
        assertThat(user.getFullName()).isEqualTo("Asha Roy");
    }

    @Test
    void aVerifiedNameIsNeverOverwrittenByTheOwnersForm() {
        User user = verifiedTenant();

        authService.provisionTenantUser(PHONE, "Asha R", null);

        assertThat(user.getFullName()).isEqualTo("Asha Roy");
    }

    @Test
    void anUnverifiedPlaceholderNameIsStillReplaced() {
        User user = User.create(PHONE, "Tenant 0002", UserRole.USER);
        when(userRepository.findByPhoneAndActiveTrue(PHONE)).thenReturn(Optional.of(user));

        authService.provisionTenantUser(PHONE, "Asha Roy", null);

        assertThat(user.getFullName()).isEqualTo("Asha Roy");
    }
}
