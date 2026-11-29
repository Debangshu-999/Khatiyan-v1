package com.khatiyan.d_modules.verification.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;

import com.khatiyan.a_auth.AuthModule;
import com.khatiyan.a_auth.api.dto.UserIdentityResponse;
import com.khatiyan.a_auth.model.Gender;
import com.khatiyan.c_shared.exception.BusinessException;
import com.khatiyan.c_shared.exception.NotFoundException;
import com.khatiyan.d_modules.servicebalance.ServiceBalanceModule;
import com.khatiyan.d_modules.servicebalance.model.ServiceCode;
import com.khatiyan.d_modules.verification.model.VerificationAttempt;
import com.khatiyan.d_modules.verification.model.VerificationAttemptStatus;
import com.khatiyan.d_modules.verification.model.VerificationGrant;
import com.khatiyan.d_modules.verification.model.VerificationGrantStatus;
import com.khatiyan.d_modules.verification.provider.AadhaarOkycProvider;
import com.khatiyan.d_modules.verification.provider.DevAadhaarAppProvider;
import com.khatiyan.d_modules.verification.provider.DevAadhaarAppProvider.DevOutcome;
import com.khatiyan.d_modules.verification.provider.DevAadhaarOkycProvider;
import com.khatiyan.d_modules.verification.repository.VerificationAttemptRepository;
import com.khatiyan.d_modules.verification.repository.VerificationGrantRepository;

