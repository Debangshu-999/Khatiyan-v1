package com.khatiyan.d_modules.billing.service;

import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.transaction.PlatformTransactionManager;
import com.khatiyan.c_shared.concurrency.RecordByRecord;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;

import java.time.LocalDate;
import java.util.Set;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import com.khatiyan.a_auth.AuthModule;
import com.khatiyan.a_auth.api.dto.UserSummaryResponse;
import com.khatiyan.d_modules.property.api.dto.PropertyResponse;
import com.khatiyan.d_modules.billing.api.dto.BillReceiptContactResponse;
import com.khatiyan.a_auth.model.Gender;
import com.khatiyan.a_auth.model.UserRole;
import com.khatiyan.c_shared.billing.BillingCollectionTiming;
import com.khatiyan.c_shared.reference.ReferenceCodeGenerator;
import com.khatiyan.d_modules.billing.api.dto.BillingCycleResponse;
import com.khatiyan.d_modules.billing.event.BillingCycleGeneratedEvent;
import com.khatiyan.d_modules.billing.event.BillingLateFeeAppliedEvent;
import com.khatiyan.d_modules.billing.model.BillingCycle;
import com.khatiyan.d_modules.billing.model.BillingCycleLineItem;
import com.khatiyan.d_modules.billing.model.BillingCycleLineItemType;
import com.khatiyan.d_modules.billing.model.BillingCycleStatus;
import com.khatiyan.d_modules.billing.repository.BillingCycleLineItemRepository;
import com.khatiyan.d_modules.billing.repository.BillingCycleRepository;
import com.khatiyan.d_modules.billing.repository.BillingManualPaymentRepository;
import com.khatiyan.d_modules.billing.repository.BillingMonthlyReportRepository;
import com.khatiyan.d_modules.property.PropertyModule;
import com.khatiyan.d_modules.property.api.dto.PropertyBillingPolicyResponse;
import com.khatiyan.d_modules.property.api.dto.RoomResponse;
import com.khatiyan.d_modules.property.model.RoomConditioning;
import com.khatiyan.d_modules.property.model.RoomStatus;
import com.khatiyan.d_modules.property.model.RoomType;
import com.khatiyan.d_modules.tenancy.TenancyModule;
import com.khatiyan.d_modules.tenancy.api.dto.TenancyResponse;
import com.khatiyan.d_modules.tenancy.model.TenancyBillingType;
import com.khatiyan.d_modules.tenancy.model.TenancyStatus;

@ExtendWith(MockitoExtension.class)
class BillingCycleServiceTest {

    private static final UUID ACTOR_ID = UUID.randomUUID();
    private static final UUID TENANT_ID = UUID.randomUUID();
    private static final UUID TENANCY_ID = UUID.randomUUID();
    private static final UUID PROPERTY_ID = UUID.randomUUID();
    private static final UUID ROOM_ID = UUID.randomUUID();

    @Mock
    private BillingCycleRepository billingCycleRepository;

    @Mock
    private BillingCycleLineItemRepository lineItemRepository;

    @Mock
    private BillingManualPaymentRepository manualPaymentRepository;

    @Mock
    private BillingMonthlyReportRepository monthlyReportRepository;

    @Mock
    private TenancyModule tenancyModule;

    @Mock
    private PropertyModule propertyModule;

    @Mock
    private BillingAccessPolicy billingAccessPolicy;

    @Mock
    private AuthModule authModule;

    @Mock
    private BillReceiptPdfService billReceiptPdfService;

    @Mock
    private DepositManagerService depositManagerService;

    @Mock
    private ApplicationEventPublisher eventPublisher;

    @Mock
    private ReferenceCodeGenerator referenceCodeGenerator;

    private BillingCycleService billingCycleService;
    private List<BillingCycleLineItem> savedLineItems;

    /** A fresh transaction status per record, for the jobs' RecordByRecord. */
    private static PlatformTransactionManager perRecordTransactions() {
        PlatformTransactionManager manager = org.mockito.Mockito.mock(PlatformTransactionManager.class);
        lenient().when(manager.getTransaction(any())).thenAnswer(invocation -> new SimpleTransactionStatus());
        return manager;
    }

    @BeforeEach
    void setUp() {
        billingCycleService = new BillingCycleService(
                billingCycleRepository,
                lineItemRepository,
                manualPaymentRepository,
                monthlyReportRepository,
                tenancyModule,
                propertyModule,
                billingAccessPolicy,
                authModule,
                billReceiptPdfService,
                depositManagerService,
                eventPublisher,
                referenceCodeGenerator,
                new RecordByRecord(perRecordTransactions()),
                // Matches the app.billing.upcoming-cycle-lead-days default: the
                // next cycle appears 10 days before its window opens.
                10);

        savedLineItems = new ArrayList<>();
    }

