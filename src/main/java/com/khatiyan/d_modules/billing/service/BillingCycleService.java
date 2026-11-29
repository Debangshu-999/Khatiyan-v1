package com.khatiyan.d_modules.billing.service;

import com.khatiyan.c_shared.time.AppTime;
import org.springframework.beans.factory.annotation.Autowired;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.HashMap;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.khatiyan.c_shared.concurrency.VersionGuard;
import com.khatiyan.a_auth.AuthModule;
import com.khatiyan.a_auth.api.dto.UserSummaryResponse;
import com.khatiyan.c_shared.api.PageResponse;
import com.khatiyan.c_shared.billing.BillingCollectionTiming;
import com.khatiyan.d_modules.billing.api.dto.BillReceiptContactResponse;
import com.khatiyan.d_modules.billing.api.dto.CancelOneOffBillRequest;
import com.khatiyan.d_modules.billing.api.dto.CreateOneOffBillRequest;
import com.khatiyan.c_shared.exception.NotFoundException;
import com.khatiyan.c_shared.concurrency.RecordByRecord;
import com.khatiyan.c_shared.exception.ValidationException;
import com.khatiyan.c_shared.reference.ReferenceCodeGenerator;
import com.khatiyan.d_modules.billing.api.dto.BillingCycleLineItemResponse;
import com.khatiyan.d_modules.billing.api.dto.BillingCycleResponse;
import com.khatiyan.d_modules.billing.api.dto.BillingDashboardMonths;
import com.khatiyan.d_modules.billing.api.dto.BillingDashboardSummary;
import com.khatiyan.d_modules.billing.api.dto.BillingMonthSummary;
import com.khatiyan.d_modules.billing.api.dto.ManualPaymentResponse;
import com.khatiyan.d_modules.billing.api.dto.RecordManualPaymentRequest;
import com.khatiyan.d_modules.billing.api.dto.UpcomingBillingCycleResponse;
import com.khatiyan.d_modules.billing.event.BillingCycleCancelledEvent;
import com.khatiyan.d_modules.billing.event.BillingCycleGeneratedEvent;
import com.khatiyan.d_modules.billing.event.BillingCyclePaidManuallyEvent;
import com.khatiyan.d_modules.billing.event.BillingLateFeeAppliedEvent;
import com.khatiyan.d_modules.billing.model.BillingCycle;
import com.khatiyan.d_modules.billing.model.BillingCycleCategory;
import com.khatiyan.d_modules.billing.model.BillingCycleLineItem;
import com.khatiyan.d_modules.billing.model.BillingCycleLineItemStatus;
import com.khatiyan.d_modules.billing.model.BillingCycleLineItemType;
import com.khatiyan.d_modules.billing.model.BillingCycleStatus;
import com.khatiyan.d_modules.billing.model.BillingLineSettlementAction;
import com.khatiyan.d_modules.billing.model.BillingManualPayment;
import com.khatiyan.d_modules.billing.model.BillingMonthlyReport;
import com.khatiyan.d_modules.billing.repository.BillingCycleLineItemRepository;
import com.khatiyan.d_modules.billing.repository.BillingCycleRepository;
import com.khatiyan.d_modules.billing.repository.BillingManualPaymentRepository;
import com.khatiyan.d_modules.billing.repository.BillingMonthlyReportRepository;
import com.khatiyan.d_modules.property.PropertyModule;
import com.khatiyan.d_modules.property.api.dto.PropertyBillingPolicyResponse;
import com.khatiyan.d_modules.property.api.dto.PropertyResponse;
import com.khatiyan.d_modules.property.api.dto.RoomResponse;
import com.khatiyan.d_modules.tenancy.TenancyModule;
import com.khatiyan.d_modules.tenancy.api.dto.TenancyResponse;
import com.khatiyan.d_modules.tenancy.model.TenancyBillingType;
import com.khatiyan.d_modules.tenancy.model.TenancyStatus;

import lombok.extern.slf4j.Slf4j;

/**
 * Manages live billing cycles before payment succeeds.
 *
 * <p>
 * A billing cycle is the editable payable workspace. For now, payment success
 * marks the cycle itself as paid; a separate receipt/snapshot can be added
 * later
 * when the payments module is built.
 */
@Slf4j
@Service
public class BillingCycleService {

    /** The app's clock (user, 2026-11-23): India time until Spring injects the bean, settable in tests. */
    private Clock clock = AppTime.systemClock();

    @Autowired
    void setClock(Clock clock) {
        this.clock = clock;
    }


    private final BillingCycleRepository billingCycleRepository;
    private final BillingCycleLineItemRepository lineItemRepository;
    private final BillingManualPaymentRepository manualPaymentRepository;
    private final BillingMonthlyReportRepository monthlyReportRepository;
    private final TenancyModule tenancyModule;
    private final PropertyModule propertyModule;
    private final BillingAccessPolicy billingAccessPolicy;
    private final AuthModule authModule;
    private final BillReceiptPdfService receiptPdfService;
    private final DepositManagerService depositManagerService;
    private final ApplicationEventPublisher eventPublisher;
    private final ReferenceCodeGenerator referenceCodeGenerator;

    /**
     * How far ahead the next cycle is created. This is the owner's window to add
     * charges: once the cycle's payment window opens it is frozen, so anything
     * later belongs to the cycle after it.
     */
    private final int upcomingCycleLeadDays;

    /**
     * The scheduled jobs below work one bill at a time (2026-09-28). A person
     * editing a bill while a job touches it costs that one bill until the next
     * run, never the whole batch.
     */
    private final RecordByRecord recordByRecord;

    public BillingCycleService(
            BillingCycleRepository billingCycleRepository,
            BillingCycleLineItemRepository lineItemRepository,
            BillingManualPaymentRepository manualPaymentRepository,
            BillingMonthlyReportRepository monthlyReportRepository,
            TenancyModule tenancyModule,
            PropertyModule propertyModule,
            BillingAccessPolicy billingAccessPolicy,
            AuthModule authModule,
            BillReceiptPdfService receiptPdfService,
            DepositManagerService depositManagerService,
            ApplicationEventPublisher eventPublisher,
            ReferenceCodeGenerator referenceCodeGenerator,
            RecordByRecord recordByRecord,
            @org.springframework.beans.factory.annotation.Value(
                    "${app.billing.upcoming-cycle-lead-days:10}") int upcomingCycleLeadDays) {
        this.upcomingCycleLeadDays = upcomingCycleLeadDays;
        this.recordByRecord = recordByRecord;
        this.billingCycleRepository = billingCycleRepository;
        this.lineItemRepository = lineItemRepository;
        this.manualPaymentRepository = manualPaymentRepository;
        this.monthlyReportRepository = monthlyReportRepository;
        this.tenancyModule = tenancyModule;
        this.propertyModule = propertyModule;
        this.billingAccessPolicy = billingAccessPolicy;
        this.authModule = authModule;
        this.receiptPdfService = receiptPdfService;
        this.depositManagerService = depositManagerService;
        this.eventPublisher = eventPublisher;
        this.referenceCodeGenerator = referenceCodeGenerator;
    }

    /**
     * Creates the first billing cycle for a tenancy.
     */
    @Transactional
    public BillingCycleResponse createFirstCycle(UUID actorUserId, UUID tenancyId) {
        Instant generationCutoff = Instant.now(clock);
        TenancyResponse tenancy = getTenancy(tenancyId);
        billingAccessPolicy.ensureCanManageBilling(actorUserId, tenancy.propertyId());

        if (billingCycleRepository.existsByTenancyIdAndCycleNumber(tenancyId, 1)) {
            throw new ValidationException("First billing cycle already exists");
        }

        BillingCycle cycle = createCycleEntity(tenancy, tenantNameFor(tenancy), 1, tenancy.startDate());
        BillingCycle savedCycle = billingCycleRepository.save(cycle);

        createBaseLineItems(savedCycle, tenancy);
        attachPendingLineItems(savedCycle, generationCutoff);
        calculateCycle(savedCycle);

        // Open it here when its period has already started, instead of leaving
        // it UPCOMING until the 00:18 IST activation job. A tenancy onboarded at
        // 3pm used to show an unpayable "upcoming" bill for the rest of the day
        // and only became payable overnight — or, as it turned out, whenever the
        // backend next restarted and ran the catch-up.
        //
        // Done BEFORE the flush and the event, so the row is persisted UNPAID and
        // listeners are not told about a cycle in a state it was never really in.
        // A future-dated start stays UPCOMING and is opened by the nightly job,
        // which is the case that job still exists for.
        //
        // Only an UPCOMING cycle is activated. A daily stay is billed for the
        // whole stay at once and so is born UNPAID with no editable window —
        // there is nothing to open, and asking it to activate threw "Only an
        // upcoming billing cycle can be activated" on every daily onboarding.
        if (savedCycle.isUpcoming()
                && !savedCycle.getPeriodStartDate().isAfter(LocalDate.now(clock.withZone(DASHBOARD_ZONE)))) {
            savedCycle.activate(lateFeePerDayPaise(savedCycle.getPropertyId()));
        }

        lineItemRepository.flush();
        billingCycleRepository.saveAndFlush(savedCycle);

        tenancyModule.markBillingStarted(tenancyId);
        publishBillingCycleGenerated(savedCycle);
        startCarriedOverStay(actorUserId, tenancy);

        log.info(
                "Billing cycle created billingCycleId={} tenancyId={} actorUserId={} cycleNumber={}",
                savedCycle.getId(),
                tenancyId,
                actorUserId,
                savedCycle.getCycleNumber());

        return toResponse(savedCycle);
    }

    /**
     * What a stay carried over from before Khatiyan brings with it, set up as
     * its billing starts (existing-tenant onboarding, 2026-10-28): the deposit
     * already held opens in the ledger, and what was owed at the switch is
     * raised as an opening one-off bill. Nothing on any other stay.
     */
    private void startCarriedOverStay(UUID actorUserId, TenancyResponse tenancy) {
        if (!tenancy.transitioned()) {
            return;
        }
        depositManagerService.openCarriedOver(tenancy, actorUserId);
        Long dues = tenancy.openingDuesPaise();
        if (dues != null && dues > 0) {
            String note = tenancy.openingDuesNote();
            createOneOffBill(actorUserId, tenancy.id(), new CreateOneOffBillRequest(
                    note == null || note.isBlank() ? OPENING_DUES_REASON : note.strip(),
                    dues));
        }
    }

    /** The opening one-off bill's line when the owner gave no reason for the dues. */
    static final String OPENING_DUES_REASON = "Dues before Khatiyan";

    /**
     * Lists tenant billing cycles for self-view.
     */
    @Transactional(readOnly = true)
    public List<BillingCycleResponse> listMyCycles(UUID tenantUserId) {
        return toResponses(billingCycleRepository.findByTenantUserId(tenantUserId));
    }

    private static final ZoneId DASHBOARD_ZONE = ZoneId.of("Asia/Kolkata");

    /**
     * Property-scoped billing rollup for the owner action center.
     *
     * <p>"This month" uses the current IST calendar month; "today" uses the
     * current IST date. Billed counts cycles whose period starts in the month;
     * collected/payments-today count cycles marked PAID with a payment instant
     * in the window.
     */
    @Transactional(readOnly = true)
    public BillingDashboardSummary getPropertyBillingSummary(UUID actorUserId, UUID propertyId) {
        billingAccessPolicy.ensureCanViewBilling(actorUserId, propertyId);
        return getPropertyBillingSummaryForDashboard(propertyId);
    }

    /**
     * The same rollup with NO billing check, for the owner dashboard.
     *
     * <p>
     * The dashboard shows collection and billing figures to every manager and
     * gates only the button into Billing, so it authorizes the actor for the
     * dashboard itself and then reads this. Never call it from a billing
     * endpoint.
     */
    @Transactional(readOnly = true)
    public BillingDashboardSummary getPropertyBillingSummaryForDashboard(UUID propertyId) {
        LocalDate today = LocalDate.now(clock.withZone(DASHBOARD_ZONE));
        LocalDate monthStart = today.withDayOfMonth(1);
        LocalDate nextMonthStart = monthStart.plusMonths(1);

        Instant monthStartInstant = monthStart.atStartOfDay(DASHBOARD_ZONE).toInstant();
        Instant nextMonthStartInstant = nextMonthStart.atStartOfDay(DASHBOARD_ZONE).toInstant();
        Instant todayStartInstant = today.atStartOfDay(DASHBOARD_ZONE).toInstant();
        Instant tomorrowStartInstant = today.plusDays(1).atStartOfDay(DASHBOARD_ZONE).toInstant();

        long billed = billingCycleRepository.sumTotalForPropertyByPeriodStartBetween(
                propertyId, monthStart, nextMonthStart);
        long collected = billingCycleRepository.sumTotalForPropertyByStatusAndPaidAtBetween(
                propertyId, BillingCycleStatus.PAID, monthStartInstant, nextMonthStartInstant);
        // CONFIRMATION_PENDING counts as pending. The money has not arrived until
        // the owner says it has, and dropping it here the moment a tenant claims
        // would show the bill as collected on the strength of the claim alone.
        long pending = billingCycleRepository.sumTotalForPropertyByStatusIn(
                propertyId,
                List.of(
                        BillingCycleStatus.UNPAID,
                        BillingCycleStatus.OVERDUE,
                        BillingCycleStatus.CONFIRMATION_PENDING));
        long overdue = billingCycleRepository.sumTotalForPropertyByStatus(
                propertyId, BillingCycleStatus.OVERDUE);
        long overdueCount = billingCycleRepository.countForPropertyByStatus(
                propertyId, BillingCycleStatus.OVERDUE);
        long paymentsMadeToday = billingCycleRepository.countForPropertyByStatusAndPaidAtBetween(
                propertyId, BillingCycleStatus.PAID, todayStartInstant, tomorrowStartInstant);
        long paymentsMadeTodayPaise = billingCycleRepository.sumTotalForPropertyByStatusAndPaidAtBetween(
                propertyId, BillingCycleStatus.PAID, todayStartInstant, tomorrowStartInstant);
        // A bill awaiting payment confirmation is still a live bill — leaving it
        // out made the active count drop as soon as a tenant claimed.
        long activeCycleCount = billingCycleRepository.countForPropertyByStatusIn(
                propertyId,
                List.of(
                        BillingCycleStatus.UNPAID,
                        BillingCycleStatus.OVERDUE,
                        BillingCycleStatus.CONFIRMATION_PENDING,
                        BillingCycleStatus.PAID));
        long paidCycleCount = billingCycleRepository.countForPropertyByStatus(propertyId, BillingCycleStatus.PAID);
        long manuallyPaidCycleCount = manualPaymentRepository.countDistinctPaidCyclesByPropertyId(propertyId);
        long unpaidCycleCount = billingCycleRepository.countForPropertyByStatus(propertyId, BillingCycleStatus.UNPAID);
        long totalCollectedPaise = billingCycleRepository.sumTotalForPropertyByStatus(
                propertyId, BillingCycleStatus.PAID);
        long manuallyCollectedPaise = manualPaymentRepository.sumAmountByPropertyId(propertyId);
        long totalDiscountPaise = billingCycleRepository.sumDiscountForProperty(propertyId);

        return new BillingDashboardSummary(
                billed,
                collected,
                pending,
                overdue,
                overdueCount,
                paymentsMadeToday,
                paymentsMadeTodayPaise,
                activeCycleCount,
                paidCycleCount,
                manuallyPaidCycleCount,
                unpaidCycleCount,
                totalCollectedPaise,
                manuallyCollectedPaise,
                totalDiscountPaise,
                oldestOverdueMonth(propertyId));
    }