/**
 * The choreography: who may run a check, when the owner is charged, and what a
 * pass actually establishes.
 *
 * <p>Runs against the dev provider rather than a mock of it. A mock would
 * happily return a name that no real provider would, and the point of these is
 * that the rules hold against something behaving like the real thing.
 */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class VerificationServiceTest {

    private static final long PRICE = 1_500L;
    private static final String AADHAAR = "123456789012";

    /**
     * A transaction manager that just runs the work.
     *
     * <p>The service takes one because it draws its OWN boundaries — every
     * provider call sits between transactions rather than inside one. Nothing
     * here is testing rollback, so this runs each unit inline and the test
     * asserts the choreography around it.
     */
    private static final PlatformTransactionManager RUNS_THE_WORK = new PlatformTransactionManager() {
        @Override
        public TransactionStatus getTransaction(TransactionDefinition definition) {
            return new SimpleTransactionStatus();
        }

        @Override
        public void commit(TransactionStatus status) {
        }

        @Override
        public void rollback(TransactionStatus status) {
        }
    };
    private static final Instant NOW = Instant.parse("2026-09-19T10:00:00Z");

    @Mock
    private VerificationGrantRepository grantRepository;

    @Mock
    private VerificationAttemptRepository attemptRepository;

    @Mock
    private ServiceBalanceModule serviceBalance;

    @Mock
    private AuthModule authModule;

    private VerificationService service;
    private VerificationProperties properties;
    private AadhaarOkycProvider provider;
    private DevAadhaarAppProvider appProvider;
    private Map<UUID, VerificationAttempt> attempts;

    private UUID tenancyId;
    private UUID ownerUserId;
    private UUID tenantUserId;
    private VerificationGrant grant;

    @BeforeEach
    void setUp() {
        Clock clock = Clock.fixed(NOW, ZoneId.of("Asia/Kolkata"));
        properties = new VerificationProperties();
        properties.setEnabled(true);
        provider = new DevAadhaarOkycProvider(clock, properties.getDevName());
        appProvider = new DevAadhaarAppProvider(clock, properties);
        service = serviceAt(clock);

        tenancyId = UUID.randomUUID();
        ownerUserId = UUID.randomUUID();
        tenantUserId = UUID.randomUUID();
        grant = VerificationGrant.order(
                tenancyId, ownerUserId, UUID.randomUUID(), tenantUserId, ServiceCode.AADHAAR_OKYC, 2, ownerUserId);

        when(serviceBalance.priceOf(ServiceCode.AADHAAR_OKYC)).thenReturn(PRICE);
        when(serviceBalance.priceOf(ServiceCode.AADHAAR)).thenReturn(PRICE);
        when(grantRepository.save(any())).thenAnswer(call -> call.getArgument(0));
        when(grantRepository.findById(grant.getId())).thenReturn(Optional.of(grant));

        // An in-memory stand-in rather than a stub per id. The service reads
        // rows back between its transactions now — that IS the fix for holding
        // a connection across a provider call — so a repository that forgets
        // what it saved cannot exercise it.
        attempts = new HashMap<>();
        when(attemptRepository.save(any())).thenAnswer(call -> {
            VerificationAttempt saved = call.getArgument(0);
            attempts.put(saved.getId(), saved);
            return saved;
        });
        when(attemptRepository.findById(any()))
                .thenAnswer(call -> Optional.ofNullable(attempts.get(call.getArgument(0))));
        when(attemptRepository.findByGrantIdOrderByStartedAtDesc(any())).thenAnswer(call -> attempts.values().stream()
                .filter(attempt -> attempt.getGrantId().equals(call.getArgument(0)))
                .sorted(Comparator.comparing(VerificationAttempt::getStartedAt).reversed())
                .toList());
        when(attemptRepository.findByCallbackTokenHash(any())).thenAnswer(call -> attempts.values().stream()
                .filter(attempt -> call.getArgument(0).equals(attempt.getCallbackTokenHash()))
                .findFirst());
        when(attemptRepository.findByStatusAndSessionExpiresAtBefore(any(), any()))
                .thenAnswer(call -> attempts.values().stream()
                        .filter(attempt -> attempt.getStatus() == call.getArgument(0))
                        .filter(attempt -> attempt.getSessionExpiresAt() != null
                                && attempt.getSessionExpiresAt().isBefore(call.getArgument(1)))
                        .toList());
    }

    /** The service as it would run at another moment, over the same rows. */
    private VerificationService serviceAt(Clock clock) {
        return new VerificationService(
                grantRepository,
                attemptRepository,
                provider,
                appProvider,
                properties,
                serviceBalance,
                authModule,
                clock,
                event -> { },
                RUNS_THE_WORK);
    }

    private void tenantIsCalled(String fullName) {
        when(authModule.findIdentity(tenantUserId)).thenReturn(Optional.of(new UserIdentityResponse(
                tenantUserId,
                fullName,
                "+919800000002",
                null,
                false,
                "Whatever they typed",
                "700001",
                LocalDate.of(1995, 6, 15),
                null,
                false,
                false,
                false,
                false)));
    }

    private VerificationAttempt startOtp() {
        return service.startOtp(grant.getId(), tenantUserId, AADHAAR);
    }

    // ---- ordering -----------------------------------------------------------

    @Test
    void anAadhaarOrderNeverTouchesTheWallet() {
        service.order(
                tenancyId,
                ownerUserId,
                UUID.randomUUID(),
                tenantUserId,
                Map.of(ServiceCode.AADHAAR, 3),
                ownerUserId);

        // Aadhaar is checked offline and costs nothing (user, 2026-11-28): no
        // hold, no balance check, so even an owner with dues or a locked wallet
        // can order it.
        verify(serviceBalance, never()).ensureCanOrder(any(), anyLong(), anyLong());
        verify(grantRepository).save(any());
    }

    /** Open Aadhaar checks hold nothing against the owner's balance. */
    @Test
    void openAadhaarChecksAreNotHeldAgainstTheBalance() {
        VerificationGrant aadhaar = VerificationGrant.order(
                tenancyId, ownerUserId, UUID.randomUUID(), tenantUserId, ServiceCode.AADHAAR, 0, ownerUserId);
        when(grantRepository.findByOwnerUserIdAndStatus(ownerUserId, VerificationGrantStatus.PENDING))
                .thenReturn(List.of(aadhaar));

        assertThat(service.committedPaiseFor(ownerUserId)).isZero();
    }

    /** Superseded by the Aadhaar App. Nothing is written or checked for it. */
    @Test
    void theOtpCheckCanNoLongerBeOrdered() {
        assertThatThrownBy(() -> service.order(
                tenancyId, ownerUserId, UUID.randomUUID(), tenantUserId, Map.of(ServiceCode.AADHAAR_OKYC, 1), ownerUserId))
                .isInstanceOf(BusinessException.class)
                .extracting(problem -> ((BusinessException) problem).getCode())
                .isEqualTo("VERIFICATION_SERVICE_RETIRED");
        verify(grantRepository, never()).save(any());
    }

    @Test
    void orderingNothingTouchesNothing() {
        assertThat(service.order(tenancyId, ownerUserId, UUID.randomUUID(), tenantUserId, Map.of(), ownerUserId))
                .isEmpty();

        verify(serviceBalance, never()).ensureCanOrder(any(), anyLong(), anyLong());
    }

    // ---- who may run it -----------------------------------------------------

    /**
     * Somebody else's grant is not found, rather than forbidden. Telling a
     * caller that a verification exists but is not theirs is more than they
     * need to know.
     */
    @Test
    void anotherTenantCannotTouchThisCheck() {
        assertThatThrownBy(() -> service.startOtp(grant.getId(), UUID.randomUUID(), "123456789012"))
                .isInstanceOf(NotFoundException.class);
    }

    // ---- the money ----------------------------------------------------------

    @Test
    void sendingACodeChargesTheOwnerOnce() {
        startOtp();

        verify(serviceBalance)
                .spendForService(eq(ownerUserId), eq(ServiceCode.AADHAAR_OKYC), any(), anyString(), eq(tenantUserId));
    }

    /**
     * The provider refused before doing anything, so there is nothing to pay
     * for AND nothing to charge the tenant a try for.
     *
     * <p>This used to spend the attempt. It was wrong, and a misconfiguration
     * on our side proved it: a purpose string one character over the provider's
     * limit failed every request, and each failure took a try off a tenant who
     * had done nothing. Hammering is held back by the cooldown instead.
     */
    @Test
    void aRefusedRequestCostsNothingAndGivesTheTryBack() {
        assertThatThrownBy(() -> service.startOtp(grant.getId(), tenantUserId, "123456780000"))
                .isInstanceOf(BusinessException.class)
                .extracting(problem -> ((BusinessException) problem).getCode())
                .isEqualTo("VERIFICATION_NO_LINKED_MOBILE");

        verify(serviceBalance, never()).spendForService(any(), any(), any(), anyString(), any());
        assertThat(grant.getAttemptsUsed()).isEqualTo(0);
    }

    /** A code that was sent and never used still cost a text message. */
    @Test
    void anAbandonedCodeStillCost() {
        startOtp();

        verify(serviceBalance).spendForService(any(), any(), any(), anyString(), any());
    }

    @Test
    void submittingACodeDoesNotChargeAgain() {
        tenantIsCalled("DEV TEST USER");
        VerificationAttempt attempt = startOtp();

        service.submitOtp(attempt.getId(), tenantUserId, DevAadhaarOkycProvider.FIXED_OTP);

        // Once for the whole attempt, at the moment the message was sent.
        verify(serviceBalance, org.mockito.Mockito.times(1))
                .spendForService(any(), any(), any(), anyString(), any());
    }

    // ---- what a pass establishes -------------------------------------------

    @Test
    void aMatchingNamePassesAndLocksTheIdentity() {
        tenantIsCalled("DEV TEST USER");
        VerificationAttempt attempt = startOtp();

        VerificationResult result = service.submitOtp(attempt.getId(), tenantUserId, DevAadhaarOkycProvider.FIXED_OTP);

        assertThat(result.verified()).isTrue();
        assertThat(grant.getStatus()).isEqualTo(VerificationGrantStatus.VERIFIED);
        // The last four of the number that was actually entered, not a fixed
        // fragment. A stub answering with a constant put a document on the
        // tenancy that belonged to no document anybody had typed.
        assertThat(grant.getMaskedIdLastFour()).isEqualTo(AADHAAR.substring(AADHAAR.length() - 4));
        assertThat(grant.getAdultAtVerification()).isTrue();
        // The record replaces what was typed, and the fields close behind it.
        // No address: it is not part of verification (2026-09-27).
        verify(authModule).earnVerifiedTenantBadge(
                eq(tenantUserId),
                eq("DEV TEST USER"),
                eq(LocalDate.of(1995, 6, 15)),
                eq(null),
                any(),
                eq("AADHAAR_OKYC"),
                any());
    }

    /**
     * The correction that rewrote the matcher. A tenancy whose name is not the
     * one on the document backing it is not verified.
     */
    @Test
    void aNameThatDoesNotMatchFailsAndIsRecorded() {
        tenantIsCalled("DEV TEST");
        VerificationAttempt attempt = startOtp();

        VerificationResult result = service.submitOtp(attempt.getId(), tenantUserId, DevAadhaarOkycProvider.FIXED_OTP);

        assertThat(result.verified()).isFalse();
        assertThat(result.message()).contains("does not match");
        assertThat(grant.getStatus()).isNotEqualTo(VerificationGrantStatus.VERIFIED);
        // Kept, because it is the most useful thing we can tell the owner.
        assertThat(grant.getVerifiedName()).isEqualTo("DEV TEST USER");
        assertThat(grant.getNameMatched()).isFalse();
        verify(authModule, never()).earnVerifiedTenantBadge(any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    void aWrongCodeFailsWithoutTouchingTheIdentity() {
        tenantIsCalled("DEV TEST USER");
        VerificationAttempt attempt = startOtp();

        VerificationResult result = service.submitOtp(attempt.getId(), tenantUserId, "000000");

        assertThat(result.verified()).isFalse();
        verify(authModule, never()).earnVerifiedTenantBadge(any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    void aMinorCannotHoldATenancy() {
        assertThat(VerificationService.isAdultOn(LocalDate.of(2010, 1, 1), LocalDate.of(2026, 9, 19)))
                .isFalse();
        assertThat(VerificationService.isAdultOn(LocalDate.of(2008, 9, 19), LocalDate.of(2026, 9, 19)))
                .isTrue();
    }

    // ---- gates --------------------------------------------------------------

    @Test
    void aFinishedCheckCannotBeRunAgain() {
        grant.markVerified(
                "DEV TEST USER", LocalDate.of(1995, 6, 15), "4417", null, null, null, null, true, NOW);

        assertThatThrownBy(() -> service.startOtp(grant.getId(), tenantUserId, "123456789012"))
                .isInstanceOf(BusinessException.class)
                .extracting(problem -> ((BusinessException) problem).getCode())
                .isEqualTo("VERIFICATION_CLOSED");
    }

    /**
     * The cap counts CHARGED attempts. A day's allowance is about the owner's
     * money, not about how many times a broken integration was asked.
     */
    @Test
    void aTenantCannotTryMoreTimesThanTheDailyCap() {
        properties.setMaxAttemptsPerDay(1);
        when(attemptRepository.countByGrantIdAndChargedAtNotNullAndStartedAtAfter(eq(grant.getId()), any()))
                .thenReturn(1L);

        assertThatThrownBy(() -> service.startOtp(grant.getId(), tenantUserId, "123456789012"))
                .isInstanceOf(BusinessException.class)
                .extracting(problem -> ((BusinessException) problem).getCode())
                .isEqualTo("VERIFICATION_DAILY_CAP");
    }

    /** 0 switches the cap off, for testing. */
    @Test
    void aCapOfZeroIsNoCap() {
        properties.setMaxAttemptsPerDay(0);
        when(attemptRepository.countByGrantIdAndChargedAtNotNullAndStartedAtAfter(eq(grant.getId()), any()))
                .thenReturn(50L);

        assertThat(startOtp()).isNotNull();
    }

    @Test
    void aSecondCodeCannotBeAskedForImmediately() {
        VerificationAttempt open = startOtp();
        when(attemptRepository.findByGrantIdOrderByStartedAtDesc(grant.getId())).thenReturn(List.of(open));

        assertThatThrownBy(() -> service.startOtp(grant.getId(), tenantUserId, "123456789012"))
                .isInstanceOf(BusinessException.class)
                .extracting(problem -> ((BusinessException) problem).getCode())
                .isEqualTo("VERIFICATION_COOLDOWN");
    }

    @Test
    void nothingRunsWhileTheModuleIsOff() {
        properties.setEnabled(false);

        assertThatThrownBy(() -> service.startOtp(grant.getId(), tenantUserId, "123456789012"))
                .isInstanceOf(BusinessException.class)
                .extracting(problem -> ((BusinessException) problem).getCode())
                .isEqualTo("VERIFICATION_DISABLED");
    }

    // ---- Aadhaar App sessions ---------------------------------------------------

    private VerificationGrant appGrant() {
        VerificationGrant appGrant = VerificationGrant.order(
                tenancyId, ownerUserId, UUID.randomUUID(), tenantUserId, ServiceCode.AADHAAR, 2, ownerUserId);
        when(serviceBalance.priceOf(ServiceCode.AADHAAR)).thenReturn(PRICE);
        when(grantRepository.findById(appGrant.getId())).thenReturn(Optional.of(appGrant));
        return appGrant;
    }

    /** The one-time token the session was opened with: only the stand-in saw it. */
    private String tokenOf(VerificationAttempt attempt) {
        String callbackUrl = appProvider.session(attempt.getProviderSessionId()).orElseThrow().callbackUrl();
        return callbackUrl.substring(callbackUrl.lastIndexOf('/') + 1);
    }

    private void answer(VerificationAttempt attempt, DevOutcome outcome, String name, String dob, String gender) {
        assertThat(service.handleCallback(tokenOf(attempt), DevAadhaarAppProvider.resultBody(
                attempt.getProviderReference(), outcome, name, dob, gender, "XXXXX-X0002"))).isTrue();
    }

    @Test
    void openingASessionCostsNothingAndReturningReusesIt() {
        tenantIsCalled("DEV TEST USER");
        VerificationGrant appGrant = appGrant();

        VerificationAttempt first = service.startAadhaarSession(appGrant.getId(), tenantUserId);
        VerificationAttempt again = service.startAadhaarSession(appGrant.getId(), tenantUserId);

        assertThat(again.getId()).isEqualTo(first.getId());
        assertThat(first.getStatus()).isEqualTo(VerificationAttemptStatus.AWAITING_CONSENT);
        assertThat(first.getIntentUrl()).contains("/api/v1/verification/dev-sessions/");
        assertThat(appGrant.getAttemptsUsed()).isEqualTo(1);
        // Aadhaar is free (2026-11-28): no charge on any route.
        verify(serviceBalance, never()).spendForService(any(), any(), any(), anyString(), any());
    }

    /** The DEV stand-in forgets sessions on a restart. A forgotten one is not handed back. */
    @Test
    void aSessionTheProviderForgotIsReplacedNotReused() {
        tenantIsCalled("DEV TEST USER");
        VerificationGrant appGrant = appGrant();
        VerificationAttempt first = service.startAadhaarSession(appGrant.getId(), tenantUserId);
        appProvider.close(first.getProviderSessionId());

        VerificationAttempt second = service.startAadhaarSession(appGrant.getId(), tenantUserId);

        assertThat(second.getId()).isNotEqualTo(first.getId());
        assertThat(first.getStatus()).isEqualTo(VerificationAttemptStatus.EXPIRED);
        assertThat(appGrant.getAttemptsUsed()).isEqualTo(1);
    }

    @Test
    void theOtpCheckCannotOpenAnAadhaarAppSession() {
        tenantIsCalled("DEV TEST USER");

        assertThatThrownBy(() -> service.startAadhaarSession(grant.getId(), tenantUserId))
                .isInstanceOf(BusinessException.class)
                .extracting(problem -> ((BusinessException) problem).getCode())
                .isEqualTo("VERIFICATION_WRONG_METHOD");
    }

    @Test
    void aSharedCredentialVerifiesAndLocksTheGender() {
        tenantIsCalled("DEV TEST USER");
        VerificationGrant appGrant = appGrant();
        VerificationAttempt attempt = service.startAadhaarSession(appGrant.getId(), tenantUserId);

        answer(attempt, DevOutcome.SHARE, "DEV TEST USER", "15/06/1995", "F");

        assertThat(appGrant.getStatus()).isEqualTo(VerificationGrantStatus.VERIFIED);
        assertThat(appGrant.getVerifiedGender()).isEqualTo(Gender.FEMALE);
        assertThat(appGrant.getFaceMatched()).isTrue();
        assertThat(appGrant.getPhoneMatched()).isTrue();
        assertThat(attempt.getStatus()).isEqualTo(VerificationAttemptStatus.SUCCEEDED);
        verify(authModule).earnVerifiedTenantBadge(
                eq(tenantUserId),
                eq("DEV TEST USER"),
                eq(LocalDate.of(1995, 6, 15)),
                eq(Gender.FEMALE),
                any(),
                eq("AADHAAR"),
                any());
        // The credential carried an address. It is neither adopted nor kept.
        assertThat(appGrant.getVerifiedAddress()).isNull();
        assertThat(appGrant.getVerifiedAddressPincode()).isNull();
    }

    /** Delivery is at least once. The second copy must not verify twice. */
    @Test
    void aRepeatedCallbackIsIgnored() {
        tenantIsCalled("DEV TEST USER");
        VerificationAttempt attempt = service.startAadhaarSession(appGrant().getId(), tenantUserId);
        String token = tokenOf(attempt);
        var body = DevAadhaarAppProvider.resultBody(
                attempt.getProviderReference(), DevOutcome.SHARE, "DEV TEST USER", "15/06/1995", "M", "XXXXX-X0002");

        service.handleCallback(token, body);
        service.handleCallback(token, body);

        verify(authModule, org.mockito.Mockito.times(1))
                .earnVerifiedTenantBadge(any(), any(), any(), any(), any(), any(), any());
    }

    /** Seen 2026-09-27: a status callback must not fail the attempt it arrives for. */
    @Test
    void aStatusCallbackLeavesTheSessionOpen() throws Exception {
        tenantIsCalled("DEV TEST USER");
        VerificationAttempt attempt = service.startAadhaarSession(appGrant().getId(), tenantUserId);

        service.handleCallback(tokenOf(attempt), tools.jackson.databind.json.JsonMapper.builder().build().readTree("""
                { "status": "SUCCESS", "responseKey": "success_aadhaar_session_generation", "data": { "url": "x" } }
                """));

        assertThat(attempt.getStatus()).isEqualTo(VerificationAttemptStatus.AWAITING_CONSENT);
    }

    @Test
    void anUnknownTokenIsNotAnAttempt() {
        assertThat(service.handleCallback("not-a-token", DevAadhaarAppProvider.resultBody(
                "khatiyan-x", DevOutcome.SHARE, "DEV TEST USER", "15/06/1995", "M", "XXXXX-X0002"))).isFalse();
    }

    @Test
    void aFailedFaceCheckFailsTheAttemptAndKeepsTheCharge() {
        tenantIsCalled("DEV TEST USER");
        VerificationGrant appGrant = appGrant();
        VerificationAttempt attempt = service.startAadhaarSession(appGrant.getId(), tenantUserId);

        answer(attempt, DevOutcome.FACE_FAILS, null, null, null);

        assertThat(attempt.getStatus()).isEqualTo(VerificationAttemptStatus.FAILED);
        assertThat(attempt.getFailureReason()).contains("face check");
        assertThat(appGrant.getStatus()).isEqualTo(VerificationGrantStatus.PENDING);
        assertThat(appGrant.getAttemptsUsed()).isEqualTo(1);
        verify(authModule, never()).earnVerifiedTenantBadge(any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    void aDifferentNameIsRefused() {
        tenantIsCalled("DEV TEST USER");
        VerificationGrant appGrant = appGrant();
        VerificationAttempt attempt = service.startAadhaarSession(appGrant.getId(), tenantUserId);

        answer(attempt, DevOutcome.SHARE, "SOMEBODY ELSE", "15/06/1995", "M");

        assertThat(attempt.getStatus()).isEqualTo(VerificationAttemptStatus.FAILED);
        assertThat(attempt.getFailureReason()).contains("does not match");
        verify(authModule, never()).earnVerifiedTenantBadge(any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    void anUnder18CredentialIsRefused() {
        tenantIsCalled("DEV TEST USER");
        VerificationGrant appGrant = appGrant();
        VerificationAttempt attempt = service.startAadhaarSession(appGrant.getId(), tenantUserId);

        answer(attempt, DevOutcome.SHARE, "DEV TEST USER", "01/01/2012", "M");

        assertThat(attempt.getStatus()).isEqualTo(VerificationAttemptStatus.FAILED);
        assertThat(attempt.getFailureReason()).contains("under 18");
    }

    /**
     * Owner's rule, 2026-09-27: the session was opened, so the owner stays
     * charged, but the tenant gets the try back.
     */
    @Test
    void anExpiredSessionGivesTheTryBack() {
        tenantIsCalled("DEV TEST USER");
        VerificationGrant appGrant = appGrant();
        VerificationAttempt attempt = service.startAadhaarSession(appGrant.getId(), tenantUserId);
        assertThat(appGrant.getAttemptsUsed()).isEqualTo(1);

        Clock later = Clock.fixed(NOW.plus(properties.getSessionValidityMinutes() + 1, ChronoUnit.MINUTES),
                ZoneId.of("Asia/Kolkata"));
        assertThat(serviceAt(later).expireStaleSessions()).isEqualTo(1);

        assertThat(attempt.getStatus()).isEqualTo(VerificationAttemptStatus.EXPIRED);
        // Nothing was charged: Aadhaar is free (2026-11-28).
        assertThat(attempt.isCharged()).isFalse();
        assertThat(appGrant.getAttemptsUsed()).isEqualTo(0);
    }

    /** Seen 2026-09-27: a check on a cancelled stay stayed open beside the next stay's. */
    @Test
    void cancellingTheStayClosesItsOpenChecks() {
        when(grantRepository.findByTenancyIdOrderByCreatedAtAsc(tenancyId)).thenReturn(List.of(grant));

        service.cancelForTenancy(tenancyId);

        assertThat(grant.getStatus()).isEqualTo(VerificationGrantStatus.CANCELLED);
    }

    @Test
    void aResultForACancelledCheckAdoptsNothing() {
        tenantIsCalled("DEV TEST USER");
        VerificationGrant appGrant = appGrant();
        VerificationAttempt attempt = service.startAadhaarSession(appGrant.getId(), tenantUserId);
        appGrant.cancel();

        answer(attempt, DevOutcome.SHARE, "DEV TEST USER", "15/06/1995", "M");

        assertThat(attempt.getStatus()).isEqualTo(VerificationAttemptStatus.FAILED);
        assertThat(appGrant.getStatus()).isEqualTo(VerificationGrantStatus.CANCELLED);
        verify(authModule, never()).earnVerifiedTenantBadge(any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    void theMaskedMobileIsComparedByItsVisibleDigits() {
        assertThat(VerificationService.maskedPhoneMatches("+919800000002", "XXXXX-X0002")).isTrue();
        assertThat(VerificationService.maskedPhoneMatches("+919800000002", "XXXXX-X9999")).isFalse();
        assertThat(VerificationService.maskedPhoneMatches("+919800000002", null)).isNull();
    }

    // ---- Aadhaar has no limit on tries (user, 2026-11-28) ------------------------

    /** Checked offline for free, so it never runs out: the tenant tries until they pass. */
    @Test
    void anAadhaarCheckNeverRunsOut() {
        tenantIsCalled("DEV TEST USER");
        VerificationGrant appGrant = appGrant();

        for (int tries = 0; tries < 6; tries++) {
            service.completeWithAadhaarFile(appGrant.getId(), tenantUserId, fromFile("SOMEONE ELSE", "9999"));
        }

        assertThat(appGrant.getStatus()).isEqualTo(VerificationGrantStatus.PENDING);
        VerificationService.AttemptStatus passed =
                service.completeWithAadhaarFile(appGrant.getId(), tenantUserId, fromFile("DEV TEST USER", "0002"));
        assertThat(passed.attempt().getStatus()).isEqualTo(VerificationAttemptStatus.SUCCEEDED);
        assertThat(appGrant.getStatus()).isEqualTo(VerificationGrantStatus.VERIFIED);
    }

    /** Nothing to top up on a check without a limit. */
    @Test
    void anAadhaarCheckTakesNoTopUp() {
        assertThatThrownBy(() -> service.addAttempts(tenancyId, ownerUserId, UUID.randomUUID(), tenantUserId,
                Map.of(ServiceCode.AADHAAR, 2), ownerUserId))
                .isInstanceOf(BusinessException.class)
                .extracting(problem -> ((BusinessException) problem).getCode())
                .isEqualTo("VERIFICATION_NO_LIMIT");
        verify(grantRepository, never()).save(any());
    }

    // ---- signing gate -------------------------------------------------------

    // ---- the verified details hold until signing (user, 2026-11-28) -------------

    private VerificationGrant verifiedAadhaar(LocalDate dob, com.khatiyan.a_auth.model.Gender gender) {
        VerificationGrant aadhaar = VerificationGrant.order(
                tenancyId, ownerUserId, UUID.randomUUID(), tenantUserId, ServiceCode.AADHAAR, 0, ownerUserId);
        aadhaar.markVerified("DEV TEST USER", dob, "1234", java.math.BigDecimal.ONE, null, null, true, true,
                Instant.parse("2026-11-28T05:00:00Z"));
        aadhaar.recordCredentialExtras(gender, null);
        when(grantRepository.findByTenancyIdOrderByCreatedAtAsc(tenancyId)).thenReturn(List.of(aadhaar));
        return aadhaar;
    }

    private void accountHolds(LocalDate dob, com.khatiyan.a_auth.model.Gender gender) {
        when(authModule.findIdentity(tenantUserId)).thenReturn(Optional.of(new UserIdentityResponse(
                tenantUserId, "DEV TEST USER", "+919800000002", null, false, null, null,
                dob, gender, true, true, true, false)));
    }

    @Test
    void unchangedDetailsPassTheSigningCheck() {
        verifiedAadhaar(LocalDate.of(1995, 6, 15), com.khatiyan.a_auth.model.Gender.MALE);
        accountHolds(LocalDate.of(1995, 6, 15), com.khatiyan.a_auth.model.Gender.MALE);

        service.requireVerifiedIdentityUnchanged(tenancyId, tenantUserId);
    }

    @Test
    void aChangedDateOfBirthAndGenderStopSigning() {
        verifiedAadhaar(LocalDate.of(1995, 6, 15), com.khatiyan.a_auth.model.Gender.MALE);
        accountHolds(LocalDate.of(1996, 1, 1), com.khatiyan.a_auth.model.Gender.FEMALE);

        assertThatThrownBy(() -> service.requireVerifiedIdentityUnchanged(tenancyId, tenantUserId))
                .isInstanceOf(BusinessException.class)
                .hasMessage("Your date of birth and gender have changed from your verified Aadhaar details, "
                        + "so the agreement cannot be signed.")
                .extracting(problem -> ((BusinessException) problem).getCode())
                .isEqualTo("VERIFIED_IDENTITY_CHANGED");
    }

    @Test
    void aChangedDateOfBirthAloneIsNamed() {
        verifiedAadhaar(LocalDate.of(1995, 6, 15), com.khatiyan.a_auth.model.Gender.MALE);
        accountHolds(LocalDate.of(1996, 1, 1), com.khatiyan.a_auth.model.Gender.MALE);

        assertThatThrownBy(() -> service.requireVerifiedIdentityUnchanged(tenancyId, tenantUserId))
                .hasMessageStartingWith("Your date of birth has changed from your verified Aadhaar details");
    }

    /** The name drifting off the verified one stops signing too (user, 2026-11-28). */
    @Test
    void aChangedNameStopsSigning() {
        verifiedAadhaar(LocalDate.of(1995, 6, 15), com.khatiyan.a_auth.model.Gender.MALE);
        when(authModule.findIdentity(tenantUserId)).thenReturn(Optional.of(new UserIdentityResponse(
                tenantUserId, "SOMEONE ELSE", "+919800000002", null, false, null, null,
                LocalDate.of(1995, 6, 15), com.khatiyan.a_auth.model.Gender.MALE, true, true, true, false)));

        assertThatThrownBy(() -> service.requireVerifiedIdentityUnchanged(tenancyId, tenantUserId))
                .hasMessage("Your name has changed from your verified Aadhaar details, so the agreement cannot be signed.");
    }

    @Test
    void allThreeChangedAreNamedTogether() {
        verifiedAadhaar(LocalDate.of(1995, 6, 15), com.khatiyan.a_auth.model.Gender.MALE);
        when(authModule.findIdentity(tenantUserId)).thenReturn(Optional.of(new UserIdentityResponse(
                tenantUserId, "SOMEONE ELSE", "+919800000002", null, false, null, null,
                LocalDate.of(1996, 1, 1), com.khatiyan.a_auth.model.Gender.FEMALE, true, true, true, false)));

        assertThatThrownBy(() -> service.requireVerifiedIdentityUnchanged(tenancyId, tenantUserId))
                .hasMessage("Your name, date of birth and gender have changed from your verified Aadhaar details, "
                        + "so the agreement cannot be signed.");
    }

    /** Spacing and capitals are not a change of name. */
    @Test
    void theSameNameInOtherCapitalsOrSpacingPasses() {
        verifiedAadhaar(LocalDate.of(1995, 6, 15), com.khatiyan.a_auth.model.Gender.MALE);
        when(authModule.findIdentity(tenantUserId)).thenReturn(Optional.of(new UserIdentityResponse(
                tenantUserId, "  Dev  Test User ", "+919800000002", null, false, null, null,
                LocalDate.of(1995, 6, 15), com.khatiyan.a_auth.model.Gender.MALE, true, true, true, false)));

        service.requireVerifiedIdentityUnchanged(tenancyId, tenantUserId);
    }

    /** A check that returned no gender (the OTP one) leaves gender out of it. */
    @Test
    void aGenderTheCheckNeverReturnedIsNotCompared() {
        verifiedAadhaar(LocalDate.of(1995, 6, 15), null);
        accountHolds(LocalDate.of(1995, 6, 15), com.khatiyan.a_auth.model.Gender.FEMALE);

        service.requireVerifiedIdentityUnchanged(tenancyId, tenantUserId);
    }


    /** An owner who asked for nothing has not blocked their tenant from signing. */
    @Test
    void aTenancyWithNoChecksIsSatisfied() {
        when(grantRepository.findByTenancyIdOrderByCreatedAtAsc(tenancyId)).thenReturn(List.of());

        assertThat(service.isSatisfied(tenancyId)).isTrue();
    }

    @Test
    void aPendingCheckHoldsSigningBack() {
        when(grantRepository.findByTenancyIdOrderByCreatedAtAsc(tenancyId)).thenReturn(List.of(grant));

        assertThat(service.isSatisfied(tenancyId)).isFalse();
    }

    // ---- e-Aadhaar or card photo (2026-11-28) ----------------------------------

    /** What a read e-Aadhaar gives: a genuine, UIDAI-signed QR's details. */
    private static com.khatiyan.d_modules.verification.provider.CredentialOutcome fromFile(String name, String mobileLastFour) {
        return new com.khatiyan.d_modules.verification.provider.CredentialOutcome(
                true, null, name, LocalDate.of(1995, 6, 15), com.khatiyan.a_auth.model.Gender.MALE,
                mobileLastFour, "1234", null, null, null);
    }

    @Test
    void aGenuineAadhaarFileWithTheTenantsMobileVerifiesThemWithoutCharging() {
        tenantIsCalled("DEV TEST USER");
        VerificationGrant appGrant = appGrant();

        VerificationService.AttemptStatus status =
                service.completeWithAadhaarFile(appGrant.getId(), tenantUserId, fromFile("DEV TEST USER", "0002"));

        assertThat(status.attempt().getStatus()).isEqualTo(VerificationAttemptStatus.SUCCEEDED);
        assertThat(appGrant.getStatus()).isEqualTo(VerificationGrantStatus.VERIFIED);
        assertThat(appGrant.getAttemptsUsed()).isEqualTo(1);
        // A file check calls no provider, so the owner's balance is not spent (user, 2026-11-28).
        verify(serviceBalance, org.mockito.Mockito.never())
                .spendForService(any(), any(), any(), anyString(), any());
    }

    /** The Aadhaar address is kept on the passed check, for the deed (user, 2026-11-28). */
    @Test
    void aPassedFileCheckKeepsTheAadhaarAddress() {
        tenantIsCalled("DEV TEST USER");
        VerificationGrant appGrant = appGrant();
        var withAddress = new com.khatiyan.d_modules.verification.provider.CredentialOutcome(
                true, null, "DEV TEST USER", LocalDate.of(1995, 6, 15), com.khatiyan.a_auth.model.Gender.MALE,
                "0002", "1234", null, null, null, "12, Lake Road, Kolkata", "700029");

        service.completeWithAadhaarFile(appGrant.getId(), tenantUserId, withAddress);

        assertThat(appGrant.getVerifiedAddress()).isEqualTo("12, Lake Road, Kolkata");
        assertThat(appGrant.getVerifiedAddressPincode()).isEqualTo("700029");
    }

    // ---- the Verified tenant badge (user, 2026-11-28) -----------------------------

    @Test
    void aPassingTenancyCheckEarnsTheBadge() {
        tenantIsCalled("DEV TEST USER");
        VerificationGrant appGrant = appGrant();

        service.completeWithAadhaarFile(appGrant.getId(), tenantUserId, fromFile("DEV TEST USER", "0002"));

        verify(authModule).earnVerifiedTenantBadge(eq(tenantUserId), eq("DEV TEST USER"), eq(LocalDate.of(1995, 6, 15)),
                eq(com.khatiyan.a_auth.model.Gender.MALE), eq("1234"), eq("AADHAAR"), any());
    }

    @Test
    void aRefusedBadgeFailsTheTenancyCheck() {
        tenantIsCalled("DEV TEST USER");
        VerificationGrant appGrant = appGrant();
        when(authModule.earnVerifiedTenantBadge(any(), any(), any(), any(), any(), any(), any()))
                .thenReturn(Optional.of("This account was verified with a different Aadhaar."));

        VerificationService.AttemptStatus status =
                service.completeWithAadhaarFile(appGrant.getId(), tenantUserId, fromFile("DEV TEST USER", "0002"));

        assertThat(status.attempt().getStatus()).isEqualTo(VerificationAttemptStatus.FAILED);
        assertThat(status.attempt().getFailureReason()).isEqualTo("This account was verified with a different Aadhaar.");
        assertThat(appGrant.getStatus()).isNotEqualTo(VerificationGrantStatus.VERIFIED);
    }

    private void accountIs(boolean badge, boolean locked) {
        var verifiedTenant = badge ? new com.khatiyan.a_auth.api.dto.VerifiedTenantBadge(
                NOW, "DEV TEST USER", LocalDate.of(1995, 6, 15), com.khatiyan.a_auth.model.Gender.MALE) : null;
        when(authModule.findIdentity(tenantUserId)).thenReturn(Optional.of(new UserIdentityResponse(
                tenantUserId, "DEV TEST USER", "+919800000002", null, false, null, null,
                LocalDate.of(1995, 6, 15), com.khatiyan.a_auth.model.Gender.MALE, true, badge, badge, locked,
                verifiedTenant)));
    }

    @Test
    void aPassingAccountCheckEarnsTheBadgeAndPrefillsTheAddress() {
        accountIs(false, false);
        var withAddress = new com.khatiyan.d_modules.verification.provider.CredentialOutcome(
                true, null, "DEV TEST USER", LocalDate.of(1995, 6, 15), com.khatiyan.a_auth.model.Gender.MALE,
                "0002", "1234", null, null, null, "12, Lake Road, Kolkata", "700029");

        VerificationService.AccountCheckResult result = service.verifyAccountWithAadhaarFile(tenantUserId, withAddress);

        assertThat(result.passed()).isTrue();
        verify(authModule).earnVerifiedTenantBadge(eq(tenantUserId), eq("DEV TEST USER"), eq(LocalDate.of(1995, 6, 15)),
                eq(com.khatiyan.a_auth.model.Gender.MALE), eq("1234"), eq("AADHAAR"), any());
        verify(authModule).prefillAddressFromId(tenantUserId, "12, Lake Road, Kolkata", "700029");
    }

    @Test
    void noMobileOnTheAadhaarIsRefused() {
        accountIs(false, false);

        VerificationService.AccountCheckResult result =
                service.verifyAccountWithAadhaarFile(tenantUserId, fromFile("DEV TEST USER", null));

        assertThat(result.passed()).isFalse();
        assertThat(result.refusal()).isEqualTo(VerificationService.NO_MOBILE_ON_AADHAAR);
        verify(authModule, never()).earnVerifiedTenantBadge(any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    void anotherMobileIsRefused() {
        accountIs(false, false);

        VerificationService.AccountCheckResult result =
                service.verifyAccountWithAadhaarFile(tenantUserId, fromFile("DEV TEST USER", "9999999999"));

        assertThat(result.passed()).isFalse();
        assertThat(result.refusal()).startsWith("The mobile number linked to this Aadhaar does not match");
    }

    @Test
    void aBadgeHolderWithALockedTenancyIsBlocked() {
        accountIs(true, true);

        assertThat(service.verifiedTenantStatus(tenantUserId).canVerify()).isFalse();
        assertThatThrownBy(() -> service.verifyAccountWithAadhaarFile(tenantUserId, fromFile("DEV TEST USER", "0002")))
                .isInstanceOf(BusinessException.class)
                .extracting(problem -> ((BusinessException) problem).getCode())
                .isEqualTo("VERIFIED_TENANT_CHECK_BLOCKED");
    }

    @Test
    void aMismatchDuringASignedTenancyIsRefusedWithTheAgreementLine() {
        accountIs(false, true);
        String line = "Your Aadhaar details don't match your signed agreement. You can verify again once this tenancy ends.";
        when(authModule.earnVerifiedTenantBadge(any(), any(), any(), any(), any(), any(), any())).thenReturn(Optional.of(line));

        VerificationService.AccountCheckResult result =
                service.verifyAccountWithAadhaarFile(tenantUserId, fromFile("DEV TEST USER", "0002"));

        assertThat(result.passed()).isFalse();
        assertThat(result.refusal()).isEqualTo(line);
        verify(authModule, never()).prefillAddressFromId(any(), any(), any());
    }

    @Test
    void theBadgeRouteRecordsAVerifiedGrant() {
        var badge = new com.khatiyan.a_auth.api.dto.VerifiedTenantBadge(
                NOW, "DEV TEST USER", LocalDate.of(1995, 6, 15), com.khatiyan.a_auth.model.Gender.MALE);

        VerificationGrant made = service.recordFromBadge(tenancyId, ownerUserId, UUID.randomUUID(), tenantUserId, badge, ownerUserId);

        assertThat(made.getStatus()).isEqualTo(VerificationGrantStatus.VERIFIED);
        assertThat(made.isFromBadge()).isTrue();
        assertThat(made.getServiceCode()).isEqualTo(ServiceCode.AADHAAR);
        assertThat(made.getVerifiedName()).isEqualTo("DEV TEST USER");
        assertThat(made.getVerifiedDob()).isEqualTo(LocalDate.of(1995, 6, 15));
        assertThat(made.getVerifiedGender()).isEqualTo(com.khatiyan.a_auth.model.Gender.MALE);
        verify(serviceBalance, never()).spendForService(any(), any(), any(), anyString(), any());
    }

    @Test
    void signingStillChecksTheVerifiedCopy() {
        var badge = new com.khatiyan.a_auth.api.dto.VerifiedTenantBadge(
                NOW, "DEV TEST USER", LocalDate.of(1995, 6, 15), com.khatiyan.a_auth.model.Gender.MALE);
        VerificationGrant made = service.recordFromBadge(tenancyId, ownerUserId, UUID.randomUUID(), tenantUserId, badge, ownerUserId);
        when(grantRepository.findByTenancyIdOrderByCreatedAtAsc(tenancyId)).thenReturn(List.of(made));
        accountHolds(LocalDate.of(1996, 1, 1), com.khatiyan.a_auth.model.Gender.MALE);

        assertThatThrownBy(() -> service.requireVerifiedIdentityUnchanged(tenancyId, tenantUserId))
                .hasMessageStartingWith("Your date of birth has changed from your verified Aadhaar details");
    }

    @Test
    void theMobileIsCheckedFirstAndAMismatchFailsTheAttempt() {
        tenantIsCalled("DEV TEST USER");
        VerificationGrant appGrant = appGrant();

        VerificationService.AttemptStatus status =
                service.completeWithAadhaarFile(appGrant.getId(), tenantUserId, fromFile("SOMEONE ELSE", "9999"));

        assertThat(status.attempt().getStatus()).isEqualTo(VerificationAttemptStatus.FAILED);
        assertThat(status.attempt().getFailureReason()).contains("mobile number linked to this Aadhaar");
        assertThat(appGrant.getStatus()).isEqualTo(VerificationGrantStatus.PENDING);
    }

    @Test
    /** No mobile digits, no pass: the name alone does not decide (user, 2026-11-28). */
    void withoutMobileDigitsTheCheckFails() {
        tenantIsCalled("DEV TEST USER");
        VerificationGrant appGrant = appGrant();

        VerificationService.AttemptStatus status =
                service.completeWithAadhaarFile(appGrant.getId(), tenantUserId, fromFile("DEV TEST USER", null));

        assertThat(status.attempt().getStatus()).isEqualTo(VerificationAttemptStatus.FAILED);
        assertThat(status.attempt().getFailureReason()).contains("does not carry your mobile number");
        assertThat(appGrant.getStatus()).isEqualTo(VerificationGrantStatus.PENDING);
    }
}