    @Test
    void createFirstCycleCreatesRentAndDepositLinesAndMarksBillingStarted() {
        TenancyResponse tenancy = monthlyTenancy();
        when(referenceCodeGenerator.nextCode("BIL")).thenReturn("BIL-2026-000001");
        when(tenancyModule.findById(TENANCY_ID)).thenReturn(Optional.of(tenancy));
        when(billingCycleRepository.existsByTenancyIdAndCycleNumber(TENANCY_ID, 1)).thenReturn(false);
        when(authModule.findById(TENANT_ID)).thenReturn(Optional.of(tenantSummary()));
        when(propertyModule.getBillingPolicy(PROPERTY_ID)).thenReturn(billingPolicy(3, 100_00L));
        when(propertyModule.getActiveRoom(PROPERTY_ID, ROOM_ID)).thenReturn(room());
        when(billingCycleRepository.save(any(BillingCycle.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(billingCycleRepository.saveAndFlush(any(BillingCycle.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(lineItemRepository.save(any(BillingCycleLineItem.class))).thenAnswer(invocation -> {
            BillingCycleLineItem lineItem = invocation.getArgument(0);
            savedLineItems.add(lineItem);
            return lineItem;
        });
        when(lineItemRepository.findPendingByTenancyIdBefore(eq(TENANCY_ID), any(), any())).thenReturn(List.of());
        when(lineItemRepository.findByBillingCycleId(any())).thenAnswer(invocation -> lineItemsFor(invocation.getArgument(0)));

        BillingCycleResponse response = billingCycleService.createFirstCycle(ACTOR_ID, TENANCY_ID);

        assertThat(response.cycleNumber()).isEqualTo(1);
        assertThat(response.referenceCode()).isEqualTo("BIL-2026-000001");
        assertThat(response.periodStartDate()).isEqualTo(LocalDate.of(2026, 6, 1));
        assertThat(response.periodEndDate()).isEqualTo(LocalDate.of(2026, 6, 30));
        assertThat(response.rentDueDate()).isEqualTo(LocalDate.of(2026, 6, 4));
        assertThat(response.baseAmountPaise()).isEqualTo(12_000_00);
        assertThat(response.totalAmountPaise()).isEqualTo(22_000_00);
        assertThat(response.lineItems())
                .extracting(lineItem -> lineItem.type())
                .containsExactly(BillingCycleLineItemType.RENT, BillingCycleLineItemType.DEPOSIT);

        verify(billingAccessPolicy).ensureCanManageBilling(ACTOR_ID, PROPERTY_ID);
        verify(tenancyModule).markBillingStarted(TENANCY_ID);
        verify(eventPublisher).publishEvent(any(BillingCycleGeneratedEvent.class));
    }

    /**
     * The bug this pair exists for: a tenancy onboarded during the day left an
     * unpayable UPCOMING bill until 00:18 IST the next morning, because only the
     * nightly job ever opened it. Creation now opens a cycle whose period has
     * already started.
     */
    @Test
    void createFirstCycleOpensItWhenThePeriodHasAlreadyStarted() {
        stubFirstCycleCreation(monthlyTenancy());

        BillingCycleResponse response = billingCycleService.createFirstCycle(ACTOR_ID, TENANCY_ID);

        assertThat(response.status()).isEqualTo(BillingCycleStatus.UNPAID);
    }

    /** A future-dated start still waits for the nightly job — that is its job. */
    @Test
    void createFirstCycleLeavesAFutureDatedPeriodUpcoming() {
        stubFirstCycleCreation(monthlyTenancyStartingOn(LocalDate.now().plusMonths(2).withDayOfMonth(1)));

        BillingCycleResponse response = billingCycleService.createFirstCycle(ACTOR_ID, TENANCY_ID);

        assertThat(response.status()).isEqualTo(BillingCycleStatus.UPCOMING);
    }

    /** A payment claim opens its bill's receipt by id (user, 2026-11-23). */
    @Test
    void getViewableCycleReturnsTheBillToSomeoneWhoCanViewBilling() {
        BillingCycle cycle = monthlyUpcomingCycle();
        when(billingCycleRepository.findById(cycle.getId())).thenReturn(Optional.of(cycle));
        lenient().when(lineItemRepository.findByBillingCycleId(cycle.getId())).thenReturn(List.of());
        lenient().when(tenancyModule.findById(TENANCY_ID)).thenReturn(Optional.of(monthlyTenancy()));
        lenient().when(propertyModule.getActiveRoom(PROPERTY_ID, ROOM_ID)).thenReturn(room());

        BillingCycleResponse response = billingCycleService.getViewableCycleResponse(ACTOR_ID, cycle.getId());

        assertThat(response.referenceCode()).isEqualTo("BIL-2026-000002");
        verify(billingAccessPolicy).ensureCanViewBilling(ACTOR_ID, PROPERTY_ID);
    }

    @Test
    void getViewableCycleRefusesSomeoneWhoCannotViewBilling() {
        BillingCycle cycle = monthlyUpcomingCycle();
        when(billingCycleRepository.findById(cycle.getId())).thenReturn(Optional.of(cycle));
        org.mockito.Mockito.doThrow(new com.khatiyan.c_shared.exception.ForbiddenException("No access"))
                .when(billingAccessPolicy).ensureCanViewBilling(ACTOR_ID, PROPERTY_ID);

        org.assertj.core.api.Assertions.assertThatThrownBy(
                        () -> billingCycleService.getViewableCycleResponse(ACTOR_ID, cycle.getId()))
                .isInstanceOf(com.khatiyan.c_shared.exception.ForbiddenException.class);
    }

    @Test
    void recalculateLateFeesChargesTheOverdueCycleItself() {
        BillingCycle overdue = monthlyLiveCycleDue(LocalDate.of(2026, 6, 1), 100_00L);
        BillingCycleLineItem rentLine = BillingCycleLineItem.systemCharge(
                overdue,
                BillingCycleLineItemType.RENT,
                "Rent",
                "Monthly rent",
                12_000_00,
                1);
        savedLineItems.add(rentLine);

        when(billingCycleRepository.findCyclesEligibleForLateFee(any(), eq(LocalDate.of(2026, 6, 2))))
                .thenReturn(List.of(overdue));
        // The job re-reads each bill inside its own transaction (2026-09-28).
        lenient().when(billingCycleRepository.findById(overdue.getId())).thenReturn(Optional.of(overdue));
        when(lineItemRepository.findByBillingCycleIdAndType(overdue.getId(), BillingCycleLineItemType.LATE_FEE))
                .thenReturn(List.of());
        when(lineItemRepository.findMaxDisplayOrder(overdue.getId())).thenReturn(1);
        when(lineItemRepository.save(any(BillingCycleLineItem.class))).thenAnswer(invocation -> {
            BillingCycleLineItem lineItem = invocation.getArgument(0);
            savedLineItems.add(lineItem);
            return lineItem;
        });
        when(lineItemRepository.findByBillingCycleId(overdue.getId()))
                .thenAnswer(invocation -> lineItemsFor(overdue.getId()));

        int updatedCount = billingCycleService.recalculateLateFees(LocalDate.of(2026, 6, 2));

        assertThat(updatedCount).isEqualTo(1);

        // One day late, on the bill that is late. Being overdue is the only
        // thing allowed to move a figure the tenant has already been shown.
        assertThat(overdue.getLateFeeAmountPaise()).isEqualTo(100_00);
        assertThat(overdue.getTotalAmountPaise()).isEqualTo(12_100_00);
        assertThat(savedLineItems)
                .filteredOn(lineItem -> lineItem.getType() == BillingCycleLineItemType.LATE_FEE)
                .singleElement()
                .satisfies(lineItem -> {
                    assertThat(lineItem.getBillingCycleId()).isEqualTo(overdue.getId());
                    assertThat(lineItem.getAmountPaise()).isEqualTo(100_00);
                    assertThat(lineItem.isSystemGenerated()).isTrue();
                });

        ArgumentCaptor<Object> eventCaptor = ArgumentCaptor.forClass(Object.class);
        verify(eventPublisher).publishEvent(eventCaptor.capture());
        assertThat(eventCaptor.getValue()).isInstanceOf(BillingLateFeeAppliedEvent.class);
    }

    @Test
    void recalculateLateFeesNeedsNoUpcomingCycleToChargeTheFee() {
        // The regression this replaces: the fee used to be carried to the next
        // cycle, which is generated only ten days before it starts. A tenant
        // going overdue early in a month therefore accrued nothing anywhere for
        // weeks, then got the whole run as one lump on a later bill.
        BillingCycle overdue = monthlyLiveCycleDue(LocalDate.of(2026, 6, 1), 100_00L);

        when(billingCycleRepository.findCyclesEligibleForLateFee(any(), eq(LocalDate.of(2026, 6, 4))))
                .thenReturn(List.of(overdue));
        // The job re-reads each bill inside its own transaction (2026-09-28).
        lenient().when(billingCycleRepository.findById(overdue.getId())).thenReturn(Optional.of(overdue));
        when(lineItemRepository.findByBillingCycleIdAndType(overdue.getId(), BillingCycleLineItemType.LATE_FEE))
                .thenReturn(List.of());
        when(lineItemRepository.findMaxDisplayOrder(overdue.getId())).thenReturn(1);
        when(lineItemRepository.save(any(BillingCycleLineItem.class))).thenAnswer(invocation -> {
            BillingCycleLineItem lineItem = invocation.getArgument(0);
            savedLineItems.add(lineItem);
            return lineItem;
        });
        when(lineItemRepository.findByBillingCycleId(overdue.getId()))
                .thenAnswer(invocation -> lineItemsFor(overdue.getId()));

        int updatedCount = billingCycleService.recalculateLateFees(LocalDate.of(2026, 6, 4));

        assertThat(updatedCount).isEqualTo(1);
        assertThat(overdue.getLateFeeAmountPaise()).isEqualTo(300_00);
        // Tenancy is asked one thing only, whether the stay is pending exit. Never for a next cycle.
        verify(tenancyModule).findByIds(any());
        verifyNoMoreInteractions(tenancyModule);
    }

    @Test
    void aStayPendingExitAccruesNoLateFee() {
        BillingCycle overdue = monthlyLiveCycleDue(LocalDate.of(2026, 6, 1), 100_00L);
        when(billingCycleRepository.findCyclesEligibleForLateFee(any(), eq(LocalDate.of(2026, 6, 4))))
                .thenReturn(List.of(overdue));
        // The job re-reads each bill inside its own transaction (2026-09-28).
        lenient().when(billingCycleRepository.findById(overdue.getId())).thenReturn(Optional.of(overdue));
        when(tenancyModule.findByIds(any())).thenReturn(java.util.Map.of(TENANCY_ID, withStatus(monthlyTenancy(), TenancyStatus.PENDING_EXIT)));

        int updatedCount = billingCycleService.recalculateLateFees(LocalDate.of(2026, 6, 4));

        // Past its checkout date the account halts: the amount owed freezes where it is.
        assertThat(updatedCount).isZero();
        assertThat(overdue.getLateFeeAmountPaise()).isZero();
    }

    @Test
    void noBillStartsOnOrAfterTheFirstDayAStayIsNotHere() {
        TenancyResponse base = monthlyTenancyStartingOn(LocalDate.of(2026, 8, 20));
        // A notice's end date is its last billed day, so the day after is the first not covered.
        TenancyResponse notice = withEndDates(base, null, LocalDate.of(2026, 9, 19));
        assertThat(BillingCycleService.firstUncoveredDay(notice)).isEqualTo(LocalDate.of(2026, 9, 20));
        // A fixed term's planned end is the day it leaves: stay 165's 20 Sep bill is exactly what this refuses.
        TenancyResponse fixed = withEndDates(base, LocalDate.of(2026, 9, 20), null);
        assertThat(BillingCycleService.firstUncoveredDay(fixed)).isEqualTo(LocalDate.of(2026, 9, 20));
        // Leaving early: the early end date wins over the original term, or it would bill to the term's end.
        TenancyResponse early = withEndDates(base, LocalDate.of(2027, 8, 20), LocalDate.of(2026, 10, 19));
        assertThat(BillingCycleService.firstUncoveredDay(early)).isEqualTo(LocalDate.of(2026, 10, 20));
        assertThat(BillingCycleService.firstUncoveredDay(base)).isNull();
    }

    private static TenancyResponse withStatus(TenancyResponse base, TenancyStatus status) {
        return new TenancyResponse(
                base.id(), base.referenceCode(), base.userId(), base.tenantName(), base.tenantPhone(),
                base.tenantPhoneVerified(), base.tenantProfileCompleted(), base.propertyId(), base.roomId(),
                base.createdByUserId(), base.billingType(), base.rentAmountPaise(), base.depositAmountPaise(),
                base.dailyRatePaise(), base.startDate(), base.plannedEndDate(), base.endDate(), status,
                base.createdAt(), base.billingStarted(), base.tosAccepted(), base.fixedTerm(),
                base.agreementValidityMonths(), base.agreementEndDate(), base.earlyExitRule(),
                base.idCheckConfirmed(), base.idCheckedAt(), base.guestStay(), base.guestEmail(),
                base.guestAddress(), base.guestAge(), base.guestGender());
    }

    private static TenancyResponse withEndDates(TenancyResponse base, LocalDate plannedEndDate, LocalDate endDate) {
        return new TenancyResponse(
                base.id(), base.referenceCode(), base.userId(), base.tenantName(), base.tenantPhone(),
                base.tenantPhoneVerified(), base.tenantProfileCompleted(), base.propertyId(), base.roomId(),
                base.createdByUserId(), base.billingType(), base.rentAmountPaise(), base.depositAmountPaise(),
                base.dailyRatePaise(), base.startDate(), plannedEndDate, endDate, base.status(),
                base.createdAt(), base.billingStarted(), base.tosAccepted(), base.fixedTerm(),
                base.agreementValidityMonths(), base.agreementEndDate(), base.earlyExitRule(),
                base.idCheckConfirmed(), base.idCheckedAt(), base.guestStay(), base.guestEmail(),
                base.guestAddress(), base.guestAge(), base.guestGender());
    }

    @Test
    void recalculateLateFeesLeavesAManuallyAdjustedFeeAlone() {
        BillingCycle overdue = monthlyLiveCycleDue(LocalDate.of(2026, 6, 1), 100_00L);
        BillingCycleLineItem adjusted = BillingCycleLineItem.lateFee(
                overdue, "Late fee", "Accrues daily while this bill is overdue", 100_00, 2);
        adjusted.adjust(50_00, ACTOR_ID);
        savedLineItems.add(adjusted);

        when(billingCycleRepository.findCyclesEligibleForLateFee(any(), eq(LocalDate.of(2026, 6, 6))))
                .thenReturn(List.of(overdue));
        // The job re-reads each bill inside its own transaction (2026-09-28).
        lenient().when(billingCycleRepository.findById(overdue.getId())).thenReturn(Optional.of(overdue));
        when(lineItemRepository.findByBillingCycleIdAndType(overdue.getId(), BillingCycleLineItemType.LATE_FEE))
                .thenReturn(List.of(adjusted));

        int updatedCount = billingCycleService.recalculateLateFees(LocalDate.of(2026, 6, 6));

        // An owner who waived part of the fee has made a decision. The nightly
        // job must not quietly put it back.
        assertThat(updatedCount).isZero();
        assertThat(adjusted.getAmountPaise()).isEqualTo(50_00);
    }

    @Test
    void activateStampsTheLateFeeRateSoLaterPolicyChangesCannotRepriceTheCycle() {
        BillingCycle cycle = monthlyUpcomingCycle();
        assertThat(cycle.getLateFeePerDayPaise()).isNull();

        cycle.activate(150_00L);

        assertThat(cycle.getStatus()).isEqualTo(BillingCycleStatus.UNPAID);
        assertThat(cycle.getLateFeePerDayPaise()).isEqualTo(150_00L);
        assertThat(cycle.isLocked()).isTrue();
    }

    /**
     * A room change runs at the end of its cycle, by which time the next cycle
     * already exists at the old room and rent. That cycle moves with the tenant.
     */
    @Test
    void roomTransferMovesTheUpcomingCycleToTheNewRoomAndRent() {
        BillingCycle current = monthlyLiveCycleDue(LocalDate.of(2026, 6, 4), 100_00L);
        BillingCycle next = monthlyUpcomingCycle();
        UUID newRoomId = UUID.randomUUID();
        BillingCycleLineItem rent = BillingCycleLineItem.systemCharge(
                next, BillingCycleLineItemType.RENT, "Rent", null, 12_000_00L, 1);
        savedLineItems.add(rent);
        when(billingCycleRepository.findById(current.getId())).thenReturn(Optional.of(current));
        when(billingCycleRepository.findRentCyclesAfter(TENANCY_ID, 1)).thenReturn(List.of(next));
        when(lineItemRepository.findByBillingCycleIdAndType(next.getId(), BillingCycleLineItemType.RENT))
                .thenReturn(List.of(rent));
        when(lineItemRepository.findByBillingCycleId(next.getId()))
                .thenAnswer(invocation -> lineItemsFor(next.getId()));

        billingCycleService.applyRoomTransferToUpcomingCycles(TENANCY_ID, current.getId(), newRoomId, 14_000_00L);

        assertThat(next.getRoomId()).isEqualTo(newRoomId);
        assertThat(rent.getAmountPaise()).isEqualTo(14_000_00L);
        assertThat(next.getTotalAmountPaise()).isEqualTo(14_000_00L);
        // The cycle being finished stays with the room it was lived in.
        assertThat(current.getRoomId()).isEqualTo(ROOM_ID);
    }

    /** An opened cycle is a bill the tenant may already be paying. */
    @Test
    void roomTransferRefusesOnceTheNextCycleHasOpened() {
        BillingCycle current = monthlyLiveCycleDue(LocalDate.of(2026, 6, 4), 100_00L);
        BillingCycle next = monthlyUpcomingCycle();
        next.activate(100_00L);
        when(billingCycleRepository.findById(current.getId())).thenReturn(Optional.of(current));
        when(billingCycleRepository.findRentCyclesAfter(TENANCY_ID, 1)).thenReturn(List.of(next));

        org.assertj.core.api.Assertions.assertThatThrownBy(() -> billingCycleService.applyRoomTransferToUpcomingCycles(
                        TENANCY_ID, current.getId(), UUID.randomUUID(), 14_000_00L))
                .isInstanceOf(com.khatiyan.c_shared.exception.ValidationException.class)
                .hasMessageContaining("already opened at the old rent");

        assertThat(next.getRoomId()).isEqualTo(ROOM_ID);
        verifyNoInteractions(lineItemRepository);
    }

    private List<BillingCycleLineItem> lineItemsFor(UUID billingCycleId) {
        return savedLineItems.stream()
                .filter(lineItem -> billingCycleId.equals(lineItem.getBillingCycleId()))
                .toList();
    }

    /**
     * Regression: raising a one-off bill used to make a tenant disappear from the
     * pending-generation list. The one-off is dated today, so treating it as the
     * tenancy's latest cycle put that date inside the current month and the
     * "latest cycle is from a prior month" filter dropped the tenant — the screen
     * then claimed their rent cycle had been generated when it had not.
     */
    @Test
    void oneOffBillDoesNotHideATenancyStillAwaitingItsRentCycle() {
        LocalDate today = LocalDate.now(java.time.ZoneId.of("Asia/Kolkata"));
        LocalDate lastMonthStart = today.withDayOfMonth(1).minusMonths(1);

        BillingCycle lastMonthsRent = BillingCycle.create(
                TENANCY_ID,
                "BIL-2026-000001",
                TENANT_ID,
                "Test Tenant",
                PROPERTY_ID,
                ROOM_ID,
                TenancyBillingType.MONTHLY,
                1,
                lastMonthStart,
                lastMonthStart.plusMonths(1).minusDays(1),
                lastMonthStart.plusDays(3),
                BillingCollectionTiming.CYCLE_START,
                3);
        BillingCycle todaysOneOff = BillingCycle.createOneOff(
                TENANCY_ID,
                "BIL-2026-000002",
                TENANT_ID,
                "Test Tenant",
                PROPERTY_ID,
                ROOM_ID,
                TenancyBillingType.MONTHLY,
                today);

        when(billingCycleRepository.findLatestRentCycles(eq(PROPERTY_ID), any()))
                .thenReturn(List.of(lastMonthsRent, todaysOneOff));
        when(tenancyModule.findActiveByPropertyId(PROPERTY_ID)).thenReturn(List.of(monthlyTenancy()));
        when(propertyModule.findRoomsForDisplay(eq(PROPERTY_ID), any())).thenReturn(java.util.Map.of());

        var result = billingCycleService.listUpcomingPropertyCycles(ACTOR_ID, PROPERTY_ID, null, 0, 20);

        assertThat(result.items())
                .as("the tenant still owes a rent cycle this month, one-off bill or not")
                .hasSize(1);
        assertThat(result.items().get(0).tenancyId()).isEqualTo(TENANCY_ID);
    }

    // ---- next month, opened early -------------------------------------------
    //
    // Cycles are generated ten days ahead of their start, so next month's
    // first bill exists before next month does, and billing lets the owner
    // open it then. This list used to answer every non-current month with
    // nothing — "future months aren't selectable" — so the pill said "All
    // cycles generated" over a month with one bill out of twenty.

    private static final java.time.ZoneId IST = java.time.ZoneId.of("Asia/Kolkata");

    /** A rent cycle starting on {@code start}, as the generator would make it. */
    private static BillingCycle rentCycleStarting(LocalDate start, int cycleNumber) {
        return BillingCycle.create(
                TENANCY_ID,
                "BIL-2026-00000" + cycleNumber,
                TENANT_ID,
                "Test Tenant",
                PROPERTY_ID,
                ROOM_ID,
                TenancyBillingType.MONTHLY,
                cycleNumber,
                start,
                start.plusMonths(1).minusDays(1),
                start.plusDays(3),
                BillingCollectionTiming.CYCLE_START,
                3);
    }

    /** Anchored on the 3rd, so a date in the answer can only have come from the anchor. */
    private static TenancyResponse tenancyAnchoredOnTheThird() {
        return monthlyTenancyStartingOn(LocalDate.of(2026, 6, 3));
    }

    private static TenancyResponse onNoticeLeaving(TenancyResponse base, LocalDate checkout) {
        return new TenancyResponse(
                base.id(), base.referenceCode(), base.userId(), base.tenantName(), base.tenantPhone(),
                base.tenantPhoneVerified(), base.tenantProfileCompleted(), base.propertyId(), base.roomId(),
                base.createdByUserId(), base.billingType(), base.rentAmountPaise(), base.depositAmountPaise(),
                base.dailyRatePaise(), base.startDate(), checkout, base.endDate(), TenancyStatus.ON_NOTICE,
                base.createdAt(), base.billingStarted(), base.tosAccepted(), base.fixedTerm(),
                base.agreementValidityMonths(), base.agreementEndDate(), base.earlyExitRule(),
                base.idCheckConfirmed(), base.idCheckedAt(), base.guestStay(), base.guestEmail(),
                base.guestAddress(), base.guestAge(), base.guestGender());
    }

    private static String monthKey(java.time.YearMonth month) {
        return month.toString();
    }

    @Test
    void nextMonthListsATenancyWhoseCycleForItIsNotMadeYet() {
        java.time.YearMonth thisMonth = java.time.YearMonth.now(IST);
        java.time.YearMonth nextMonth = thisMonth.plusMonths(1);

        when(billingCycleRepository.findLatestRentCycles(eq(PROPERTY_ID), any()))
                .thenReturn(List.of(rentCycleStarting(thisMonth.atDay(3), 4)));
        when(tenancyModule.findActiveByPropertyId(PROPERTY_ID)).thenReturn(List.of(tenancyAnchoredOnTheThird()));
        when(propertyModule.findRoomsForDisplay(eq(PROPERTY_ID), any())).thenReturn(java.util.Map.of());

        var result = billingCycleService.listUpcomingPropertyCycles(
                ACTOR_ID, PROPERTY_ID, monthKey(nextMonth), 0, 20);

        assertThat(result.items())
                .as("this month is billed, next month is not — so next month still owes one")
                .hasSize(1);
        assertThat(result.items().get(0).nextCycleStartDate())
                .as("the cycle IN next month, on the tenancy's own anchor day")
                .isEqualTo(nextMonth.atDay(3));
    }

    @Test
    void nextMonthOmitsATenancyAlreadyBilledForIt() {
        java.time.YearMonth thisMonth = java.time.YearMonth.now(IST);
        java.time.YearMonth nextMonth = thisMonth.plusMonths(1);

        when(billingCycleRepository.findLatestRentCycles(eq(PROPERTY_ID), any())).thenReturn(List.of(
                rentCycleStarting(thisMonth.atDay(3), 4),
                rentCycleStarting(nextMonth.atDay(3), 5)));
        when(tenancyModule.findActiveByPropertyId(PROPERTY_ID)).thenReturn(List.of(tenancyAnchoredOnTheThird()));

        var result = billingCycleService.listUpcomingPropertyCycles(
                ACTOR_ID, PROPERTY_ID, monthKey(nextMonth), 0, 20);

        assertThat(result.items())
                .as("generated ahead of time already, so nothing is pending for it")
                .isEmpty();
    }

    /**
     * A tenancy that has fallen behind still owes next month's cycle — and the
     * date shown under next month is next month's, not the late one from this
     * month that it has not caught up on yet.
     */
    @Test
    void nextMonthShowsNextMonthsDateEvenForATenancyThatIsBehind() {
        java.time.YearMonth thisMonth = java.time.YearMonth.now(IST);
        java.time.YearMonth nextMonth = thisMonth.plusMonths(1);

        when(billingCycleRepository.findLatestRentCycles(eq(PROPERTY_ID), any()))
                .thenReturn(List.of(rentCycleStarting(thisMonth.minusMonths(1).atDay(3), 3)));
        when(tenancyModule.findActiveByPropertyId(PROPERTY_ID)).thenReturn(List.of(tenancyAnchoredOnTheThird()));
        when(propertyModule.findRoomsForDisplay(eq(PROPERTY_ID), any())).thenReturn(java.util.Map.of());

        var result = billingCycleService.listUpcomingPropertyCycles(
                ACTOR_ID, PROPERTY_ID, monthKey(nextMonth), 0, 20);

        assertThat(result.items()).hasSize(1);
        assertThat(result.items().get(0).nextCycleStartDate()).isEqualTo(nextMonth.atDay(3));
    }

    /**
     * The generator skips a cycle that would open after a tenant on notice has
     * left. Listing it here promised a bill nobody was going to send.
     */
    @Test
    void aTenantLeavingBeforeNextMonthsCycleIsNotListed() {
        java.time.YearMonth thisMonth = java.time.YearMonth.now(IST);
        java.time.YearMonth nextMonth = thisMonth.plusMonths(1);

        when(billingCycleRepository.findLatestRentCycles(eq(PROPERTY_ID), any()))
                .thenReturn(List.of(rentCycleStarting(thisMonth.atDay(3), 4)));
        when(tenancyModule.findActiveByPropertyId(PROPERTY_ID)).thenReturn(List.of(
                onNoticeLeaving(tenancyAnchoredOnTheThird(), nextMonth.atDay(1))));

        var result = billingCycleService.listUpcomingPropertyCycles(
                ACTOR_ID, PROPERTY_ID, monthKey(nextMonth), 0, 20);

        assertThat(result.items()).isEmpty();
    }

    /** Leaving AFTER the cycle opens still owes it: the gate is on the start, not the end. */
    @Test
    void aTenantLeavingAfterNextMonthsCycleOpensIsStillListed() {
        java.time.YearMonth thisMonth = java.time.YearMonth.now(IST);
        java.time.YearMonth nextMonth = thisMonth.plusMonths(1);

        when(billingCycleRepository.findLatestRentCycles(eq(PROPERTY_ID), any()))
                .thenReturn(List.of(rentCycleStarting(thisMonth.atDay(3), 4)));
        when(tenancyModule.findActiveByPropertyId(PROPERTY_ID)).thenReturn(List.of(
                onNoticeLeaving(tenancyAnchoredOnTheThird(), nextMonth.atDay(20))));
        when(propertyModule.findRoomsForDisplay(eq(PROPERTY_ID), any())).thenReturn(java.util.Map.of());

        var result = billingCycleService.listUpcomingPropertyCycles(
                ACTOR_ID, PROPERTY_ID, monthKey(nextMonth), 0, 20);

        assertThat(result.items()).hasSize(1);
    }

    @Test
    void aClosedMonthHasNothingUpcoming() {
        java.time.YearMonth lastMonth = java.time.YearMonth.now(IST).minusMonths(1);

        var result = billingCycleService.listUpcomingPropertyCycles(
                ACTOR_ID, PROPERTY_ID, monthKey(lastMonth), 0, 20);

        assertThat(result.items()).isEmpty();
        verifyNoInteractions(billingCycleRepository);
    }

    private static BillingCycle monthlyCycleDue(LocalDate dueDate) {
        return BillingCycle.create(
                TENANCY_ID,
                "TEN-2026-000001",
                TENANT_ID,
                "Test Tenant",
                PROPERTY_ID,
                ROOM_ID,
                TenancyBillingType.MONTHLY,
                1,
                LocalDate.of(2026, 6, 1),
                LocalDate.of(2026, 6, 30),
                dueDate,
                BillingCollectionTiming.CYCLE_START,
                3);
    }

    /**
     * A cycle whose window has opened, reached the way production does: created
     * upcoming, then activated with the rate in force at that moment.
     */
    private static BillingCycle monthlyLiveCycleDue(LocalDate dueDate, long lateFeePerDayPaise) {
        BillingCycle cycle = BillingCycle.createUpcoming(
                TENANCY_ID,
                "BIL-2026-000001",
                TENANT_ID,
                "Test Tenant",
                PROPERTY_ID,
                ROOM_ID,
                TenancyBillingType.MONTHLY,
                1,
                LocalDate.of(2026, 6, 1),
                LocalDate.of(2026, 6, 30),
                dueDate,
                BillingCollectionTiming.CYCLE_START,
                3);
        cycle.activate(lateFeePerDayPaise);
        return cycle;
    }

    /** The next cycle, generated ahead of its window and still editable. */
    private static BillingCycle monthlyUpcomingCycle() {
        return BillingCycle.createUpcoming(
                TENANCY_ID,
                "BIL-2026-000002",
                TENANT_ID,
                "Test Tenant",
                PROPERTY_ID,
                ROOM_ID,
                TenancyBillingType.MONTHLY,
                2,
                LocalDate.of(2026, 7, 1),
                LocalDate.of(2026, 7, 31),
                LocalDate.of(2026, 7, 4),
                BillingCollectionTiming.CYCLE_START,
                3);
    }

    /** The mocks createFirstCycle needs, shared by the tests that only assert status. */
    /**
     * A daily guest stay, end to end. This is the shape that broke twice in a
     * row and that no test covered: the cycle is born UNPAID rather than
     * UPCOMING, and it carries no tenant user at all.
     *
     * <p>The first failure was onboarding trying to ACTIVATE a cycle that was
     * already payable ("Only an upcoming billing cycle can be activated"). The
     * second was the DAILY_STAY line refusing to exist without a tenant user
     * ("Billing line tenancy identifiers are required") — the column had been
     * made nullable but the domain invariant still demanded one.
     */
    @Test
    void createFirstCycleForAGuestStayNeedsNoAccountAndOpensPayable() {
        TenancyResponse stay = dailyGuestTenancy();
        when(referenceCodeGenerator.nextCode("BIL")).thenReturn("BIL-2026-000009");
        when(tenancyModule.findById(TENANCY_ID)).thenReturn(Optional.of(stay));
        when(billingCycleRepository.existsByTenancyIdAndCycleNumber(TENANCY_ID, 1)).thenReturn(false);
        // Only for naming the room on the response. Note what is NOT stubbed:
        // no billing policy, because a daily cycle has no grace days or late-fee
        // rate to read, and no account lookup.
        when(propertyModule.getActiveRoom(PROPERTY_ID, ROOM_ID)).thenReturn(room());
        when(billingCycleRepository.save(any(BillingCycle.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(billingCycleRepository.saveAndFlush(any(BillingCycle.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(lineItemRepository.save(any(BillingCycleLineItem.class))).thenAnswer(invocation -> {
            BillingCycleLineItem lineItem = invocation.getArgument(0);
            savedLineItems.add(lineItem);
            return lineItem;
        });
        when(lineItemRepository.findPendingByTenancyIdBefore(eq(TENANCY_ID), any(), any())).thenReturn(List.of());
        when(lineItemRepository.findByBillingCycleId(any())).thenAnswer(invocation -> lineItemsFor(invocation.getArgument(0)));

        BillingCycleResponse response = billingCycleService.createFirstCycle(ACTOR_ID, TENANCY_ID);

        // Payable from the moment it exists. A daily stay is billed for the
        // whole stay at once, so there is no editable window to open.
        assertThat(response.status()).isEqualTo(BillingCycleStatus.UNPAID);
        assertThat(response.tenantUserId()).isNull();
        // The name came off the tenancy, not from an account lookup — which is
        // why authModule is never touched on this path.
        assertThat(response.tenantNameSnapshot()).isEqualTo("Ravi Menon");
        // Three nights: 1 June to 3 June inclusive.
        assertThat(response.totalAmountPaise()).isEqualTo(3_000_00);
        assertThat(response.lineItems())
                .extracting(lineItem -> lineItem.type())
                .containsExactly(BillingCycleLineItemType.DAILY_STAY);

        verify(tenancyModule).markBillingStarted(TENANCY_ID);
        verify(eventPublisher).publishEvent(any(BillingCycleGeneratedEvent.class));
        verifyNoInteractions(authModule);
    }

    private static TenancyResponse dailyGuestTenancy() {
        TenancyResponse base = monthlyTenancy();
        return new TenancyResponse(
                base.id(), base.referenceCode(),
                // No account: the whole point of a guest stay.
                null,
                "Ravi Menon", "+919007433360", false, false,
                base.propertyId(), base.roomId(), base.createdByUserId(),
                TenancyBillingType.DAILY,
                null, null, 1_000_00L,
                LocalDate.of(2026, 6, 1), LocalDate.of(2026, 6, 3), null,
                base.status(), base.createdAt(), base.billingStarted(), base.tosAccepted(),
                base.fixedTerm(), base.agreementValidityMonths(), base.agreementEndDate(),
                base.earlyExitRule(), base.idCheckConfirmed(), base.idCheckedAt(),
                true, null, "12 Nandidurga Road, Bengaluru 560046", 29, Gender.MALE);
    }

    private void stubFirstCycleCreation(TenancyResponse tenancy) {
        when(referenceCodeGenerator.nextCode("BIL")).thenReturn("BIL-2026-000001");
        when(tenancyModule.findById(TENANCY_ID)).thenReturn(Optional.of(tenancy));
        when(billingCycleRepository.existsByTenancyIdAndCycleNumber(TENANCY_ID, 1)).thenReturn(false);
        when(authModule.findById(TENANT_ID)).thenReturn(Optional.of(tenantSummary()));
        when(propertyModule.getBillingPolicy(PROPERTY_ID)).thenReturn(billingPolicy(3, 100_00L));
        when(propertyModule.getActiveRoom(PROPERTY_ID, ROOM_ID)).thenReturn(room());
        when(billingCycleRepository.save(any(BillingCycle.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(billingCycleRepository.saveAndFlush(any(BillingCycle.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(lineItemRepository.save(any(BillingCycleLineItem.class))).thenAnswer(invocation -> {
            BillingCycleLineItem lineItem = invocation.getArgument(0);
            savedLineItems.add(lineItem);
            return lineItem;
        });
        when(lineItemRepository.findPendingByTenancyIdBefore(eq(TENANCY_ID), any(), any())).thenReturn(List.of());
        when(lineItemRepository.findByBillingCycleId(any())).thenAnswer(invocation -> lineItemsFor(invocation.getArgument(0)));
    }

    /** Same tenancy, but starting well after today so its cycle is not yet due. */
    private static TenancyResponse monthlyTenancyStartingOn(LocalDate startDate) {
        TenancyResponse base = monthlyTenancy();
        return new TenancyResponse(
                base.id(), base.referenceCode(), base.userId(), base.tenantName(), base.tenantPhone(),
                base.tenantPhoneVerified(), base.tenantProfileCompleted(), base.propertyId(), base.roomId(),
                base.createdByUserId(), base.billingType(), base.rentAmountPaise(), base.depositAmountPaise(),
                base.dailyRatePaise(), startDate, base.plannedEndDate(), base.endDate(), base.status(),
                base.createdAt(), base.billingStarted(), base.tosAccepted(), base.fixedTerm(), base.agreementValidityMonths(),
                base.agreementEndDate(), base.earlyExitRule(), base.idCheckConfirmed(), base.idCheckedAt(),
                base.guestStay(), base.guestEmail(), base.guestAddress(), base.guestAge(), base.guestGender());
    }

    private static TenancyResponse monthlyTenancy() {
        return new TenancyResponse(
                TENANCY_ID,
                "TEN-2026-000001",
                TENANT_ID,
                "Test Tenant",
                "+911234567890",
                true,
                true,
                PROPERTY_ID,
                ROOM_ID,
                ACTOR_ID,
                TenancyBillingType.MONTHLY,
                12_000_00L,
                10_000_00L,
                null,
                LocalDate.of(2026, 6, 1),
                null,
                null,
                TenancyStatus.ACTIVE,
                null,
                false,
                true,
                false,
                null,
                null,
                null,
                null,
                null,
                // Not a guest stay: this fixture is an account-backed monthly tenancy.
                false,
                null,
                null,
                null,
                null);
    }

    private static UserSummaryResponse tenantSummary() {
        return new UserSummaryResponse(
                TENANT_ID,
                "+919007433360",
                "tenant@example.com",
                "Test Tenant",
                null,
                UserRole.USER,
                true,
                true,
                true,
                true,
                true);
    }

    private static PropertyBillingPolicyResponse billingPolicy(int rentGraceDays, Long lateFeePerDayPaise) {
        return new PropertyBillingPolicyResponse(
                BillingCollectionTiming.CYCLE_START,
                rentGraceDays,
                lateFeePerDayPaise);
    }

    private static RoomResponse room() {
        return new RoomResponse(
                ROOM_ID,
                PROPERTY_ID,
                "101",
                "1",
                1,
                0,
                0,
                1,
                RoomType.SINGLE,
                RoomConditioning.NON_AC,
                12_000_00L,
                null,
                Set.of(),
                Set.of(),
                RoomStatus.VACANT,
                true,
                null,
                null,
                null,
                null,
                null,
                null, 0L);
    }

    /**
     * The in-app receipt's letterhead contact (user, 2026-11-27): the same
     * owner phone and verified email the PDF prints, for the tenant too.
     */
    @Test
    void receiptContactIsTheOwnersPhoneAndVerifiedEmailForTheTenant() {
        UUID ownerId = UUID.randomUUID();
        BillingCycle cycle = monthlyUpcomingCycle();
        PropertyResponse property = ownedProperty(ownerId);
        when(billingCycleRepository.findByIdForTenant(cycle.getId(), TENANT_ID)).thenReturn(Optional.of(cycle));
        when(propertyModule.getActiveProperty(cycle.getPropertyId())).thenReturn(property);
        when(authModule.findById(ownerId)).thenReturn(Optional.of(new UserSummaryResponse(
                ownerId, "+919876543210", "owner@example.com", "Owner", null, UserRole.USER,
                false, true, true, true, true)));

        BillReceiptContactResponse contact = billingCycleService.receiptContact(TENANT_ID, cycle.getId());

        assertThat(contact.phone()).isEqualTo("+919876543210");
        assertThat(contact.email()).isEqualTo("owner@example.com");
    }

    @Test
    void receiptContactLeavesOutAnUnverifiedEmail() {
        UUID ownerId = UUID.randomUUID();
        BillingCycle cycle = monthlyUpcomingCycle();
        PropertyResponse property = ownedProperty(ownerId);
        when(billingCycleRepository.findByIdForTenant(cycle.getId(), TENANT_ID)).thenReturn(Optional.of(cycle));
        when(propertyModule.getActiveProperty(cycle.getPropertyId())).thenReturn(property);
        when(authModule.findById(ownerId)).thenReturn(Optional.of(new UserSummaryResponse(
                ownerId, "+919876543210", "owner@example.com", "Owner", null, UserRole.USER,
                // activeTenant, active, phoneVerified, emailVerified, profileCompleted
                false, true, true, false, true)));

        BillReceiptContactResponse contact = billingCycleService.receiptContact(TENANT_ID, cycle.getId());

        assertThat(contact.phone()).isEqualTo("+919876543210");
        assertThat(contact.email()).isNull();
    }

    /** A property with only what a receipt's letterhead reads: its owner. */
    private static PropertyResponse ownedProperty(UUID ownerId) {
        return new PropertyResponse(
                PROPERTY_ID, "PRP-2026-000001", ownerId, "Sky Luxury PG",
                null, null, null, null, null, null, null,
                null, null, null, false, java.util.Set.of(), false, null,
                java.util.Set.of(), java.util.Set.of(), java.util.Set.of(),
                null, null, null, null, 0, 0L, null, 0, null, null, false, true, 0L);
    }
}