    /** The yyyy-MM Billing files the oldest overdue bill under, or null. */
    private String oldestOverdueMonth(UUID propertyId) {
        LocalDate start = billingCycleRepository.findEarliestPeriodStartForPropertyByStatus(
                propertyId, BillingCycleStatus.OVERDUE);
        return start == null ? null : YearMonth.from(start).toString();
    }

    /**
     * Month-scoped billing summary for the owner billing screen (active tab).
     * Covers all property cycles whose period starts in the selected IST month.
     */
    @Transactional(readOnly = true)
    public BillingMonthSummary getPropertyMonthSummary(UUID actorUserId, UUID propertyId, String month) {
        billingAccessPolicy.ensureCanViewBilling(actorUserId, propertyId);
        return getPropertyMonthSummaryForDashboard(propertyId, month);
    }

    /** The month rollup with NO billing check — dashboard and P&amp;L only. */
    @Transactional(readOnly = true)
    public BillingMonthSummary getPropertyMonthSummaryForDashboard(UUID propertyId, String month) {
        LocalDate parsed = parseMonthStart(month);
        LocalDate monthStart = parsed != null ? parsed : LocalDate.now(clock.withZone(DASHBOARD_ZONE)).withDayOfMonth(1);
        LocalDate nextMonth = monthStart.plusMonths(1);
        Instant fromInstant = monthStart.atStartOfDay(DASHBOARD_ZONE).toInstant();
        Instant toInstant = nextMonth.atStartOfDay(DASHBOARD_ZONE).toInstant();

        List<BillingCycle> cycles = cyclesForReportMonth(propertyId, monthStart);

        long activeCount = cycles.stream().filter(BillingCycle::countsAsBilled).count();
        long overdueCount = cycles.stream().filter(c -> c.getStatus() == BillingCycleStatus.OVERDUE).count();
        long overduePaise = cycles.stream()
                .filter(c -> c.getStatus() == BillingCycleStatus.OVERDUE)
                .mapToLong(BillingCycle::getTotalAmountPaise).sum();
        long paidCount = cycles.stream().filter(BillingCycle::isPaid).count();
        long unpaidCount = cycles.stream().filter(c -> c.getStatus() == BillingCycleStatus.UNPAID).count();
        long billedPaise = cycles.stream().filter(BillingCycle::countsAsBilled)
                .mapToLong(BillingCycle::getTotalAmountPaise).sum();
        long collectedPaise = cycles.stream().filter(BillingCycle::isPaid)
                .mapToLong(BillingCycle::getTotalAmountPaise).sum();
        long discountPaise = cycles.stream().filter(BillingCycle::countsAsBilled)
                .mapToLong(BillingCycle::getDiscountAmountPaise).sum();

        // Split by category. For the CURRENT month the rent line gains the
        // still-ungenerated cycles below, so P&L reflects the month rather than
        // whichever cycles a scheduler has happened to materialise so far.
        int rentCycleCount = (int) cycles.stream()
                .filter(c -> c.countsAsBilled() && c.getCategory() == BillingCycleCategory.RENT_CYCLE).count();
        long rentBilledPaise = cycles.stream()
                .filter(c -> c.countsAsBilled() && c.getCategory() == BillingCycleCategory.RENT_CYCLE)
                .mapToLong(BillingCycle::getTotalAmountPaise).sum();
        int oneOffCount = (int) cycles.stream()
                .filter(c -> c.countsAsBilled() && c.getCategory() == BillingCycleCategory.ONE_OFF).count();
        long oneOffBilledPaise = cycles.stream()
                .filter(c -> c.countsAsBilled() && c.getCategory() == BillingCycleCategory.ONE_OFF)
                .mapToLong(BillingCycle::getTotalAmountPaise).sum();

        long manuallyPaidPaise = manualPaymentRepository
                .sumAmountByPropertyAndCollectedBetween(propertyId, fromInstant, toInstant);
        long manuallyPaidCount = manualPaymentRepository
                .countDistinctCyclesByPropertyAndCollectedBetween(propertyId, fromInstant, toInstant);

        // Monthly cycles are generated lazily on each tenancy's anniversary day, so
        // early in the current month few or none exist yet. Project the month
        // proactively from active monthly tenancies that are NOT scheduled to exit
        // this month: the cycle count becomes the number of such tenancies and the
        // billed ("total") figure adds the rent still to be generated. Past months
        // stay purely actual.
        if (monthStart.equals(LocalDate.now(clock.withZone(DASHBOARD_ZONE)).withDayOfMonth(1))) {
            // Whose RENT is already on the books. A one-off bill is not rent, so
            // it must not stand in for the rent cycle here — treating it as one
            // stopped that tenancy's rent from being projected and understated
            // the month.
            Set<UUID> billedTenancyIds = cycles.stream()
                    .filter(cycle -> cycle.countsAsBilled() && cycle.getCategory() == BillingCycleCategory.RENT_CYCLE)
                    .map(BillingCycle::getTenancyId)
                    .collect(Collectors.toSet());
            List<TenancyResponse> monthlyStays = monthlyStays(propertyId);
            List<TenancyResponse> projected = rentToRaise(propertyId, monthStart, billedTenancyIds, monthlyStays);
            List<TenancyResponse> expectedTenancies = monthlyStays.stream()
                    .filter(t -> billedTenancyIds.contains(t.id()) || projected.contains(t))
                    .toList();
            long projectedExtraPaise = projected.stream()
                    .mapToLong(t -> t.rentAmountPaise() == null ? 0L : t.rentAmountPaise())
                    .sum();
            activeCount = expectedTenancies.size();
            billedPaise = billedPaise + projectedExtraPaise;

            // The rent line carries the projection too. Without this, P&L and the
            // "Cycles" snapshot described only the generated cycles while
            // billedPaise beside them described the whole month — so early in the
            // month P&L reported a loss for rent it was going to bill anyway.
            // Whether a scheduler has created the row yet is not a financial fact.
            rentCycleCount = rentCycleCount + projected.size();
            rentBilledPaise = rentBilledPaise + projectedExtraPaise;
        }

        boolean hasData = !cycles.isEmpty() || activeCount > 0;

        return new BillingMonthSummary(
                monthStart.toString().substring(0, 7),
                hasData,
                activeCount,
                overdueCount,
                overduePaise,
                paidCount,
                unpaidCount,
                billedPaise,
                collectedPaise,
                discountPaise,
                manuallyPaidCount,
                manuallyPaidPaise,
                rentCycleCount,
                rentBilledPaise,
                oneOffCount,
                oneOffBilledPaise);
    }

    /**
     * What the owner dashboard needs from last month and this one, as sums.
     *
     * <p>The dashboard used to load every bill the property had ever raised, with
     * its lines, to add up two months of it. On a property three years old that
     * was most of the time Home took to open.
     *
     * <p>No billing check, like the rollup above: the dashboard authorizes the
     * actor for itself. Billed leaves out cancelled bills, as "billed this month"
     * always has.
     *
     * @param monthStart the first day of the current IST month
     */
    @Transactional(readOnly = true)
    public BillingDashboardMonths getPropertyDashboardMonths(UUID propertyId, LocalDate monthStart) {
        LocalDate lastMonthStart = monthStart.minusMonths(1);
        Set<UUID> rentBilled = billingCycleRepository.findRentBilledTenancyIds(propertyId, monthStart, monthStart.plusMonths(1));
        // This month's rent still to be raised, by the summary's own rule (2026-10-18).
        long stillToRaise = monthStart.equals(LocalDate.now(clock.withZone(DASHBOARD_ZONE)).withDayOfMonth(1))
                ? rentToRaise(propertyId, monthStart, rentBilled, monthlyStays(propertyId)).stream()
                        .mapToLong(t -> t.rentAmountPaise() == null ? 0L : t.rentAmountPaise())
                        .sum()
                : 0L;
        return new BillingDashboardMonths(
                rentBilled,
                stillToRaise,
                billingCycleRepository.sumTotalForPropertyByPeriodStartBetween(propertyId, lastMonthStart, monthStart),
                billingCycleRepository.sumTotalForPropertyByStatusAndPaidAtBetween(
                        propertyId,
                        BillingCycleStatus.PAID,
                        lastMonthStart.atStartOfDay(DASHBOARD_ZONE).toInstant(),
                        monthStart.atStartOfDay(DASHBOARD_ZONE).toInstant()));
    }

    /**
     * Lists billing cycles whose period starts in the selected month, for the
     * whole property and independent of tenancy status.
     */
    @Transactional(readOnly = true)
    public List<BillingCycleResponse> listPropertyCycles(
            UUID actorUserId,
            UUID propertyId,
            String query,
            String month) {
        return listPropertyCyclesForSelectedMonth(actorUserId, propertyId, query, month);
    }

    /**
     * The bills paid today, in India's calendar, by the same rule as the Home
     * digest's Payments count (2026-10-18). Any bill, whatever month it is for:
     * a September bill settled today is today's payment.
     */
    @Transactional(readOnly = true)
    public List<BillingCycleResponse> listPropertyCyclesPaidToday(UUID actorUserId, UUID propertyId) {
        billingAccessPolicy.ensureCanViewBilling(actorUserId, propertyId);
        LocalDate today = LocalDate.now(clock.withZone(DASHBOARD_ZONE));
        List<BillingCycle> cycles = billingCycleRepository.findForPropertyByStatusAndPaidAtBetween(
                propertyId,
                BillingCycleStatus.PAID,
                today.atStartOfDay(DASHBOARD_ZONE).toInstant(),
                today.plusDays(1).atStartOfDay(DASHBOARD_ZONE).toInstant());
        return toResponses(cycles, tenancyReferenceCodes(cycles));
    }

    private List<BillingCycleResponse> listPropertyCyclesForSelectedMonth(
            UUID actorUserId,
            UUID propertyId,
            String query,
            String month) {
        billingAccessPolicy.ensureCanViewBilling(actorUserId, propertyId);

        LocalDate parsed = parseMonthStart(month);
        LocalDate monthStart = parsed != null ? parsed : LocalDate.now(clock.withZone(DASHBOARD_ZONE)).withDayOfMonth(1);
        String normalizedQuery = normalize(query);

        List<BillingCycle> cycles = cyclesForReportMonth(propertyId, monthStart);
        Map<UUID, String> tenancyReferenceCodes = tenancyReferenceCodes(cycles);
        Map<UUID, String> tenantPhones = tenantPhones(cycles);
        List<BillingCycle> filteredCycles = cycles.stream()
                .filter(cycle -> matchesCycleSearch(cycle, normalizedQuery, tenancyReferenceCodes, tenantPhones))
                .sorted(Comparator.comparing(BillingCycle::getPeriodStartDate).reversed())
                .toList();

        return toResponses(filteredCycles, tenancyReferenceCodes);
    }

    /**
     * Upcoming cycle dates for a property's active monthly tenancies, soonest
     * first. The next cycle always starts one month after the latest cycle's
     * period start (mirrors {@link #generateDueMonthlyCycles}), so this is a
     * forward-looking schedule derived from existing cycles, not stored rows.
     * Daily tenancies are excluded — their single cycle covers the whole stay.
     */
    @Transactional(readOnly = true)
    public PageResponse<UpcomingBillingCycleResponse> listUpcomingPropertyCycles(
            UUID actorUserId,
            UUID propertyId,
            String month,
            int page,
            int size) {
        billingAccessPolicy.ensureCanViewBilling(actorUserId, propertyId);

        LocalDate currentMonthStart = LocalDate.now(clock.withZone(DASHBOARD_ZONE)).withDayOfMonth(1);
        LocalDate parsedMonth = parseMonthStart(month);
        LocalDate selectedMonthStart = parsedMonth != null ? parsedMonth : currentMonthStart;

        // A past month is closed: everything in it has been generated.
        //
        // A FUTURE month is not empty, though it used to be treated as one.
        // This read "future months aren't selectable" — and then next month
        // became selectable the moment its first bill existed, because cycles
        // are generated ahead of their start. The screen then said "All cycles
        // generated" for a month that had one bill out of twenty.
        if (selectedMonthStart.isBefore(currentMonthStart)) {
            return PageResponse.of(List.of(), page, size);
        }
        boolean futureMonth = selectedMonthStart.isAfter(currentMonthStart);
        YearMonth selectedMonth = YearMonth.from(selectedMonthStart);

        // RENT_CYCLE only. A one-off bill is dated today, so counting it as the
        // tenancy's "latest cycle" put that date inside the current month and
        // silently dropped the tenant from this list — raising a one-off made it
        // look as though their rent cycle had already been generated when it had
        // not. Matches findLatestByTenancyId, which the generator uses.
        //
        // Asked for by stay: the latest rent bill of each live monthly stay. This
        // used to be every bill the property had ever raised, reduced to the same
        // answer in memory. The filter and the merge below stay as a guard, so the
        // rule does not rest on the query alone.
        List<TenancyResponse> monthlyStays = tenancyModule.findActiveByPropertyId(propertyId)
                .stream()
                .filter(tenancy -> tenancy.billingType() == TenancyBillingType.MONTHLY)
                .toList();
        if (monthlyStays.isEmpty()) {
            return PageResponse.of(List.of(), page, size);
        }
        Map<UUID, BillingCycle> latestCycleByTenancyId = billingCycleRepository
                .findLatestRentCycles(propertyId, monthlyStays.stream().map(TenancyResponse::id).toList())
                .stream()
                .filter(cycle -> cycle.getCategory() == BillingCycleCategory.RENT_CYCLE)
                .collect(Collectors.toMap(
                        BillingCycle::getTenancyId,
                        cycle -> cycle,
                        (left, right) -> left.getPeriodStartDate().isAfter(right.getPeriodStartDate()) ? left : right));

        List<TenancyResponse> tenancies = monthlyStays
                .stream()
                .filter(tenancy -> latestCycleByTenancyId.containsKey(tenancy.id()))
                // Once the selected month's cycle exists, the latest cycle sits in
                // that month and its "next" is the month after — not upcoming for
                // this view. Only surface tenancies whose latest cycle is from
                // before it, i.e. whose cycle for the selected month is still to
                // be generated.
                .filter(tenancy -> latestCycleByTenancyId.get(tenancy.id())
                        .getPeriodStartDate().isBefore(selectedMonthStart))
                // The generator's own notice rule: a tenant serving notice is not
                // billed for a cycle that would open after they have left. Listing
                // one here promised a bill that was never going to be made.
                .filter(tenancy -> !skippedPastCheckout(
                        tenancy,
                        upcomingStartFor(tenancy, latestCycleByTenancyId.get(tenancy.id()), futureMonth, selectedMonth)))
                .toList();

        Map<RoomDisplayKey, String> roomNumbers = roomNumbers(
                tenancies.stream().map(tenancy -> latestCycleByTenancyId.get(tenancy.id())).toList());

        List<UpcomingBillingCycleResponse> upcoming = tenancies.stream()
                .map(tenancy -> {
                    BillingCycle latest = latestCycleByTenancyId.get(tenancy.id());
                    return new UpcomingBillingCycleResponse(
                            tenancy.id(),
                            tenancy.referenceCode(),
                            latest.getTenantUserId(),
                            latest.getTenantNameSnapshot(),
                            latest.getRoomId(),
                            roomNumbers.get(new RoomDisplayKey(latest.getPropertyId(), latest.getRoomId())),
                            latest.getCycleNumber(),
                            latest.getPeriodStartDate(),
                            latest.getPeriodEndDate(),
                            latest.getStatus(),
                            latest.getBaseAmountPaise(),
                            upcomingStartFor(tenancy, latest, futureMonth, selectedMonth),
                            tenancy.endDate());
                })
                .sorted(Comparator.comparing(UpcomingBillingCycleResponse::nextCycleStartDate)
                        .thenComparing(item -> item.tenantName() == null ? "" : item.tenantName()))
                .toList();

        return PageResponse.of(upcoming, page, size);
    }

    /**
     * The start date of the cycle this tenancy still owes, as the selected
     * month's view should show it.
     *
     * <p>For the current month it is simply the next one after the latest —
     * which can sit earlier in the month, or even before it for a tenancy whose
     * generation has fallen behind, and that lateness is worth seeing.
     *
     * <p>For a future month it is the cycle IN that month. A tenancy whose
     * September cycle has not been made yet still owes October's, and showing
     * it under October with a September date would be describing the wrong
     * bill.
     *
     * <p>Either way it is the same anchored derivation the generator uses.
     * Chaining off the previous start would predict a date the generator then
     * refuses to produce — the owner would see 28 Mar here and 31 Mar once the
     * cycle actually existed.
     */
    private static LocalDate upcomingStartFor(
            TenancyResponse tenancy, BillingCycle latest, boolean futureMonth, YearMonth selectedMonth) {
        int anchorDay = MonthlyCycleDates.anchorDayOf(tenancy.startDate());
        return futureMonth
                ? MonthlyCycleDates.startIn(selectedMonth, anchorDay)
                : MonthlyCycleDates.nextStartAfter(latest.getPeriodStartDate(), anchorDay);
    }

    private List<TenancyResponse> monthlyStays(UUID propertyId) {
        return tenancyModule.findActiveByPropertyId(propertyId).stream()
                .filter(t -> t.billingType() == TenancyBillingType.MONTHLY)
                // A stay waiting on its agreement holds the bed but bills nothing
                // until it is accepted, and may never be (2026-10-28: its rent was
                // projected as billed for the month). A signed one SCHEDULED for
                // later is counted: it bills once it starts.
                .filter(t -> t.status() != TenancyStatus.PENDING_ACCEPTANCE)
                .toList();
    }

    /**
     * The live monthly stays whose rent bill for this month is still to be
     * raised, and will be (2026-10-18): the next rent bill starts this month,
     * before the stay's checkout. The same rule as the Upcoming cycles screen
     * and the generator. Reading endDate alone projected a fixed term's bill for
     * the day it leaves, which is never raised, and showed it as rent still to
     * come in.
     */
    private List<TenancyResponse> rentToRaise(
            UUID propertyId, LocalDate monthStart, Set<UUID> billedTenancyIds, List<TenancyResponse> monthlyStays) {
        if (monthlyStays.isEmpty()) {
            return List.of();
        }
        LocalDate nextMonth = monthStart.plusMonths(1);
        Map<UUID, BillingCycle> latestRent = billingCycleRepository
                .findLatestRentCycles(propertyId, monthlyStays.stream().map(TenancyResponse::id).toList())
                .stream()
                .filter(cycle -> cycle.getCategory() == BillingCycleCategory.RENT_CYCLE)
                .collect(Collectors.toMap(BillingCycle::getTenancyId, cycle -> cycle,
                        (left, right) -> left.getPeriodStartDate().isAfter(right.getPeriodStartDate()) ? left : right));
        YearMonth month = YearMonth.from(monthStart);
        return monthlyStays.stream()
                .filter(t -> !billedTenancyIds.contains(t.id()))
                .filter(t -> {
                    BillingCycle latest = latestRent.get(t.id());
                    LocalDate nextStart = latest == null ? t.startDate() : upcomingStartFor(t, latest, false, month);
                    return nextStart != null && !nextStart.isBefore(monthStart) && nextStart.isBefore(nextMonth)
                            && !skippedPastCheckout(t, nextStart);
                })
                .toList();
    }

    /**
     * Whether generation will skip this cycle because the tenant has left by
     * then. Mirrors the gate in {@code generateDueMonthlyCycle} exactly — the
     * two disagreeing is how a screen ends up listing bills nobody will send.
     */
    private boolean skippedPastCheckout(TenancyResponse tenancy, LocalDate cycleStart) {
        LocalDate firstUncovered = firstUncoveredDay(tenancy);
        return firstUncovered != null && !cycleStart.isBefore(firstUncovered);
    }

    /**
     * The first day a stay is no longer here, so no bill may start on or after
     * it. For EVERY stay with a checkout date, not only one on notice: a
     * fixed-term stay stays ACTIVE to its end, and gating on notice alone billed
     * one a whole month past its term.
     *
     * <p>A notice's {@code endDate} is the last day it is billed for (a cycle's
     * last day, from {@code periodEndAfterCycles}), so the first day not covered
     * is the day after. A fixed term's or daily stay's {@code plannedEndDate} is
     * the day it leaves. {@code endDate} is read first: a fixed term leaving
     * EARLY carries its early date there, and reading the planned end first
     * would bill it to the original term. Null for an indefinite stay not on
     * notice.
     */
    static LocalDate firstUncoveredDay(TenancyResponse tenancy) {
        if (tenancy.endDate() != null) {
            return tenancy.endDate().plusDays(1);
        }
        return tenancy.plannedEndDate();
    }

    /**
     * Downloads a finalized month-wise billing report.
     */
    @Transactional(readOnly = true)
    public String exportPropertyCyclesCsv(
            UUID actorUserId,
            UUID propertyId,
            String month) {
        // MANAGE, not VIEW: exporting the month's whole ledger is a different
        // act from reading the figures on screen. A view-only manager can see
        // the numbers without being able to take the book away.
        billingAccessPolicy.ensureCanManageBilling(actorUserId, propertyId);

        LocalDate parsedReportMonth = parseMonthStart(month);
        LocalDate reportMonth = parsedReportMonth == null
                ? LocalDate.now(clock.withZone(DASHBOARD_ZONE)).withDayOfMonth(1)
                : parsedReportMonth;

        LocalDate currentMonth = LocalDate.now(clock.withZone(DASHBOARD_ZONE)).withDayOfMonth(1);
        if (!reportMonth.isBefore(currentMonth)) {
            throw new ValidationException("Billing report for this month is not available until the month is finalized");
        }

        return monthlyReportRepository.findByPropertyIdAndReportMonth(propertyId, reportMonth)
                .map(BillingMonthlyReport::getCsvContent)
                .orElseThrow(() -> new NotFoundException("BillingMonthlyReport", reportMonth));
    }

    /**
     * Generates finalized reports for the previous calendar month once the
     * month has closed. Empty months are intentionally not materialized.
     */
    public int generateClosedMonthlyReports(LocalDate today) {
        LocalDate reportMonth = today.minusMonths(1).withDayOfMonth(1);
        LocalDate currentMonth = today.withDayOfMonth(1);
        if (!reportMonth.isBefore(currentMonth)) {
            return 0;
        }

        // One property per transaction, so one property's failure never costs
        // every other property its report.
        int generatedCount = recordByRecord.run(
                "billing-monthly-report", propertyModule.listActiveProperties(), PropertyResponse::id, property -> {
                    if (monthlyReportRepository.existsByPropertyIdAndReportMonth(property.id(), reportMonth)) {
                        return false;
                    }
                    List<BillingCycle> cycles = cyclesForReportMonth(property.id(), reportMonth);
                    if (cycles.isEmpty()) {
                        return false;
                    }
                    monthlyReportRepository.save(buildMonthlyReport(property.id(), reportMonth, cycles));
                    return true;
                });

        log.info("Billing monthly report generation month={} generated={}", reportMonth, generatedCount);
        return generatedCount;
    }

    /**
     * Lists tenant billing cycles for one tenancy owned by the tenant.
     */
    @Transactional(readOnly = true)
    public List<BillingCycleResponse> listMyTenancyCycles(UUID tenantUserId, UUID tenancyId) {
        TenancyResponse tenancy = getTenancy(tenancyId);
        if (!tenancy.userId().equals(tenantUserId)) {
            throw new ValidationException("Tenancy does not belong to current user");
        }

        return toResponses(billingCycleRepository.findByTenancyId(tenancyId));
    }

    /**
     * Lists billing cycles for a managed tenancy.
     */
    @Transactional(readOnly = true)
    public List<BillingCycleResponse> listManagedTenancyCycles(UUID actorUserId, UUID tenancyId) {
        TenancyResponse tenancy = getTenancy(tenancyId);
        billingAccessPolicy.ensureCanViewBilling(actorUserId, tenancy.propertyId());

        return toResponses(billingCycleRepository.findByTenancyId(tenancyId));
    }

    /**
     * Loads the latest cycle for a tenancy after verifying property access.
     */
    @Transactional(readOnly = true)
    public BillingCycleResponse getLatestManagedTenancyCycle(UUID actorUserId, UUID tenancyId) {
        TenancyResponse tenancy = getTenancy(tenancyId);
        billingAccessPolicy.ensureCanViewBilling(actorUserId, tenancy.propertyId());

        BillingCycle cycle = getLatestCycle(tenancyId);
        return toResponse(cycle);
    }

    /**
     * The end date of the cycle {@code extraCycles} after the one starting on
     * {@code currentPeriodStart}.
     *
     * <p>Walks forward one anchored start at a time rather than adding months to
     * the end date, because a cycle end is not a stable thing to do arithmetic
     * on: 27 Mar plus a month is 27 Apr, but the cycle actually starting 31 Mar
     * ends 29 Apr. Only the anchor is stable, so only the anchor is stepped.
     *
     * <p>Used by tenancy to turn a whole-month notice period into a checkout date
     * that lands exactly on a cycle boundary, with no partial cycle to price.
     *
     * @param extraCycles 0 for the current cycle's own end, 1 for the next, …
     */
    @Transactional(readOnly = true)
    public LocalDate periodEndAfterCycles(UUID tenancyId, LocalDate currentPeriodStart, int extraCycles) {
        TenancyResponse tenancy = getTenancy(tenancyId);
        int anchorDay = MonthlyCycleDates.anchorDayOf(tenancy.startDate());

        LocalDate periodStart = currentPeriodStart;
        for (int step = 0; step < Math.max(0, extraCycles); step++) {
            periodStart = MonthlyCycleDates.nextStartAfter(periodStart, anchorDay);
        }

        return MonthlyCycleDates.endOfCycleStartingOn(periodStart, anchorDay);
    }

    /**
     * Loads the latest cycle for tenant self-service flows.
     */
    @Transactional(readOnly = true)
    public BillingCycleResponse getLatestMyCycle(UUID tenantUserId) {
        TenancyResponse tenancy = tenancyModule.findActiveByUserId(tenantUserId)
                .orElseThrow(() -> new NotFoundException("ActiveTenancy", tenantUserId));

        BillingCycle cycle = getLatestCycle(tenancy.id());
        return toResponse(cycle);
    }

    /**
     * Loads the rent cycle containing the supplied calendar date. This is for
     * rules tied to the tenant's present cycle; using the numerically latest
     * cycle is unsafe because billing may already have generated the next one
     * in UPCOMING state.
     */
    @Transactional(readOnly = true)
    public BillingCycleResponse getCurrentMyRentCycle(UUID tenantUserId, LocalDate onDate) {
        TenancyResponse tenancy = tenancyModule.findActiveByUserId(tenantUserId)
                .orElseThrow(() -> new NotFoundException("ActiveTenancy", tenantUserId));

        BillingCycle cycle = billingCycleRepository.findCurrentRentCycle(
                        tenancy.id(), onDate, PageRequest.of(0, 1))
                .stream()
                .findFirst()
                .orElseThrow(() -> new ValidationException(
                        "Requests can be raised once your current billing cycle has started."));
        return toResponse(cycle);
    }

    /**
     * Carries an executed room change onto the rent cycles already generated
     * after the one it was raised against.
     *
     * <p>
     * A room change runs at the end of its cycle, and the next cycle is generated
     * {@code upcomingCycleLeadDays} before it opens. So by the time the move runs,
     * the next bill always exists already, at the old room and the old rent. That
     * used to be refused outright ("cannot execute after the next billing cycle
     * is generated"), which since the UPCOMING lead time meant every approved move
     * failed on its transfer date.
     *
     * <p>
     * An UPCOMING cycle is still the owner's mutable workspace, so it moves to the
     * new room and its system rent line is repriced, keeping any charges already
     * attached. A later cycle that has opened is a bill the tenant may already be
     * paying, and refuses the move instead.
     *
     * <p>Authorization belongs to the caller.
     */
    @Transactional
    public void applyRoomTransferToUpcomingCycles(
            UUID tenancyId,
            UUID raisedAgainstCycleId,
            UUID newRoomId,
            long newRentAmountPaise) {
        BillingCycle raisedAgainst = billingCycleRepository.findById(raisedAgainstCycleId)
                .filter(cycle -> cycle.getTenancyId().equals(tenancyId))
                .orElseThrow(() -> new ValidationException(
                        "The billing cycle this room change was raised against no longer exists"));
        if (raisedAgainst.getCycleNumber() == null) {
            throw new ValidationException("A room change must be raised against a rent cycle");
        }

        List<BillingCycle> later = billingCycleRepository.findRentCyclesAfter(
                tenancyId, raisedAgainst.getCycleNumber());
        for (BillingCycle cycle : later) {
            if (!cycle.isUpcoming()) {
                throw new ValidationException(
                        "The next billing cycle has already opened at the old rent, so this room change cannot run");
            }
        }

        for (BillingCycle cycle : later) {
            cycle.moveUpcomingToRoom(newRoomId);
            for (BillingCycleLineItem rentLine : lineItemRepository.findByBillingCycleIdAndType(
                    cycle.getId(), BillingCycleLineItemType.RENT)) {
                rentLine.replaceSystemRent(newRentAmountPaise);
            }
            lineItemRepository.flush();
            calculateCycle(cycle);
            log.info(
                    "Upcoming billing cycle moved with room change billingCycleId={} tenancyId={} newRoomId={} newRentAmount={}",
                    cycle.getId(),
                    tenancyId,
                    newRoomId,
                    newRentAmountPaise);
        }
    }

    /**
     * Loads one tenant-owned cycle for payment initiation or self-service views.
     */
    @Transactional(readOnly = true)
    public BillingCycleResponse getMyCycle(UUID tenantUserId, UUID billingCycleId) {
        BillingCycle cycle = billingCycleRepository.findByIdForTenant(billingCycleId, tenantUserId)
                .orElseThrow(() -> new NotFoundException("BillingCycle", billingCycleId));

        return toResponse(cycle);
    }

    /**
     * Recalculates a tenant-owned live cycle from its current line items.
     *
     * <p>
     * This is a repair/safety action for manual refresh flows. Paid and
     * cancelled cycles are immutable and are returned without recalculation.
     */
    @Transactional
    public BillingCycleResponse refreshMyCycle(UUID tenantUserId, UUID billingCycleId) {
        BillingCycle cycle = billingCycleRepository.findByIdForTenant(billingCycleId, tenantUserId)
                .orElseThrow(() -> new NotFoundException("BillingCycle", billingCycleId));

        refreshCycleTotalsIfMutable(cycle);

        log.info(
                "Billing cycle manually refreshed billingCycleId={} tenantUserId={} status={}",
                billingCycleId,
                tenantUserId,
                cycle.getStatus());

        return toResponse(cycle);
    }

    /**
     * Recalculates a managed live cycle from its current line items.
     *
     * <p>
     * This is useful when a cycle summary has drifted from its line-item
     * breakdown during testing or admin maintenance.
     */
    @Transactional
    public BillingCycleResponse refreshManagedCycle(UUID actorUserId, UUID billingCycleId) {
        BillingCycle cycle = getManagedCycle(actorUserId, billingCycleId);
        refreshCycleTotalsIfMutable(cycle);

        log.info(
                "Managed billing cycle manually refreshed billingCycleId={} actorUserId={} status={}",
                billingCycleId,
                actorUserId,
                cycle.getStatus());

        return toResponse(cycle);
    }

    /**
     * Marks a live billing cycle as paid after a successful payment confirmation.
     *
     * <p>
     * Until the payments module exists, the dummy frontend calls this directly.
     * Any line settled from deposit is applied to the deposit manager in the same
     * transaction before the cycle is marked paid.
     */
    @Transactional
    public BillingCycleResponse recordPaymentSuccess(UUID actorUserId, UUID billingCycleId, long paidAmountPaise) {
        BillingCycle cycle = getManagedCycle(actorUserId, billingCycleId);
        return recordPaymentSuccessForCycle(actorUserId, cycle, paidAmountPaise);
    }

    /**
     * Tenant self-payment path for their own billing cycle.
     */
    @Transactional
    public BillingCycleResponse recordMyPaymentSuccess(UUID tenantUserId, UUID billingCycleId, long paidAmountPaise) {
        BillingCycle cycle = billingCycleRepository.findByIdForTenant(billingCycleId, tenantUserId)
                .orElseThrow(() -> new NotFoundException("BillingCycle", billingCycleId));

        return recordPaymentSuccessForCycle(tenantUserId, cycle, paidAmountPaise);
    }

    /**
     * Owner/manager records an offline payment (cash, UPI, bank transfer, etc.)
     * for a billing cycle. The payment covers the full cycle total (partial
     * payments are not supported yet); the manual payment is recorded and the
     * cycle is marked paid in the same transaction.
     */
    @Transactional
    public ManualPaymentResponse recordManualPayment(
            UUID actorUserId,
            UUID billingCycleId,
            RecordManualPaymentRequest request) {
        return recordManualPayment(actorUserId, billingCycleId, request, null);
    }

    /**
     * As above, stamping when the tenant confirmed it with their code.
     *
     * <p>Only {@link CashPaymentConfirmationService} passes a time, and only
     * after it has checked and spent the code. Everything else — a confirmed
     * UPI claim, a charge collected at move-out — records without one.
     */
    @Transactional
    public ManualPaymentResponse recordManualPayment(
            UUID actorUserId,
            UUID billingCycleId,
            RecordManualPaymentRequest request,
            Instant tenantConfirmedAt) {
        return recordManualPayment(actorUserId, billingCycleId, request, tenantConfirmedAt, null);
    }

    /**
     * As above, dated when the money actually moved.
     *
     * <p>{@code paidAt} is for a payment confirmed after it was made: a UPI claim
     * the owner verifies later is dated when the TENANT claimed it (owner's
     * rule, 2026-09-27), not when the owner got round to it. Dated at the
     * verification, a tenant who paid on the due date and was verified three
     * days later showed as paid late, with no late fee (the claim froze it), in
     * the payment history and in "When tenants pay". Null means now.
     */
    @Transactional
    public ManualPaymentResponse recordManualPayment(
            UUID actorUserId,
            UUID billingCycleId,
            RecordManualPaymentRequest request,
            Instant tenantConfirmedAt,
            Instant paidAt) {
        BillingCycle cycle = getManagedCycle(actorUserId, billingCycleId);

        if (cycle.isCancelled()) {
            throw new ValidationException("Cancelled billing cycle cannot be paid");
        }
        if (cycle.isPaid()) {
            throw new ValidationException("Billing cycle is already paid");
        }

        Instant now = paidAt != null ? paidAt : Instant.now(clock);
        BillingManualPayment manualPayment = BillingManualPayment.record(
                cycle.getId(),
                cycle.getTenancyId(),
                cycle.getTenantUserId(),
                cycle.getPropertyId(),
                cycle.getTotalAmountPaise(),
                request.method(),
                normalize(request.referenceText()),
                normalizeUrls(request.proofImageUrls()),
                normalize(request.note()),
                actorUserId,
                now);
        if (tenantConfirmedAt != null) {
            manualPayment.confirmByTenant(tenantConfirmedAt);
        }
        BillingManualPayment saved = manualPaymentRepository.save(manualPayment);

        // Reuse the standard paid path: validates amount, opens the first-cycle
        // deposit account, and marks the cycle paid.
        recordPaymentSuccessForCycle(actorUserId, cycle, cycle.getTotalAmountPaise(), now);

        log.info(
                "Manual payment recorded manualPaymentId={} billingCycleId={} actorUserId={} method={}",
                saved.getId(),
                billingCycleId,
                actorUserId,
                saved.getMethod());

        // Published after the cycle is marked paid, so any listener that reads
        // the cycle back sees it settled rather than mid-transition.
        eventPublisher.publishEvent(new BillingCyclePaidManuallyEvent(
                saved.getId(),
                cycle.getId(),
                cycle.getTenancyId(),
                cycle.getTenantUserId(),
                cycle.getPropertyId(),
                cycle.getTenantNameSnapshot(),
                saved.getAmountPaise(),
                saved.getMethod(),
                actorUserId));

        return ManualPaymentResponse.from(saved);
    }

    /**
     * The receipt for one bill, as a PDF.
     *
     * <p>
     * Open to the bill's own tenant as well as to the property's owner and
     * managers. {@link #getViewableCycle} alone is NOT enough: it resolves to
     * {@code ManagerAccessPolicy.levelFor}, which answers NONE for anyone who is
     * neither the owner nor an active manager — a tenant included. This method
     * claimed to serve tenants and returned 403 to every one of them.
     *
     * <p>
     * The tenant lookup comes first and is scoped by {@code tenantUserId}, so it
     * can only ever match the caller's own bill. A miss falls through to the
     * manager gate, which still answers 404 for a cycle that does not exist and
     * 403 for one that belongs to somebody else.
     *
     * <p>
     * The letterhead's contact is the OWNER's — resolved from the property's
     * owner rather than from whoever asked — because a manager pulling a receipt
     * must not put their personal number on the property's paper, and a tenant
     * pulling one has no contact of the owner's to offer.
     */
    @Transactional(readOnly = true)
    public byte[] renderReceiptPdf(UUID actorUserId, UUID billingCycleId) {
        BillingCycle cycle = receiptCycle(actorUserId, billingCycleId);
        PropertyResponse property = propertyModule.getActiveProperty(cycle.getPropertyId());
        UserSummaryResponse owner = propertyOwner(property);

        return receiptPdfService.render(
                toResponse(cycle),
                new BillReceiptPdfService.ReceiptLetterhead(
                        property == null ? null : property.name(),
                        propertyAddress(property),
                        owner == null ? null : owner.phone(),
                        verifiedEmail(owner)));
    }

    /**
     * The receipt letterhead's contact, for the in-app receipt (2026-11-27): the
     * owner's phone and verified email, resolved and gated exactly as the PDF's,
     * so the tenant's copy on screen carries what their download prints.
     */
    @Transactional(readOnly = true)
    public BillReceiptContactResponse receiptContact(UUID actorUserId, UUID billingCycleId) {
        BillingCycle cycle = receiptCycle(actorUserId, billingCycleId);
        UserSummaryResponse owner = propertyOwner(propertyModule.getActiveProperty(cycle.getPropertyId()));
        return new BillReceiptContactResponse(owner == null ? null : owner.phone(), verifiedEmail(owner));
    }

    /** A bill the caller may read a receipt of: their own as tenant, or one whose billing they can view. */
    private BillingCycle receiptCycle(UUID actorUserId, UUID billingCycleId) {
        return billingCycleRepository
                .findByIdForTenant(billingCycleId, actorUserId)
                .orElseGet(() -> getViewableCycle(actorUserId, billingCycleId));
    }

    /** The property's owner, whose contact heads its receipts. */
    private UserSummaryResponse propertyOwner(PropertyResponse property) {
        return property == null ? null : authModule.findById(property.ownerId()).orElse(null);
    }

    /** The property's postal address on one line, as it prints on a letterhead. */
    private static String propertyAddress(PropertyResponse property) {
        if (property == null) {
            return null;
        }
        return Stream.of(property.address(), property.area(), property.city(), property.state(), property.pincode())
                .filter(part -> part != null && !part.isBlank())
                .collect(Collectors.joining(", "));
    }

    /**
     * One bill, for anyone who can view the property's billing. A payment claim
     * opens its bill's receipt from it (user, 2026-11-23): the claim may be for a
     * bill from another month, so the month-scoped list cannot find it.
     */
    @Transactional(readOnly = true)
    public BillingCycleResponse getViewableCycleResponse(UUID actorUserId, UUID billingCycleId) {
        return toResponse(getViewableCycle(actorUserId, billingCycleId));
    }

    /**
     * Lists manual payments recorded against a billing cycle the actor manages.
     */
    @Transactional(readOnly = true)
    public List<ManualPaymentResponse> listManualPayments(UUID actorUserId, UUID billingCycleId) {
        getViewableCycle(actorUserId, billingCycleId);

        return manualPaymentRepository.findByBillingCycleId(billingCycleId)
                .stream()
                .map(ManualPaymentResponse::from)
                .toList();
    }

    /**
     * Drops blanks and duplicates from a proof list.
     *
     * <p>A form that attaches, removes and re-attaches can send an empty slot,
     * and the same photo twice is one photo.
     */
    private List<String> normalizeUrls(List<String> urls) {
        if (urls == null) {
            return List.of();
        }

        return urls.stream()
                .map(this::normalize)
                .filter(url -> url != null && !url.isBlank())
                .distinct()
                .toList();
    }

    private String normalize(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private boolean matchesCycleSearch(
            BillingCycle cycle,
            String normalizedQuery,
            Map<UUID, String> tenancyReferenceCodes,
            Map<UUID, String> tenantPhones) {
        if (normalizedQuery == null) {
            return true;
        }

        return contains(cycle.getTenantNameSnapshot(), normalizedQuery)
                || contains(tenantPhones.get(cycle.getTenancyId()), normalizedQuery)
                || contains(tenancyReferenceCodes.get(cycle.getTenancyId()), normalizedQuery)
                || contains(cycle.getReferenceCode(), normalizedQuery);
    }

    private boolean contains(String value, String normalizedQuery) {
        return value != null && value.toLowerCase().contains(normalizedQuery.toLowerCase());
    }

    private LocalDate parseMonthStart(String month) {
        String normalizedMonth = normalize(month);
        if (normalizedMonth == null) {
            return null;
        }

        return LocalDate.parse(normalizedMonth + "-01", DateTimeFormatter.ISO_LOCAL_DATE);
    }

    private List<BillingCycle> cyclesForReportMonth(UUID propertyId, LocalDate reportMonth) {
        return billingCycleRepository.findByPropertyIdAndPeriodStartBetween(
                propertyId, reportMonth, reportMonth.plusMonths(1));
    }

    private BillingMonthlyReport buildMonthlyReport(
            UUID propertyId,
            LocalDate reportMonth,
            List<BillingCycle> allCycles) {
        // Filtered once, at the source: the report's totals, its cycle count and
        // its per-cycle rows must all describe the same set of bills. Only a
        // cancelled bill is excluded — an upcoming one is money already owed for
        // the month, just not yet payable.
        List<BillingCycle> cycles = allCycles.stream()
                .filter(BillingCycle::countsAsBilled)
                .toList();

        long totalCollectablePaise = cycles.stream()
                .mapToLong(BillingCycle::getTotalAmountPaise)
                .sum();
        long totalCollectedPaise = cycles.stream()
                .filter(BillingCycle::isPaid)
                .mapToLong(BillingCycle::getTotalAmountPaise)
                .sum();
        long totalPendingPaise = cycles.stream()
                .filter(cycle -> !cycle.isPaid() && !cycle.isCancelled())
                .mapToLong(BillingCycle::getTotalAmountPaise)
                .sum();
        long totalDiscountPaise = cycles.stream()
                .mapToLong(BillingCycle::getDiscountAmountPaise)
                .sum();
        long manualCollectedPaise = cycles.stream()
                .mapToLong(this::manualPaymentAmount)
                .sum();

        String csv = buildMonthlyReportCsv(
                reportMonth,
                cycles,
                totalCollectablePaise,
                totalCollectedPaise,
                totalPendingPaise,
                totalDiscountPaise,
                manualCollectedPaise);

        return BillingMonthlyReport.create(
                propertyId,
                reportMonth,
                csv,
                cycles.size(),
                totalCollectablePaise,
                totalCollectedPaise,
                totalPendingPaise,
                totalDiscountPaise,
                manualCollectedPaise,
                Instant.now(clock));
    }

    private String buildMonthlyReportCsv(
            LocalDate reportMonth,
            List<BillingCycle> cycles,
            long totalCollectablePaise,
            long totalCollectedPaise,
            long totalPendingPaise,
            long totalDiscountPaise,
            long manualCollectedPaise) {
        StringBuilder csv = new StringBuilder();
        csv.append("report_month,cycle_count,total_collectable,total_collected,total_pending,total_discount,manual_collected\n");
        appendCsvValue(csv, reportMonth.toString());
        csv.append(cycles.size()).append(',');
        csv.append(totalCollectablePaise).append(',');
        csv.append(totalCollectedPaise).append(',');
        csv.append(totalPendingPaise).append(',');
        csv.append(totalDiscountPaise).append(',');
        csv.append(manualCollectedPaise).append('\n');
        csv.append('\n');
        csv.append("cycle_reference,cycle_id,tenancy_id,tenant_name,status,cycle_number,generation_date,period_start,period_end,due_date,payment_date,base_amount,extra_charge,late_fee,discount,total_amount,amount_paid,manual_payment,manual_payment_amount\n");

        for (BillingCycle cycle : cycles) {
            long manualAmount = manualPaymentAmount(cycle);
            appendCsvRow(csv, cycle, manualAmount > 0, manualAmount);
        }

        return csv.toString();
    }

    private long manualPaymentAmount(BillingCycle cycle) {
        return manualPaymentRepository.findByBillingCycleId(cycle.getId())
                .stream()
                .mapToLong(BillingManualPayment::getAmountPaise)
                .sum();
    }

    private void appendCsvRow(StringBuilder csv, BillingCycle cycle, boolean manuallyPaid, long manualAmount) {
        long amountPaid = cycle.isPaid() ? cycle.getTotalAmountPaise() : 0L;
        appendCsvValue(csv, cycle.getReferenceCode());
        appendCsvValue(csv, cycle.getId().toString());
        appendCsvValue(csv, cycle.getTenancyId().toString());
        appendCsvValue(csv, cycle.getTenantNameSnapshot());
        appendCsvValue(csv, cycle.getStatus().name());
        csv.append(cycle.getCycleNumber()).append(',');
        appendCsvValue(csv, cycle.getCreatedAt() == null ? "" : cycle.getCreatedAt().toString());
        appendCsvValue(csv, cycle.getPeriodStartDate().toString());
        appendCsvValue(csv, cycle.getPeriodEndDate().toString());
        appendCsvValue(csv, cycle.getRentDueDate().toString());
        appendCsvValue(csv, cycle.getPaidAt() == null ? "" : cycle.getPaidAt().toString());
        csv.append(cycle.getBaseAmountPaise()).append(',');
        csv.append(cycle.getExtraChargePaise()).append(',');
        csv.append(cycle.getLateFeeAmountPaise()).append(',');
        csv.append(cycle.getDiscountAmountPaise()).append(',');
        csv.append(cycle.getTotalAmountPaise()).append(',');
        csv.append(amountPaid).append(',');
        csv.append(manuallyPaid).append(',');
        csv.append(manualAmount).append('\n');
    }

    private void appendCsvValue(StringBuilder csv, String value) {
        csv.append('"');
        if (value != null) {
            csv.append(value.replace("\"", "\"\""));
        }
        csv.append('"').append(',');
    }

    private BillingCycleResponse recordPaymentSuccessForCycle(
            UUID performedByUserId,
            BillingCycle cycle,
            long paidAmountPaise) {
        return recordPaymentSuccessForCycle(performedByUserId, cycle, paidAmountPaise, Instant.now(clock));
    }

    private BillingCycleResponse recordPaymentSuccessForCycle(
            UUID performedByUserId,
            BillingCycle cycle,
            long paidAmountPaise,
            Instant paidAt) {
        if (cycle.isCancelled()) {
            throw new ValidationException("Cancelled billing cycle cannot be paid");
        }
        if (cycle.isPaid()) {
            return toResponse(cycle);
        }
        if (paidAmountPaise != cycle.getTotalAmountPaise()) {
            throw new ValidationException("Paid amount must match billing cycle total");
        }

        ensureFirstCycleDepositCanBeOpened(cycle);
        cycle.markPaid(paidAt);
        openDepositAccountAfterFirstCyclePayment(cycle);

        log.info(
                "Billing cycle paid billingCycleId={} tenancyId={} performedByUserId={} paidAmount={}",
                cycle.getId(),
                cycle.getTenancyId(),
                performedByUserId,
                paidAmountPaise);

        return toResponse(cycle);
    }

    private void ensureFirstCycleDepositCanBeOpened(BillingCycle cycle) {
        if (cycle.getBillingType() != TenancyBillingType.MONTHLY || !Integer.valueOf(1).equals(cycle.getCycleNumber())) {
            return;
        }

        long depositAmountPaise = depositLineAmount(cycle.getId());
        if (depositAmountPaise <= 0) {
            return;
        }

        if (cycle.getTotalAmountPaise() < depositAmountPaise) {
            throw new ValidationException("First billing cycle payable amount cannot be less than deposit amount");
        }
    }

    private void openDepositAccountAfterFirstCyclePayment(BillingCycle cycle) {
        if (cycle.getBillingType() != TenancyBillingType.MONTHLY || !Integer.valueOf(1).equals(cycle.getCycleNumber())) {
            return;
        }

        TenancyResponse tenancy = getTenancy(cycle.getTenancyId());
        long depositAmountPaise = depositLineAmount(cycle.getId());
        depositManagerService.openFromPaidFirstCycleIfNeeded(tenancy, cycle, depositAmountPaise);
    }

    private long depositLineAmount(UUID billingCycleId) {
        return lineItemRepository.findByBillingCycleIdAndType(
                billingCycleId,
                BillingCycleLineItemType.DEPOSIT)
                .stream()
                .mapToLong(lineItem -> lineItem.getAmountPaise())
                .sum();
    }

    /**
     * Exit execution guard: tenancy can end only when the latest cycle is paid.
     */
    @Transactional(readOnly = true)
    public BillingCycleResponse ensureLatestCyclePaidForExit(UUID actorUserId, UUID tenancyId) {
        TenancyResponse tenancy = getTenancy(tenancyId);
        // Authorization belongs to the caller: tenancy has already checked
        // EXIT_REQUESTS or TENANCIES. Re-checking on a billing resource here
        // would refuse a move-out the manager is allowed to run.

        // Every bill — rent cycles and one-off penalty bills alike — must be paid.
        // CONFIRMATION_PENDING blocks an exit too. A claim the owner has not
        // verified is not payment, and without this a tenant could claim
        // success, move out, and have the claim rejected afterwards — with the
        // stay already closed and the bed already released.
        if (billingCycleRepository.existsByTenancyIdAndStatusIn(
                tenancyId,
                List.of(
                        BillingCycleStatus.UNPAID,
                        BillingCycleStatus.OVERDUE,
                        BillingCycleStatus.CONFIRMATION_PENDING))) {
            throw new ValidationException("All bills must be paid before tenancy exit");
        }

        return toResponse(getLatestCycle(tenancyId));
    }

    /**
     * Scheduler entry point for creating due monthly billing cycles.
     *
     * <p>
     * First-cycle creation remains part of tenancy creation. This job only
     * advances already-started monthly tenancies when their next period start has
     * arrived.
     */
    // Not @Transactional: each tenancy gets its own transaction (RecordByRecord).
    // The old try/catch inside one transaction could not actually contain a
    // failure: a repository call that threw had already marked the whole batch
    // rollback-only.
    public int generateDueMonthlyCycles(LocalDate today, int batchSize) {
        int resolvedBatchSize = batchSize > 0 ? batchSize : 50;
        int generatedCount = 0;
        int processedCount = 0;

        List<TenancyResponse> tenancies = tenancyModule.findActiveBillingStartedMonthlyTenancies();
        for (TenancyResponse tenancy : tenancies) {
            if (generatedCount >= resolvedBatchSize) {
                break;
            }

            processedCount = processedCount + 1;
            if (recordByRecord.attempt("billing-generate-monthly", tenancy.id(),
                    () -> generateDueMonthlyCycle(today, tenancy))) {
                generatedCount = generatedCount + 1;
            }
        }

        log.info(
                "Monthly billing cycle generation checked={} generated={} today={}",
                processedCount,
                generatedCount,
                today);

        return generatedCount;
    }

    private boolean generateDueMonthlyCycle(LocalDate today, TenancyResponse tenancy) {
        Instant generationCutoff = Instant.now(clock);
        Optional<BillingCycle> latestCycle = findLatestCycle(tenancy.id());
        if (latestCycle.isEmpty()) {
            log.warn(
                    "Monthly billing scheduler skipped tenancy without existing cycle tenancyId={} tenantUserId={}",
                    tenancy.id(),
                    tenancy.userId());
            return false;
        }

        BillingCycle latest = latestCycle.get();
        // Anchored to the tenancy's start day, never chained off the previous
        // start. Chaining clamps once in February and never recovers, silently
        // turning a 31st tenancy into a 28th one for good.
        int anchorDay = MonthlyCycleDates.anchorDayOf(tenancy.startDate());
        LocalDate nextPeriodStart = MonthlyCycleDates.nextStartAfter(latest.getPeriodStartDate(), anchorDay);
        int nextCycleNumber = latest.getCycleNumber() + 1;
        // Generated ahead of its start date so the owner has a real bill to
        // attach charges to. It is created UPCOMING and stays unpayable until
        // the activation job opens its window.
        if (nextPeriodStart.isAfter(today.plusDays(upcomingCycleLeadDays))) {
            return false;
        }

        // A tenant on notice stops being billed past their last day. Generation
        // runs *ahead* of the period start, so this fires before the bill exists
        // — nothing is created and then withdrawn.
        //
        // The comparison is against the cycle's start, not its end: a cycle
        // opening after checkout covers time the tenant will not be here. One
        // that opens before it is still owed, even if it runs past the date.
        //
        // This is also what makes an approved exit reversible. Withdrawal clears
        // ON_NOTICE and the skip leaves no trace to undo; because the gate only
        // suppresses cycles whose start is still in the future, the next daily
        // run backfills any whose start has since passed.
        LocalDate firstUncovered = firstUncoveredDay(tenancy);
        if (firstUncovered != null && !nextPeriodStart.isBefore(firstUncovered)) {
            log.info(
                    "Skipping cycle generation past checkout tenancyId={} nextPeriodStart={} firstUncoveredDay={}",
                    tenancy.id(),
                    nextPeriodStart,
                    firstUncovered);
            return false;
        }

        if (billingCycleRepository.existsByTenancyIdAndCycleNumber(tenancy.id(), nextCycleNumber)) {
            return false;
        }

        latest.markUnpaidAfterOverdueWindow(nextPeriodStart);

        BillingCycle cycle = createCycleEntity(tenancy, tenantNameFor(tenancy), nextCycleNumber, nextPeriodStart);
        BillingCycle savedCycle = billingCycleRepository.save(cycle);

        createBaseLineItems(savedCycle, tenancy);
        attachPendingLineItems(savedCycle, generationCutoff);
        calculateCycle(savedCycle);
        lineItemRepository.flush();
        billingCycleRepository.saveAndFlush(savedCycle);
        publishBillingCycleGenerated(savedCycle);

        log.info(
                "Monthly billing cycle generated billingCycleId={} tenancyId={} cycleNumber={} periodStart={}",
                savedCycle.getId(),
                tenancy.id(),
                savedCycle.getCycleNumber(),
                savedCycle.getPeriodStartDate());

        return true;
    }

    /**
     * Opens the payment window for cycles whose start date has arrived.
     *
     * <p>This is the moment a cycle stops being editable. The property's
     * late-fee rate is stamped onto the row here and never re-read, so a rate
     * change afterwards applies to the next cycle instead of repricing a bill
     * the tenant may already be paying.
     */
    public int activateDueCycles(LocalDate today) {
        List<UUID> due = billingCycleRepository.findByStatusAndPeriodStartDateLessThanEqual(
                BillingCycleStatus.UPCOMING,
                today).stream().map(BillingCycle::getId).toList();

        // One bill per transaction, re-read inside it: an owner may have changed
        // it since the list was read.
        int activatedCount = recordByRecord.run("billing-activate", due, id -> id, id -> {
            BillingCycle cycle = billingCycleRepository.findById(id).orElse(null);
            if (cycle == null || cycle.getStatus() != BillingCycleStatus.UPCOMING) {
                return false;
            }
            cycle.activate(lateFeePerDayPaise(cycle.getPropertyId()));
            return true;
        });

        if (activatedCount > 0) {
            log.info("Billing cycles activated count={} today={}", activatedCount, today);
        }

        return activatedCount;
    }

    /**
     * Marks unpaid cycles as overdue after their rent due date.
     */
    public int markPastDueCycles(LocalDate today) {
        List<UUID> cycles = billingCycleRepository.findPastDueCycles(
                BillingCycleStatus.UNPAID,
                today).stream().map(BillingCycle::getId).toList();

        int updatedCount = recordByRecord.run("billing-overdue", cycles, id -> id, id -> {
            BillingCycle cycle = billingCycleRepository.findById(id).orElse(null);
            if (cycle == null || cycle.getStatus() != BillingCycleStatus.UNPAID) {
                return false;
            }
            cycle.markOverdue(today);
            return cycle.getStatus() == BillingCycleStatus.OVERDUE;
        });

        log.info("Billing overdue marker checked={} updated={} today={}",
                cycles.size(),
                updatedCount,
                today);

        return updatedCount;
    }

    /**
     * Creates or updates one visible LATE_FEE line item per overdue cycle.
     */
    public int recalculateLateFees(LocalDate today) {
        // CONFIRMATION_PENDING is deliberately absent: this omission IS the
        // late-fee freeze while an owner verifies. Because this recomputes from
        // the due date rather than accumulating, a rejected claim picks the
        // elapsed days straight back up on the next run.
        List<BillingCycle> cycles = withoutPendingExit(billingCycleRepository.findCyclesEligibleForLateFee(
                List.of(BillingCycleStatus.UNPAID, BillingCycleStatus.OVERDUE),
                today));

        List<UUID> ids = cycles.stream().map(BillingCycle::getId).toList();
        int updatedCount = recordByRecord.run("billing-late-fee", ids, id -> id, id -> {
            BillingCycle cycle = billingCycleRepository.findById(id).orElse(null);
            if (cycle == null
                    || (cycle.getStatus() != BillingCycleStatus.UNPAID
                            && cycle.getStatus() != BillingCycleStatus.OVERDUE)) {
                return false;
            }
            return applyLateFeeIfNeeded(cycle, today);
        });
        int skippedCount = ids.size() - updatedCount;

        log.info("Billing late fee recalculation checked={} updated={} skipped={} today={}",
                cycles.size(),
                updatedCount,
                skippedCount,
                today);

        return updatedCount;
    }

    @Transactional(readOnly = true)
    public List<BillingCycleResponse> findCyclesDueTodayForReminders(LocalDate today) {
        // CONFIRMATION_PENDING is deliberately absent: a tenant who has claimed
        // payment has done their part and is waiting on the owner. Chasing them
        // for it would be the app nagging about its own delay.
        return toResponses(withoutPendingExit(billingCycleRepository.findCyclesDueToday(
                List.of(BillingCycleStatus.UNPAID, BillingCycleStatus.OVERDUE),
                today)));
    }

    @Transactional(readOnly = true)
    public List<BillingCycleResponse> findCyclesDueBetweenForReminders(LocalDate startDate, LocalDate endDate) {
        return toResponses(withoutPendingExit(billingCycleRepository.findCyclesDueBetween(
                List.of(BillingCycleStatus.UNPAID, BillingCycleStatus.OVERDUE),
                startDate,
                endDate)));
    }

    /** A bill's short code (BIL-), for messages that must never show its id. */
    @Transactional(readOnly = true)
    public Optional<String> findReferenceCode(UUID billingCycleId) {
        return billingCycleRepository.findById(billingCycleId).map(BillingCycle::getReferenceCode);
    }

    @Transactional(readOnly = true)
    public List<BillingCycleResponse> findOverdueCyclesForReminders() {
        return toResponses(withoutPendingExit(billingCycleRepository.findOverdueCycles()));
    }

    /**
     * Drops the bills of stays that are PENDING_EXIT: past its checkout date a
     * stay's account halts, so no late fee accrues and nobody is chased. What is
     * owed is settled at move-out, and paying stays open throughout.
     */
    private List<BillingCycle> withoutPendingExit(List<BillingCycle> cycles) {
        if (cycles.isEmpty()) {
            return cycles;
        }
        Set<UUID> tenancyIds = cycles.stream()
                .map(BillingCycle::getTenancyId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        Set<UUID> pendingExit = tenancyModule.findByIds(tenancyIds).values().stream()
                .filter(tenancy -> tenancy.status() == TenancyStatus.PENDING_EXIT)
                .map(TenancyResponse::id)
                .collect(Collectors.toSet());
        if (pendingExit.isEmpty()) {
            return cycles;
        }
        return cycles.stream().filter(cycle -> !pendingExit.contains(cycle.getTenancyId())).toList();
    }

    /**
     * Adds or refreshes the late-fee line on the overdue bill itself.
     *
     * <p>This is the single exception to the rule that a live bill is frozen.
     * Every other charge arising after a cycle opens has to be raised as a
     * one-off bill, because a live bill is a figure the tenant has already been
     * shown and agreed to. A late fee is not like those: it is caused by this
     * bill, it is arithmetic the tenant can check against the rate stamped on
     * the cycle, and putting it anywhere else detaches what they owe for being
     * late from the thing they were late paying.
     *
     * <p>System-only. The manual path still refuses a locked cycle — see
     * {@code BillingCycleLineItemService.ensureCycleStillEditable} — and this
     * method writes through the repository rather than that service precisely
     * so the exception cannot be reached by hand.
     */
    private boolean applyLateFeeIfNeeded(BillingCycle cycle, LocalDate today) {
        // An electricity bill is never charged a late fee (user, 2026-11-22).
        if (cycle.isPaid() || cycle.isCancelled() || cycle.isUtility()) {
            return false;
        }
        if (today.isAfter(cycle.getPeriodEndDate())) {
            return false;
        }

        cycle.markOverdue(today);
        if (cycle.getStatus() != BillingCycleStatus.OVERDUE) {
            return false;
        }

        // The rate stamped when this cycle's window opened, not the property's
        // current one: raising the rate today must not reprice a bill a tenant
        // is already looking at.
        Long stampedRate = cycle.getLateFeePerDayPaise();
        long lateFeePerDayPaise = stampedRate != null ? stampedRate : lateFeePerDayPaise(cycle.getPropertyId());
        long lateDays = ChronoUnit.DAYS.between(cycle.getRentDueDate(), today);
        if (lateDays <= 0) {
            return false;
        }

        long lateFeeAmountPaise = lateDays * lateFeePerDayPaise;

        List<BillingCycleLineItem> existingLateFeeLines = lineItemRepository.findByBillingCycleIdAndType(
                cycle.getId(),
                BillingCycleLineItemType.LATE_FEE);

        if (existingLateFeeLines.isEmpty()) {
            if (lateFeeAmountPaise <= 0) {
                return false;
            }

            // The description carries no day count. It is written once and only
            // the amount is refreshed afterwards, so a number here would be
            // stale by the next morning and contradict the figure beside it.
            BillingCycleLineItem lateFeeLine = BillingCycleLineItem.lateFee(
                    cycle,
                    "Late fee",
                    "Accrues daily while this bill is overdue",
                    lateFeeAmountPaise,
                    nextDisplayOrder(cycle.getId()));
            lineItemRepository.save(lateFeeLine);
            calculateCycle(cycle);
            publishLateFeeApplied(cycle, lateFeeLine);
            return true;
        }

        BillingCycleLineItem lateFeeLine = existingLateFeeLines.get(0);
        if (lateFeeLine.getLastAdjustedByUserId() != null || !lateFeeLine.isSystemGenerated()) {
            log.debug("Late fee skipped because it was manually adjusted billingCycleId={} lineItemId={}",
                    cycle.getId(),
                    lateFeeLine.getId());
            return false;
        }

        if (lateFeeLine.getAmountPaise() == lateFeeAmountPaise) {
            return false;
        }

        lateFeeLine.replaceSystemLateFee(lateFeeAmountPaise);
        calculateCycle(cycle);
        publishLateFeeApplied(cycle, lateFeeLine);
        return true;
    }

    private long lateFeePerDayPaise(UUID propertyId) {
        PropertyBillingPolicyResponse billingPolicy = propertyModule.getBillingPolicy(propertyId);
        if (billingPolicy.rentLateFeePerDayPaise() == null) {
            return 0;
        }

        return billingPolicy.rentLateFeePerDayPaise();
    }

    private void publishBillingCycleGenerated(BillingCycle cycle) {
        eventPublisher.publishEvent(new BillingCycleGeneratedEvent(
                cycle.getId(),
                cycle.getTenancyId(),
                cycle.getTenantUserId(),
                cycle.getPropertyId(),
                cycle.getCycleNumber(),
                cycle.getRentDueDate(),
                cycle.getTotalAmountPaise()));
    }

    private void publishLateFeeApplied(BillingCycle cycle, BillingCycleLineItem lineItem) {
        eventPublisher.publishEvent(new BillingLateFeeAppliedEvent(
                cycle.getId(),
                lineItem.getId(),
                cycle.getTenancyId(),
                cycle.getTenantUserId(),
                cycle.getPropertyId(),
                lineItem.getAmountPaise()));
    }

    /**
     * Applies the owner/manager's final payable amount during exit approval.
     *
     * <p>
     * Paid cycles remain immutable. For unpaid cycles, the approved amount is
     * represented as an explicit adjustment line so the cycle total and its
     * visible breakdown stay in sync.
     */
    @Transactional
    public BillingCycleResponse applyExitApprovalTotal(
            UUID actorUserId,
            UUID tenancyId,
            Long approvedTotalAmountPaise) {
        TenancyResponse tenancy = getTenancy(tenancyId);
        // Authorization belongs to the caller: tenancy has already checked
        // EXIT_REQUESTS or TENANCIES. Re-checking on a billing resource here
        // would refuse a move-out the manager is allowed to run.

        BillingCycle cycle = getLatestCycle(tenancyId);
        if (approvedTotalAmountPaise == null) {
            return toResponse(cycle);
        }
        if (approvedTotalAmountPaise < 0) {
            throw new ValidationException("Approved billing amount cannot be negative");
        }

        if (cycle.isPaid()) {
            throw new ValidationException("Paid billing cycle total cannot be supplied during exit approval");
        }
        if (cycle.isCancelled()) {
            throw new ValidationException("Cancelled billing cycle cannot be edited during exit approval");
        }

        long currentTotalAmountPaise = cycle.getTotalAmountPaise();
        long differencePaise = approvedTotalAmountPaise - currentTotalAmountPaise;
        if (differencePaise == 0) {
            return toResponse(cycle);
        }

        BillingCycleLineItem lineItem;
        if (differencePaise > 0) {
            lineItem = BillingCycleLineItem.extraChargeAddedToBill(
                    cycle,
                    "Exit adjustment",
                    "Owner/manager final payable adjustment during tenancy exit",
                    differencePaise,
                    actorUserId,
                    nextDisplayOrder(cycle.getId()));
        } else {
            lineItem = BillingCycleLineItem.discount(
                    cycle,
                    "Exit adjustment",
                    "Owner/manager final payable reduction during tenancy exit",
                    Math.abs(differencePaise),
                    actorUserId,
                    nextDisplayOrder(cycle.getId()));
        }

        lineItemRepository.save(lineItem);
        calculateCycle(cycle);

        log.info(
                "Billing exit approval total applied billingCycleId={} tenancyId={} actorUserId={} approvedTotal={} previousTotal={}",
                cycle.getId(),
                tenancyId,
                actorUserId,
                approvedTotalAmountPaise,
                currentTotalAmountPaise);

        return toResponse(cycle);
    }

    /**
     * Raises an owner-entered one-off bill against a tenancy, due today.
     *
     * <p>
     * The escape hatch for the immutability rule: a live rent cycle is frozen,
     * so a charge that cannot wait for the next cycle has to be a bill of its
     * own. It is created UNPAID (never UPCOMING) — there is no lead time to
     * respect, because there is no cycle it belongs to.
     */
    @Transactional
    public BillingCycleResponse createOneOffBill(
            UUID actorUserId,
            UUID tenancyId,
            CreateOneOffBillRequest request) {
        return createOneOffBill(actorUserId, tenancyId, request, List.of());
    }

    /**
     * A one-off bill raised with more than one line: an exit's charges, which the
     * tenant settles as one sum (2026-09-28). Every line is issued with the bill,
     * so none of them reads as an action taken on it afterwards.
     */
    @Transactional
    public BillingCycleResponse createOneOffBill(
            UUID actorUserId,
            UUID tenancyId,
            CreateOneOffBillRequest first,
            List<CreateOneOffBillRequest> more) {
        TenancyResponse tenancy = getTenancy(tenancyId);
        billingAccessPolicy.ensureCanManageBilling(actorUserId, tenancy.propertyId());

        List<CreateOneOffBillRequest> lines = new ArrayList<>();
        lines.add(first);
        lines.addAll(more == null ? List.of() : more);
        for (CreateOneOffBillRequest line : lines) {
            String reason = line.reason() == null ? "" : line.reason().trim();
            if (reason.isEmpty()) {
                throw new ValidationException("Reason is required");
            }
            if (line.amountPaise() <= 0) {
                throw new ValidationException("Amount must be greater than zero");
            }
        }

        BillingCycle bill = billingCycleRepository.save(BillingCycle.createOneOff(
                tenancy.id(),
                referenceCodeGenerator.nextCode("BIL"),
                tenancy.userId(),
                tenantNameFor(tenancy),
                tenancy.propertyId(),
                tenancy.roomId(),
                tenancy.billingType(),
                LocalDate.now(clock.withZone(DASHBOARD_ZONE))));

        for (int index = 0; index < lines.size(); index++) {
            CreateOneOffBillRequest line = lines.get(index);
            lineItemRepository.save(BillingCycleLineItem.oneOffBillLine(
                    bill,
                    line.reason().trim(),
                    line.amountPaise(),
                    actorUserId,
                    index + 1));
        }
        calculateCycle(bill);
        lineItemRepository.flush();
        BillingCycle saved = billingCycleRepository.saveAndFlush(bill);

        log.info(
                "One-off bill raised billingCycleId={} tenancyId={} actorUserId={} lines={} totalPaise={}",
                saved.getId(),
                tenancyId,
                actorUserId,
                lines.size(),
                lines.stream().mapToLong(CreateOneOffBillRequest::amountPaise).sum());

        // The tenant is told, as for a rent cycle. This used to be missing, so a
        // one-off bill appeared in the tenant's bills with no notification.
        publishBillingCycleGenerated(saved);

        return toResponse(saved);
    }

    /**
     * Issues an electricity bill (user, 2026-11-22). System-side: the access
     * check happened when the owner saved the units or set the fixed charge, and
     * this runs from the scheduler with no actor. Its own one-off bill, due in
     * 5 days, overdue after, never a late fee; the tenant is told as for any bill.
     */
    @Transactional
    public BillingCycleResponse createUtilityBill(
            UUID tenancyId,
            String label,
            long amountPaise,
            UUID createdByUserId,
            LocalDate issuedOn) {
        if (amountPaise <= 0) {
            throw new ValidationException("Amount must be greater than zero");
        }
        TenancyResponse tenancy = getTenancy(tenancyId);
        BillingCycle bill = billingCycleRepository.save(BillingCycle.createUtility(
                tenancy.id(),
                referenceCodeGenerator.nextCode("BIL"),
                tenancy.userId(),
                tenantNameFor(tenancy),
                tenancy.propertyId(),
                tenancy.roomId(),
                tenancy.billingType(),
                issuedOn));
        lineItemRepository.save(BillingCycleLineItem.oneOffBillLine(bill, label, amountPaise, createdByUserId, 1));
        calculateCycle(bill);
        lineItemRepository.flush();
        BillingCycle saved = billingCycleRepository.saveAndFlush(bill);
        log.info("Electricity bill issued billingCycleId={} tenancyId={} totalPaise={}",
                saved.getId(), tenancyId, amountPaise);
        publishBillingCycleGenerated(saved);
        return toResponse(saved);
    }

    /**
     * Cancels a one-off bill raised by mistake, with the reason kept on the bill.
     *
     * <p>The rules live on {@link BillingCycle#cancelOneOff}: one-off only, and
     * only while UNPAID or OVERDUE. A cancelled bill already drops out of every
     * total and out of the exit payment gate, so nothing else needs undoing. The
     * tenant is told, with the reason, so a bill they saw does not just vanish.
     */
    @Transactional
    public BillingCycleResponse cancelOneOffBill(
            UUID actorUserId,
            UUID billingCycleId,
            CancelOneOffBillRequest request) {
        BillingCycle bill = getManagedCycle(actorUserId, billingCycleId);
        VersionGuard.claim(bill);

        String reason = request.reason() == null ? "" : request.reason().trim();
        if (reason.isEmpty()) {
            throw new ValidationException("Give a reason for cancelling this bill");
        }
        // The deposit deduction hangs off the line, and a cancelled bill can't give it back.
        if (lineItemRepository.findByBillingCycleId(bill.getId()).stream()
                .anyMatch(line -> line.getSettlementAction() == BillingLineSettlementAction.ADJUSTED_FROM_DEPOSIT)) {
            throw new ValidationException("Part of this bill came off the deposit. Move it back to the bill first.");
        }

        bill.cancelOneOff(reason, actorUserId, Instant.now(clock));
        BillingCycle saved = billingCycleRepository.saveAndFlush(bill);

        log.info(
                "One-off bill cancelled billingCycleId={} tenancyId={} actorUserId={} amountPaise={}",
                saved.getId(),
                saved.getTenancyId(),
                actorUserId,
                saved.getTotalAmountPaise());

        eventPublisher.publishEvent(new BillingCycleCancelledEvent(
                saved.getId(),
                saved.getTenancyId(),
                saved.getTenantUserId(),
                saved.getPropertyId(),
                saved.getTotalAmountPaise(),
                reason));

        return toResponse(saved);
    }

    /**
     * Removes the late fee from an overdue bill (owner's rule, 2026-09-27).
     *
     * <p><b>Overdue only.</b> Not while a payment claim waits for confirmation
     * (the fee is already frozen then, and the claim decides the bill), and not
     * in any other state: an unpaid bill has no late fee yet, a paid or
     * cancelled one is settled.
     *
     * <p>The line is waived rather than deleted. {@code clear} zeroes it, marks
     * it WAIVED and records who did it, and the nightly late-fee run leaves a
     * manually adjusted line alone, so the fee stays removed for the rest of the
     * bill's life instead of being put straight back the next morning.
     *
     * <p>This is the one way to touch a late fee on a live rent bill: ordinary
     * line edits are locked once a cycle goes live.
     */
    @Transactional
    public BillingCycleResponse removeLateFee(UUID actorUserId, UUID billingCycleId) {
        BillingCycle cycle = getManagedCycle(actorUserId, billingCycleId);
        VersionGuard.claim(cycle);
        if (cycle.getStatus() != BillingCycleStatus.OVERDUE) {
            throw new ValidationException("A late fee can be removed only while the bill is overdue");
        }

        BillingCycleLineItem lateFeeLine = lineItemRepository
                .findByBillingCycleIdAndType(cycle.getId(), BillingCycleLineItemType.LATE_FEE)
                .stream()
                .filter(line -> line.getAmountPaise() > 0)
                .findFirst()
                .orElseThrow(() -> new ValidationException("This bill has no late fee to remove"));

        long removedPaise = lateFeeLine.getAmountPaise();
        lateFeeLine.clear(actorUserId);
        lineItemRepository.save(lateFeeLine);
        calculateCycle(cycle);
        BillingCycle saved = billingCycleRepository.saveAndFlush(cycle);

        log.info(
                "Late fee removed billingCycleId={} tenancyId={} actorUserId={} removedPaise={}",
                saved.getId(),
                saved.getTenancyId(),
                actorUserId,
                removedPaise);

        return toResponse(saved);
    }

    /**
     * Charges an approved early-exit penalty. If the tenant's current cycle is
     * still open the penalty is rolled into it; if that cycle is already paid a
     * new one-off penalty bill is raised, due immediately. Called from exit
     * approval for agreement-backed premature exits.
     */
    @Transactional
    public BillingCycleResponse applyEarlyExitPenalty(UUID actorUserId, UUID tenancyId, long penaltyPaise) {
        BillingCycle latest = getLatestCycle(tenancyId);
        if (penaltyPaise <= 0) {
            return toResponse(latest);
        }

        TenancyResponse tenancy = getTenancy(tenancyId);
        // Authorization belongs to the caller: tenancy has already checked
        // EXIT_REQUESTS or TENANCIES. Re-checking on a billing resource here
        // would refuse a move-out the manager is allowed to run.

        // The penalty is a SYSTEM charge (not an owner-added extra charge).
        if (!latest.isPaid() && !latest.isCancelled()) {
            lineItemRepository.save(BillingCycleLineItem.systemCharge(
                    latest,
                    BillingCycleLineItemType.EXTRA_CHARGE,
                    "Early exit penalty",
                    "Early-exit penalty for ending the tenancy inside the agreement lock-in",
                    penaltyPaise,
                    nextDisplayOrder(latest.getId())));
            calculateCycle(latest);

            log.info(
                    "Early exit penalty added to current cycle billingCycleId={} tenancyId={} actorUserId={} penalty={}",
                    latest.getId(),
                    tenancyId,
                    actorUserId,
                    penaltyPaise);

            return toResponse(latest);
        }

        // Current bill already paid — raise a new ONE_OFF penalty bill, due today.
        LocalDate today = LocalDate.now(clock);

        BillingCycle penaltyBill = BillingCycle.createOneOff(
                tenancy.id(),
                referenceCodeGenerator.nextCode("BIL"),
                tenancy.userId(),
                tenantNameFor(tenancy),
                tenancy.propertyId(),
                tenancy.roomId(),
                tenancy.billingType(),
                today);
        BillingCycle savedBill = billingCycleRepository.save(penaltyBill);

        lineItemRepository.save(BillingCycleLineItem.systemCharge(
                savedBill,
                BillingCycleLineItemType.EXTRA_CHARGE,
                "Early exit penalty",
                "Early-exit penalty for ending the tenancy inside the agreement lock-in",
                penaltyPaise,
                1));
        calculateCycle(savedBill);
        lineItemRepository.flush();
        billingCycleRepository.saveAndFlush(savedBill);
        publishBillingCycleGenerated(savedBill);

        log.info(
                "Early exit penalty raised as new one-off bill billingCycleId={} tenancyId={} actorUserId={} penalty={}",
                savedBill.getId(),
                tenancyId,
                actorUserId,
                penaltyPaise);

        return toResponse(savedBill);
    }

    /**
     * Builds a billing cycle shell for the supplied cycle number and period start.
     */
    /**
     * The name to stamp on a bill.
     *
     * <p>A monthly tenant's name is read from their account, which is the only
     * place it can still change. A daily guest has no account — their name was
     * written into the tenancy at check-in and is the only one there is.
     *
     * <p>Either way the result is snapshotted onto the bill and never re-read,
     * so a later rename does not rewrite what an already-issued bill says.
     */
    private String tenantNameFor(TenancyResponse tenancy) {
        if (tenancy.userId() == null) {
            return tenancy.tenantName();
        }

        return authModule.findById(tenancy.userId())
                .map(UserSummaryResponse::fullName)
                .orElseThrow(() -> new NotFoundException("User", tenancy.userId()));
    }

    private BillingCycle createCycleEntity(
            TenancyResponse tenancy,
            String tenantNameSnapshot,
            int cycleNumber,
            LocalDate periodStart) {
        if (tenancy.billingType() == TenancyBillingType.MONTHLY) {
            PropertyBillingPolicyResponse billingPolicy = propertyModule.getBillingPolicy(tenancy.propertyId());
            // Derived from the next anchored start, not from periodStart plus a
            // month. The two agree only while the anchor never recovers; once it
            // does, the old form ends 28 Feb on 27 Mar while the next cycle opens
            // on 31 Mar — three unbilled days a year on every 29th-31st tenancy.
            int anchorDay = MonthlyCycleDates.anchorDayOf(tenancy.startDate());
            LocalDate periodEnd = MonthlyCycleDates.endOfCycleStartingOn(periodStart, anchorDay);
            LocalDate dueDate = calculateMonthlyDueDate(periodStart, billingPolicy.rentGraceDays());

            // Generated ahead of its window, so it starts mutable: this is the
            // owner's chance to attach charges. It freezes on activation.
            return BillingCycle.createUpcoming(
                    tenancy.id(),
                    referenceCodeGenerator.nextCode("BIL"),
                    tenancy.userId(),
                    tenantNameSnapshot,
                    tenancy.propertyId(),
                    tenancy.roomId(),
                    tenancy.billingType(),
                    cycleNumber,
                    periodStart,
                    periodEnd,
                    dueDate,
                    BillingCollectionTiming.CYCLE_START,
                    billingPolicy.rentGraceDays());
        }

        LocalDate plannedEndDate = tenancy.plannedEndDate();
        if (plannedEndDate == null) {
            throw new ValidationException("Daily tenancy needs planned checkout date");
        }

        return BillingCycle.create(
                tenancy.id(),
                referenceCodeGenerator.nextCode("BIL"),
                tenancy.userId(),
                tenantNameSnapshot,
                tenancy.propertyId(),
                tenancy.roomId(),
                tenancy.billingType(),
                cycleNumber,
                tenancy.startDate(),
                plannedEndDate,
                plannedEndDate,
                BillingCollectionTiming.CYCLE_START,
                0);
    }

    /**
     * Creates system-generated line items that form the rent/stay payable amount.
     */
    private void createBaseLineItems(BillingCycle cycle, TenancyResponse tenancy) {
        if (tenancy.billingType() == TenancyBillingType.MONTHLY) {
            if (tenancy.rentAmountPaise() == null || tenancy.rentAmountPaise() <= 0) {
                throw new ValidationException("Monthly tenancy needs rent amount");
            }

            lineItemRepository.save(BillingCycleLineItem.systemCharge(
                    cycle,
                    BillingCycleLineItemType.RENT,
                    "Rent",
                    "Monthly rent",
                    tenancy.rentAmountPaise(),
                    1));

            // A stay carried over from before Khatiyan already paid its deposit
            // (2026-10-28): it is opened in the ledger as held, never billed.
            if (Integer.valueOf(1).equals(cycle.getCycleNumber())
                    && !tenancy.transitioned()
                    && tenancy.depositAmountPaise() != null
                    && tenancy.depositAmountPaise() > 0) {
                lineItemRepository.save(BillingCycleLineItem.systemDepositCharge(
                        cycle,
                        "Deposit",
                        "Starting deposit",
                        tenancy.depositAmountPaise(),
                        2));
            }

            return;
        }

        if (tenancy.dailyRatePaise() == null || tenancy.dailyRatePaise() <= 0) {
            throw new ValidationException("Daily tenancy needs daily rate");
        }

        long stayDays = tenancy.startDate().datesUntil(tenancy.plannedEndDate().plusDays(1)).count();
        long dailyStayAmount = tenancy.dailyRatePaise() * stayDays;

        lineItemRepository.save(BillingCycleLineItem.systemCharge(
                cycle,
                BillingCycleLineItemType.DAILY_STAY,
                "Daily stay",
                "Daily guest stay charges",
                dailyStayAmount,
                1));
    }

    /**
     * Moves pending owner-created items into the newly generated cycle.
     */
    private void attachPendingLineItems(BillingCycle cycle, Instant generationCutoff) {
        List<BillingCycleLineItem> pendingItems = lineItemRepository.findPendingByTenancyIdBefore(
                cycle.getTenancyId(),
                BillingCycleLineItemStatus.PENDING,
                generationCutoff);

        int displayOrder = nextDisplayOrder(cycle.getId());
        for (BillingCycleLineItem pendingItem : pendingItems) {
            pendingItem.attachToCycle(cycle.getId(), displayOrder);
            if (pendingItem.getSettlementAction() == BillingLineSettlementAction.ADJUSTED_FROM_DEPOSIT) {
                depositManagerService.upsertBillingLineDeduction(
                        pendingItem.getCreatedByUserId(),
                        cycle.getTenancyId(),
                        cycle.getId(),
                        pendingItem.getId(),
                        pendingItem.getSettlementAmountPaise(),
                        pendingItem.getLabel());
            }
            displayOrder = displayOrder + 1;
        }
    }

    /**
     * Recomputes the cycle summary amounts from its line-item breakdown.
     */
    private void calculateCycle(BillingCycle cycle) {
        List<BillingCycleLineItem> lineItems = lineItemRepository.findByBillingCycleId(cycle.getId());

        long baseAmount = lineItems.stream()
                .filter(lineItem -> lineItem.contributesToBaseAmount())
                .mapToLong(lineItem -> lineItem.getAmountPaise())
                .sum();
        
        long depositAmount = lineItems.stream()
                .filter(lineItem -> lineItem.contributesToBaseDeposit())
                .mapToLong(lineItem -> lineItem.getAmountPaise())
                .sum();

        long extraAmount = lineItems.stream()
                .filter(lineItem -> lineItem.contributesToExtraAmount())
                .mapToLong(lineItem -> lineItem.getAmountPaise())
                .sum();

        long lateFeeAmount = lineItems.stream()
                .filter(lineItem -> lineItem.contributesToLateFeeAmount())
                .mapToLong(lineItem -> lineItem.getAmountPaise())
                .sum();

        long discountAmount = lineItems.stream()
                .filter(lineItem -> lineItem.contributesToDiscountAmount())
                .mapToLong(lineItem -> lineItem.getAmountPaise())
                .sum();

        long bookingTokenCredit = lineItems.stream()
                .filter(lineItem -> lineItem.contributesToBookingTokenCredit())
                .mapToLong(lineItem -> lineItem.getAmountPaise())
                .sum();

        cycle.recalculateTotals(baseAmount, depositAmount, extraAmount, lateFeeAmount, discountAmount,
                bookingTokenCredit);
    }

    /**
     * Recalculates only cycles that are still allowed to change.
     */
    private void refreshCycleTotalsIfMutable(BillingCycle cycle) {
        if (cycle.isPaid() || cycle.isCancelled()) {
            return;
        }

        calculateCycle(cycle);
    }

    /**
     * Loads a billing cycle the actor may READ. Payment history is a read, so it
     * must not go through {@link #getManagedCycle} — a view-only manager is
     * meant to see what was collected.
     */
    private BillingCycle getViewableCycle(UUID actorUserId, UUID billingCycleId) {
        BillingCycle cycle = billingCycleRepository.findById(billingCycleId)
                .orElseThrow(() -> new NotFoundException("BillingCycle", billingCycleId));

        billingAccessPolicy.ensureCanViewBilling(actorUserId, cycle.getPropertyId());
        return cycle;
    }

    /**
     * Loads a billing cycle and verifies the actor can manage its property.
     */
    private BillingCycle getManagedCycle(UUID actorUserId, UUID billingCycleId) {
        BillingCycle cycle = billingCycleRepository.findById(billingCycleId)
                .orElseThrow(() -> new NotFoundException("BillingCycle", billingCycleId));

        billingAccessPolicy.ensureCanManageBilling(actorUserId, cycle.getPropertyId());
        return cycle;
    }

    private BillingCycle getLatestCycle(UUID tenancyId) {
        return findLatestCycle(tenancyId)
                .orElseThrow(() -> new NotFoundException("BillingCycle", tenancyId));
    }

    private Optional<BillingCycle> findLatestCycle(UUID tenancyId) {
        return billingCycleRepository.findLatestByTenancyId(tenancyId, PageRequest.of(0, 1))
                .stream()
                .findFirst();
    }

    /**
     * Loads tenancy data through the tenancy module facade.
     */
    private TenancyResponse getTenancy(UUID tenancyId) {
        return tenancyModule.findById(tenancyId)
                .orElseThrow(() -> new NotFoundException("Tenancy", tenancyId));
    }

    /**
     * Builds the API response with the current line-item breakdown.
     */
    private BillingCycleResponse toResponse(BillingCycle cycle) {
        List<BillingCycleLineItem> rows = lineItemRepository.findByBillingCycleId(cycle.getId());
        Map<UUID, String> actorNames = actorNames(rows);
        List<BillingCycleLineItemResponse> lineItems = rows.stream()
                .map(lineItem -> BillingCycleLineItemResponse.from(lineItem, actorName(actorNames, lineItem)))
                .toList();

        // A guest stay has no account behind it, and Spring Data throws on a null
        // id rather than answering empty.
        UserSummaryResponse tenant = cycle.getTenantUserId() == null
                ? null
                : authModule.findById(cycle.getTenantUserId()).orElse(null);
        return BillingCycleResponse.from(
                cycle,
                lineItems,
                resolveTenancyReferenceCode(cycle),
                resolveRoomNumber(cycle),
                tenant == null ? null : tenant.phone(),
                verifiedEmail(tenant));
    }

    /**
     * An email address only when the account has proved it owns it.
     *
     * <p>The receipt is a document a tenant may forward to a bank or an
     * employer, and an unverified address on it is a claim we cannot stand
     * behind. Filtered here rather than in the app so an unverified one never
     * leaves the server at all.
     */
    private static String verifiedEmail(UserSummaryResponse user) {
        if (user == null || !user.emailVerified()) {
            return null;
        }
        return user.email();
    }

    private List<BillingCycleResponse> toResponses(List<BillingCycle> cycles) {
        return toResponses(cycles, tenancyReferenceCodes(cycles));
    }

    private List<BillingCycleResponse> toResponses(
            List<BillingCycle> cycles,
            Map<UUID, String> tenancyReferenceCodes) {
        if (cycles.isEmpty()) {
            return List.of();
        }

        List<UUID> cycleIds = cycles.stream()
                .map(BillingCycle::getId)
                .toList();
        List<BillingCycleLineItem> rows = lineItemRepository.findByBillingCycleIds(cycleIds);
        // One lookup for the whole page. Resolving per line would be a query per
        // discount on a screen that lists a month of them.
        Map<UUID, String> actorNames = actorNames(rows);
        Map<UUID, List<BillingCycleLineItemResponse>> lineItemsByCycleId = rows.stream()
                .collect(Collectors.groupingBy(
                        BillingCycleLineItem::getBillingCycleId,
                        Collectors.mapping(
                                lineItem -> BillingCycleLineItemResponse.from(lineItem, actorName(actorNames, lineItem)),
                                Collectors.toList())));

        Map<RoomDisplayKey, String> roomNumbers = roomNumbers(cycles);
        // One lookup for the page, like the actor names above. A month of bills
        // is a month of the same handful of tenants, and resolving contact
        // details per row would be a query per bill on a list screen.
        Map<UUID, UserSummaryResponse> tenants = authModule.findByIds(
                cycles.stream().map(BillingCycle::getTenantUserId).distinct().toList());

        return cycles.stream()
                .map(cycle -> {
                    UserSummaryResponse tenant = tenants.get(cycle.getTenantUserId());
                    return BillingCycleResponse.from(
                            cycle,
                            lineItemsByCycleId.getOrDefault(cycle.getId(), List.of()),
                            tenancyReferenceCodes.get(cycle.getTenancyId()),
                            roomNumbers.get(new RoomDisplayKey(cycle.getPropertyId(), cycle.getRoomId())),
                            tenant == null ? null : tenant.phone(),
                            verifiedEmail(tenant));
                })
                .toList();
    }

    /**
     * One name, or null.
     *
     * <p>Guards the null key rather than reaching straight into the map: system
     * lines have no author, and {@code Map.of()} — what {@link #actorNames}
     * returns for a bill of nothing but system lines — throws on a null key
     * instead of answering null. That is every rent bill ever listed.
     */
    private static String actorName(Map<UUID, String> actorNames, BillingCycleLineItem lineItem) {
        UUID actorId = lineItem.getCreatedByUserId();
        return actorId == null ? null : actorNames.get(actorId);
    }

    /**
     * Names for whoever added the hand-made lines, keyed by user id.
     *
     * <p>System-generated rows are skipped: nobody added the rent line, and
     * asking auth about a null actor is a lookup that can only fail.
     */
    private Map<UUID, String> actorNames(List<BillingCycleLineItem> lineItems) {
        Set<UUID> actorIds = lineItems.stream()
                .filter(lineItem -> !lineItem.isSystemGenerated())
                .map(BillingCycleLineItem::getCreatedByUserId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        if (actorIds.isEmpty()) {
            return Map.of();
        }

        return authModule.findByIds(actorIds).entrySet().stream()
                .filter(entry -> entry.getValue() != null && entry.getValue().fullName() != null)
                .collect(Collectors.toMap(Map.Entry::getKey, entry -> entry.getValue().fullName()));
    }

    private Map<UUID, String> tenancyReferenceCodes(List<BillingCycle> cycles) {
        if (cycles.isEmpty()) {
            return Map.of();
        }

        Set<UUID> tenancyIds = cycles.stream()
                .map(BillingCycle::getTenancyId)
                .collect(Collectors.toSet());
        return tenancyModule.findByIds(tenancyIds)
                .entrySet()
                .stream()
                .collect(Collectors.toMap(Map.Entry::getKey, entry -> entry.getValue().referenceCode()));
    }

    /**
     * Tenant phone per tenancy, for search. Owners reach for a phone number more
     * readily than a reference code — it is what they have in their own contacts.
     * Comes off the same {@code findByIds} lookup the reference codes use, so it
     * costs no extra query. Tenancies with no linked user contribute nothing.
     */
    private Map<UUID, String> tenantPhones(List<BillingCycle> cycles) {
        if (cycles.isEmpty()) {
            return Map.of();
        }

        Set<UUID> tenancyIds = cycles.stream()
                .map(BillingCycle::getTenancyId)
                .collect(Collectors.toSet());

        Map<UUID, String> phones = new HashMap<>();
        tenancyModule.findByIds(tenancyIds).forEach((tenancyId, tenancy) -> {
            if (tenancy.tenantPhone() != null) {
                phones.put(tenancyId, tenancy.tenantPhone());
            }
        });

        return phones;
    }

    private Map<RoomDisplayKey, String> roomNumbers(List<BillingCycle> cycles) {
        Map<UUID, Set<UUID>> roomIdsByProperty = cycles.stream()
                .collect(Collectors.groupingBy(
                        BillingCycle::getPropertyId,
                        Collectors.mapping(BillingCycle::getRoomId, Collectors.toSet())));
        Map<RoomDisplayKey, String> roomNumbers = new HashMap<>();
        roomIdsByProperty.forEach((propertyId, roomIds) -> propertyModule.findRoomsForDisplay(propertyId, roomIds)
                .forEach((roomId, room) -> roomNumbers.put(new RoomDisplayKey(propertyId, roomId), room.roomNumber())));
        return roomNumbers;
    }

    private record RoomDisplayKey(UUID propertyId, UUID roomId) {
    }

    private String resolveTenancyReferenceCode(BillingCycle cycle) {
        return getTenancy(cycle.getTenancyId()).referenceCode();
    }

    private String resolveRoomNumber(BillingCycle cycle) {
        try {
            RoomResponse room = propertyModule.getActiveRoom(cycle.getPropertyId(), cycle.getRoomId());
            return room.roomNumber();
        } catch (NotFoundException ex) {
            return null;
        }
    }

    /**
     * Returns the next display order for appending a line item to a cycle.
     */
    private int nextDisplayOrder(UUID billingCycleId) {
        return lineItemRepository.findMaxDisplayOrder(billingCycleId) + 1;
    }

    /**
     * Converts the property's current billing policy into the cycle due date.
     */
    private LocalDate calculateMonthlyDueDate(LocalDate periodStartDate, int rentGraceDays) {
        if (rentGraceDays < 0 || rentGraceDays > BillingCycle.MAX_RENT_GRACE_DAYS) {
            throw new ValidationException(
                    "Rent grace days must be between 0 and " + BillingCycle.MAX_RENT_GRACE_DAYS);
        }

        return periodStartDate.plusDays(rentGraceDays);
    }

    /**
     * Normalizes optional descriptions before storing them on line items.
     */
}
