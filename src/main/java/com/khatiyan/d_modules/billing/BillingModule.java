package com.khatiyan.d_modules.billing;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.stereotype.Component;

import com.khatiyan.d_modules.billing.api.dto.BillReceiptContactResponse;
import com.khatiyan.d_modules.billing.api.dto.AdjustBillingLineItemRequest;
import com.khatiyan.d_modules.billing.api.dto.BillingCycleLineItemResponse;
import com.khatiyan.d_modules.billing.api.dto.BillingCycleResponse;
import com.khatiyan.d_modules.billing.api.dto.CreateDepositCorrectionRequest;
import com.khatiyan.d_modules.billing.api.dto.CreateDiscountRequest;
import com.khatiyan.d_modules.billing.api.dto.BillingDashboardMonths;
import com.khatiyan.d_modules.billing.api.dto.BillingDashboardSummary;
import com.khatiyan.d_modules.billing.api.dto.BillingMonthSummary;
import com.khatiyan.d_modules.billing.api.dto.CreateExtraChargeRequest;
import com.khatiyan.d_modules.billing.api.dto.CancelOneOffBillRequest;
import com.khatiyan.d_modules.billing.api.dto.CreateOneOffBillRequest;
import com.khatiyan.d_modules.billing.api.dto.DepositAccountResponse;
import com.khatiyan.d_modules.billing.api.dto.CashPaymentCodeResponse;
import com.khatiyan.d_modules.billing.api.dto.ManualPaymentResponse;
import com.khatiyan.d_modules.billing.api.dto.PayeeDetailsResponse;
import com.khatiyan.d_modules.billing.api.dto.PaymentMethodsResponse;
import com.khatiyan.d_modules.billing.api.dto.ApplyExitPolicyRequest;
import com.khatiyan.d_modules.billing.api.dto.RecordManualPaymentRequest;
import com.khatiyan.d_modules.billing.api.dto.UpcomingBillingCycleResponse;
import com.khatiyan.c_shared.api.PageResponse;
import com.khatiyan.d_modules.billing.service.BillingCycleLineItemService;
import com.khatiyan.d_modules.billing.api.dto.PaymentIntentDigestResponse;
import com.khatiyan.d_modules.billing.service.BillingCycleService;
import com.khatiyan.d_modules.billing.service.CashPaymentConfirmationService;
import com.khatiyan.d_modules.billing.service.PaymentIntentService;
import com.khatiyan.d_modules.billing.service.PropertyPaymentDetailsService;
import com.khatiyan.d_modules.billing.service.DepositManagerService;
import com.khatiyan.d_modules.billing.service.ExitSettlementService;
import com.khatiyan.d_modules.tenancy.api.dto.TenancyResponse;

/**
 * Public facade for the billing module.
 *
 * <p>
 * Other modules should depend on this facade instead of billing services or
 * repositories directly. Controllers may still use services while the module is
 * being built, but cross-module calls should come through here.
 */
@Component
public class BillingModule {

    private final BillingCycleService billingCycleService;
    private final BillingCycleLineItemService billingCycleLineItemService;
    private final DepositManagerService depositManagerService;
    private final ExitSettlementService exitSettlementService;
    private final PaymentIntentService paymentIntentService;
    private final CashPaymentConfirmationService cashPaymentConfirmationService;
    private final PropertyPaymentDetailsService propertyPaymentDetailsService;

    public BillingModule(
            BillingCycleService billingCycleService,
            BillingCycleLineItemService billingCycleLineItemService,
            DepositManagerService depositManagerService,
            ExitSettlementService exitSettlementService,
            PaymentIntentService paymentIntentService,
            CashPaymentConfirmationService cashPaymentConfirmationService,
            PropertyPaymentDetailsService propertyPaymentDetailsService) {
        this.billingCycleService = billingCycleService;
        this.billingCycleLineItemService = billingCycleLineItemService;
        this.depositManagerService = depositManagerService;
        this.exitSettlementService = exitSettlementService;
        this.paymentIntentService = paymentIntentService;
        this.cashPaymentConfirmationService = cashPaymentConfirmationService;
        this.propertyPaymentDetailsService = propertyPaymentDetailsService;
    }

    /**
     * The ways a property takes money and whether cash needs the payer's
     * code. Unguarded: for a module that has already established who is
     * asking, as booking has when it records a token.
     */
    public PaymentMethodsResponse paymentMethodsOf(UUID propertyId) {
        return propertyPaymentDetailsService.methodsOf(propertyId);
    }

    /**
     * Where someone pays a property, or null when it takes neither UPI nor a
     * bank transfer. Unguarded, as above. Booking shows it only to a person
     * whose terms are agreed and whose token is owed.
     */
    public PayeeDetailsResponse payeeDetailsOf(UUID propertyId) {
        return propertyPaymentDetailsService.payeeOf(propertyId);
    }

    /**
     * Where a booking token is paid: the bill details, or the token's own
     * where the owner gave some in Payment setup. Null when there is nowhere
     * to pay one. Unguarded, as above.
     */
    public PayeeDetailsResponse bookingTokenPayeeOf(UUID propertyId) {
        return propertyPaymentDetailsService.tokenPayeeOf(propertyId);
    }

    /** The ways a person may record a booking token as paid: UPI, a bank transfer, both or neither. */
    public List<com.khatiyan.d_modules.billing.model.ManualPaymentMethod> bookingTokenMethodsOf(UUID propertyId) {
        return propertyPaymentDetailsService.tokenMethodsOf(propertyId);
    }

    /** Every way a booking token reaches the property, what it records at its desk included. */
    public List<com.khatiyan.d_modules.billing.model.ManualPaymentMethod> bookingTokenAcceptedMethodsOf(
            UUID propertyId) {
        return propertyPaymentDetailsService.tokenAcceptedMethodsOf(propertyId);
    }

    /**
     * Takes a booking token the property already holds off a stay's first
     * bill, as a line of its own. For the booking module, inside the
     * transaction that starts the stay. Returns what was taken off.
     */
    public long applyBookingTokenToFirstBill(UUID tenancyId, long tokenPaise, String receiptCode) {
        return billingCycleLineItemService.applyBookingToken(tenancyId, tokenPaise, receiptCode);
    }

    public BillingCycleResponse createFirstCycle(UUID actorUserId, UUID tenancyId) {
        return billingCycleService.createFirstCycle(actorUserId, tenancyId);
    }

    public List<BillingCycleResponse> listMyCycles(UUID tenantUserId) {
        return billingCycleService.listMyCycles(tenantUserId);
    }

    /**
     * Property-scoped billing rollup for the owner action center.
     */
    public BillingDashboardSummary getPropertyBillingSummary(UUID actorUserId, UUID propertyId) {
        return billingCycleService.getPropertyBillingSummary(actorUserId, propertyId);
    }

    /** Unchecked rollup for the owner dashboard, which gates itself. */
    public BillingDashboardSummary getPropertyBillingSummaryForDashboard(UUID propertyId) {
        return billingCycleService.getPropertyBillingSummaryForDashboard(propertyId);
    }

    public BillingMonthSummary getPropertyMonthSummary(UUID actorUserId, UUID propertyId, String month) {
        return billingCycleService.getPropertyMonthSummary(actorUserId, propertyId, month);
    }

    /** Unchecked month rollup for the owner dashboard and P&L. */
    public BillingMonthSummary getPropertyMonthSummaryForDashboard(UUID propertyId, String month) {
        return billingCycleService.getPropertyMonthSummaryForDashboard(propertyId, month);
    }

    public List<BillingCycleResponse> listPropertyCycles(UUID actorUserId, UUID propertyId, String query, String month) {
        return billingCycleService.listPropertyCycles(actorUserId, propertyId, query, month);
    }

    /** The bills paid today, for Home's Payments today screen. */
    public List<BillingCycleResponse> listPropertyCyclesPaidToday(UUID actorUserId, UUID propertyId) {
        return billingCycleService.listPropertyCyclesPaidToday(actorUserId, propertyId);
    }

    /** Last month's totals and this month's rent bills, for the owner dashboard, which gates itself. */
    public BillingDashboardMonths getPropertyDashboardMonths(UUID propertyId, LocalDate monthStart) {
        return billingCycleService.getPropertyDashboardMonths(propertyId, monthStart);
    }

    public PageResponse<UpcomingBillingCycleResponse> listUpcomingPropertyCycles(
            UUID actorUserId,
            UUID propertyId,
            String month,
            int page,
            int size) {
        return billingCycleService.listUpcomingPropertyCycles(actorUserId, propertyId, month, page, size);
    }

    public String exportPropertyCyclesCsv(UUID actorUserId, UUID propertyId, String month) {
        return billingCycleService.exportPropertyCyclesCsv(actorUserId, propertyId, month);
    }

    public int generateClosedMonthlyReports(LocalDate today) {
        return billingCycleService.generateClosedMonthlyReports(today);
    }

    /**
     * Owner/manager records an offline payment and marks the cycle paid.
     *
     * <p>Cash needs the tenant's code. Every other method records as before.
     */
    public ManualPaymentResponse recordManualPayment(
            UUID actorUserId,
            UUID billingCycleId,
            RecordManualPaymentRequest request) {
        return cashPaymentConfirmationService.record(actorUserId, billingCycleId, request);
    }

    /** Sends the bill's tenant a code confirming a cash payment at its current total. */
    public CashPaymentCodeResponse sendCashPaymentCode(UUID actorUserId, UUID billingCycleId, String requestIpAddress) {
        return cashPaymentConfirmationService.sendCode(actorUserId, billingCycleId, requestIpAddress);
    }

    public byte[] renderReceiptPdf(UUID actorUserId, UUID billingCycleId) {
        return billingCycleService.renderReceiptPdf(actorUserId, billingCycleId);
    }

    /** The receipt letterhead's contact, for the in-app receipt: the same the PDF prints. */
    public BillReceiptContactResponse receiptContact(UUID actorUserId, UUID billingCycleId) {
        return billingCycleService.receiptContact(actorUserId, billingCycleId);
    }

    /** One bill by id, for the owner or a manager who can view billing. */
    public BillingCycleResponse getViewableCycle(UUID actorUserId, UUID billingCycleId) {
        return billingCycleService.getViewableCycleResponse(actorUserId, billingCycleId);
    }

    public List<ManualPaymentResponse> listManualPayments(UUID actorUserId, UUID billingCycleId) {
        return billingCycleService.listManualPayments(actorUserId, billingCycleId);
    }

    public List<BillingCycleResponse> listMyTenancyCycles(UUID tenantUserId, UUID tenancyId) {
        return billingCycleService.listMyTenancyCycles(tenantUserId, tenancyId);
    }

    public List<BillingCycleResponse> listManagedTenancyCycles(UUID actorUserId, UUID tenancyId) {
        return billingCycleService.listManagedTenancyCycles(actorUserId, tenancyId);
    }

    public List<BillingCycleLineItemResponse> listManagedTenancyLineItems(UUID actorUserId, UUID tenancyId) {
        return billingCycleLineItemService.listManagedTenancyLineItems(actorUserId, tenancyId);
    }

    public List<BillingCycleLineItemResponse> listMyTenancyLineItems(UUID tenantUserId, UUID tenancyId) {
        return billingCycleLineItemService.listMyTenancyLineItems(tenantUserId, tenancyId);
    }

    public BillingCycleResponse getLatestManagedTenancyCycle(UUID actorUserId, UUID tenancyId) {
        return billingCycleService.getLatestManagedTenancyCycle(actorUserId, tenancyId);
    }

    /**
     * The end date of the cycle {@code extraCycles} after the one starting on
     * {@code currentPeriodStart}, anchored on the tenancy's billing day.
     *
     * <p>Exposed because cycle arithmetic belongs to billing: adding months to a
     * cycle *end* would clamp and drift, so the caller cannot safely do this for
     * itself. Tenancy uses it to turn "two months' notice" into a real date.
     *
     * @param extraCycles 0 for the current cycle's end, 1 for the next, and so on
     */
    public LocalDate periodEndAfterCycles(UUID tenancyId, LocalDate currentPeriodStart, int extraCycles) {
        return billingCycleService.periodEndAfterCycles(tenancyId, currentPeriodStart, extraCycles);
    }

    public BillingCycleResponse getLatestMyCycle(UUID tenantUserId) {
        return billingCycleService.getLatestMyCycle(tenantUserId);
    }

    public BillingCycleResponse getCurrentMyRentCycle(UUID tenantUserId, LocalDate onDate) {
        return billingCycleService.getCurrentMyRentCycle(tenantUserId, onDate);
    }

    /**
     * Moves the rent cycles generated after {@code raisedAgainstCycleId} to the
     * tenant's new room and rent, or refuses if one has already opened.
     * Authorization belongs to the caller.
     */
    public void applyRoomTransferToUpcomingCycles(
            UUID tenancyId,
            UUID raisedAgainstCycleId,
            UUID newRoomId,
            long newRentAmountPaise) {
        billingCycleService.applyRoomTransferToUpcomingCycles(
                tenancyId, raisedAgainstCycleId, newRoomId, newRentAmountPaise);
    }

    /** A bill's short code (BIL-), for messages that must never show its id. */
    public Optional<String> findCycleReferenceCode(UUID billingCycleId) {
        return billingCycleService.findReferenceCode(billingCycleId);
    }

    public BillingCycleResponse getMyCycle(UUID tenantUserId, UUID billingCycleId) {
        return billingCycleService.getMyCycle(tenantUserId, billingCycleId);
    }

    public BillingCycleResponse refreshMyCycle(UUID tenantUserId, UUID billingCycleId) {
        return billingCycleService.refreshMyCycle(tenantUserId, billingCycleId);
    }

    public BillingCycleResponse refreshManagedCycle(UUID actorUserId, UUID billingCycleId) {
        return billingCycleService.refreshManagedCycle(actorUserId, billingCycleId);
    }

    public List<BillingCycleResponse> findCyclesDueTodayForReminders(LocalDate today) {
        return billingCycleService.findCyclesDueTodayForReminders(today);
    }

    public List<BillingCycleResponse> findCyclesDueBetweenForReminders(LocalDate startDate, LocalDate endDate) {
        return billingCycleService.findCyclesDueBetweenForReminders(startDate, endDate);
    }

    public List<BillingCycleResponse> findOverdueCyclesForReminders() {
        return billingCycleService.findOverdueCyclesForReminders();
    }

    public BillingCycleResponse addExtraCharge(
            UUID actorUserId,
            UUID billingCycleId,
            List<CreateExtraChargeRequest> requests) {
        return billingCycleLineItemService.addExtraCharge(actorUserId, billingCycleId, requests);
    }

    public BillingCycleResponse addExtraChargeForTenancy(
            UUID actorUserId,
            UUID tenancyId,
            List<CreateExtraChargeRequest> requests) {
        return billingCycleLineItemService.addExtraChargeForTenancy(actorUserId, tenancyId, requests);
    }

    public BillingCycleResponse createOneOffBill(
            UUID actorUserId,
            UUID tenancyId,
            CreateOneOffBillRequest request) {
        return billingCycleService.createOneOffBill(actorUserId, tenancyId, request);
    }

    /** Waives the late fee on an overdue bill. Overdue only; see the service. */
    public BillingCycleResponse removeLateFee(UUID actorUserId, UUID billingCycleId) {
        return billingCycleService.removeLateFee(actorUserId, billingCycleId);
    }

    public BillingCycleResponse cancelOneOffBill(
            UUID actorUserId,
            UUID billingCycleId,
            CancelOneOffBillRequest request) {
        return billingCycleService.cancelOneOffBill(actorUserId, billingCycleId, request);
    }

    public BillingCycleResponse addDiscount(
            UUID actorUserId,
            UUID billingCycleId,
            CreateDiscountRequest request) {
        return billingCycleLineItemService.addDiscount(actorUserId, billingCycleId, request);
    }

    public BillingCycleResponse addDiscountForTenancy(
            UUID actorUserId,
            UUID tenancyId,
            CreateDiscountRequest request) {
        return billingCycleLineItemService.addDiscountForTenancy(actorUserId, tenancyId, request);
    }

    public BillingCycleResponse adjustLineItem(
            UUID actorUserId,
            UUID billingCycleId,
            UUID lineItemId,
            AdjustBillingLineItemRequest request) {
        return billingCycleLineItemService.adjustLineItem(actorUserId, billingCycleId, lineItemId, request);
    }

    public BillingCycleResponse clearLineItem(UUID actorUserId, UUID billingCycleId, UUID lineItemId) {
        return billingCycleLineItemService.clearLineItem(actorUserId, billingCycleId, lineItemId);
    }

    public BillingCycleResponse adjustLineItemFromDeposit(
            UUID actorUserId,
            UUID billingCycleId,
            UUID lineItemId,
            AdjustBillingLineItemRequest request) {
        return billingCycleLineItemService.adjustLineItemFromDeposit(actorUserId, billingCycleId, lineItemId, request);
    }

    public BillingCycleResponse adjustLineItemToBill(
            UUID actorUserId,
            UUID billingCycleId,
            UUID lineItemId,
            AdjustBillingLineItemRequest request) {
        return billingCycleLineItemService.adjustLineItemToBill(actorUserId, billingCycleId, lineItemId, request);
    }

    public BillingCycleLineItemResponse adjustPendingLineItem(
            UUID actorUserId,
            UUID tenancyId,
            UUID lineItemId,
            AdjustBillingLineItemRequest request) {
        return billingCycleLineItemService.adjustPendingLineItem(actorUserId, tenancyId, lineItemId, request);
    }

    public BillingCycleLineItemResponse clearPendingLineItem(
            UUID actorUserId,
            UUID tenancyId,
            UUID lineItemId) {
        return billingCycleLineItemService.clearPendingLineItem(actorUserId, tenancyId, lineItemId);
    }

    public BillingCycleLineItemResponse adjustPendingLineItemFromDeposit(
            UUID actorUserId,
            UUID tenancyId,
            UUID lineItemId,
            AdjustBillingLineItemRequest request) {
        return billingCycleLineItemService.adjustPendingLineItemFromDeposit(
                actorUserId,
                tenancyId,
                lineItemId,
                request);
    }

    public BillingCycleLineItemResponse adjustPendingLineItemToBill(
            UUID actorUserId,
            UUID tenancyId,
            UUID lineItemId,
            AdjustBillingLineItemRequest request) {
        return billingCycleLineItemService.adjustPendingLineItemToBill(actorUserId, tenancyId, lineItemId, request);
    }

    public DepositAccountResponse getMyActiveDepositAccount(UUID tenantUserId) {
        return depositManagerService.getMyActiveDepositAccount(tenantUserId);
    }

    public DepositAccountResponse getMyDepositAccountForTenancy(UUID tenantUserId, UUID tenancyId) {
        return depositManagerService.getMyDepositAccountForTenancy(tenantUserId, tenancyId);
    }

    public DepositAccountResponse getManagedDepositAccount(UUID actorUserId, UUID tenancyId) {
        return depositManagerService.getForManagedTenancy(actorUserId, tenancyId);
    }

    /**
     * UPI payment claims waiting on the owner — the Live digest tile.
     *
     * <p>Unguarded like the other {@code ...ForDashboard} reads: the dashboard
     * has already established who is looking before it assembles anything, and
     * re-checking per counter would be a query per card for a known answer.
     */
    public PaymentIntentDigestResponse getPaymentIntentDigestForDashboard(UUID propertyId) {
        return paymentIntentService.digestFor(propertyId);
    }

    /** Count of deposit accounts awaiting settlement on a property (action center). */
    public long countPropertyDepositsPendingSettlement(UUID propertyId) {
        return depositManagerService.countByPropertyAndStatus(
                propertyId, com.khatiyan.d_modules.billing.model.DepositAccountStatus.PENDING_SETTLEMENT);
    }

    public com.khatiyan.c_shared.api.PageResponse<DepositAccountResponse> listPropertyDepositAccounts(
            UUID actorUserId,
            UUID propertyId,
            String query,
            com.khatiyan.d_modules.billing.model.DepositAccountStatus status,
            int page,
            int size) {
        return depositManagerService.listForManagedProperty(actorUserId, propertyId, query, status, page, size);
    }

    public DepositAccountResponse addDepositCorrection(
            UUID actorUserId,
            UUID tenancyId,
            CreateDepositCorrectionRequest request) {
        return depositManagerService.addCorrection(actorUserId, tenancyId, request);
    }

    public DepositAccountResponse deductDepositCorrection(
            UUID actorUserId,
            UUID tenancyId,
            CreateDepositCorrectionRequest request) {
        return depositManagerService.deductCorrection(actorUserId, tenancyId, request);
    }

    public DepositAccountResponse settleDeposit(UUID actorUserId, UUID tenancyId, String reason) {
        return depositManagerService.settleDeposit(actorUserId, tenancyId, reason);
    }

    /**
     * Settles a deposit with selected property damage charges + custom charges,
     * then closes the account. Used by the on-spot settlement screen.
     */
    /** Closes a deposit marked not refundable at exit, paying out nothing. */
    public DepositAccountResponse closeDepositUnpaid(UUID actorUserId, UUID tenancyId, String reason) {
        return depositManagerService.closeDepositUnpaid(actorUserId, tenancyId, reason);
    }

    /**
     * Applies everything the end-tenancy screen decided — the early-exit charge,
     * the damage assessment, the deposit's fate — as one transaction, and parks
     * the deposit in PENDING_SETTLEMENT carrying that decision.
     *
     * <p>Must be called before the tenancy is marked ended, so a deduction the
     * deposit cannot cover aborts the exit rather than stranding it half-applied.
     */
    public void applyExitPolicy(
            UUID actorUserId, UUID tenancyId, UUID propertyId, ApplyExitPolicyRequest request) {
        exitSettlementService.applyExitPolicy(actorUserId, tenancyId, propertyId, request);
    }

    public BillingCycleResponse recordPaymentSuccess(UUID actorUserId, UUID billingCycleId, long paidAmountPaise) {
        return billingCycleService.recordPaymentSuccess(actorUserId, billingCycleId, paidAmountPaise);
    }

    public BillingCycleResponse recordMyPaymentSuccess(UUID tenantUserId, UUID billingCycleId, long paidAmountPaise) {
        return billingCycleService.recordMyPaymentSuccess(tenantUserId, billingCycleId, paidAmountPaise);
    }

    public BillingCycleResponse preparePrematureExitBilling(UUID actorUserId, UUID tenancyId) {
        BillingCycleResponse cycle = billingCycleService.getLatestManagedTenancyCycle(actorUserId, tenancyId);

        return cycle;
    }

    public BillingCycleResponse applyExitApprovalTotal(
            UUID actorUserId,
            UUID tenancyId,
            Long approvedTotalAmountPaise) {
        return billingCycleService.applyExitApprovalTotal(actorUserId, tenancyId, approvedTotalAmountPaise);
    }

    /**
     * Charges an approved early-exit penalty onto the current bill, or as a new
     * one-off bill if the current cycle is already paid.
     */
    public BillingCycleResponse applyEarlyExitPenalty(UUID actorUserId, UUID tenancyId, long penaltyPaise) {
        return billingCycleService.applyEarlyExitPenalty(actorUserId, tenancyId, penaltyPaise);
    }

    public DepositAccountResponse deductDepositForExitApproval(
            UUID actorUserId,
            UUID tenancyId,
            Long amountPaise) {
        return depositManagerService.deductForExitApproval(actorUserId, tenancyId, amountPaise);
    }

    public BillingCycleResponse ensureLatestCyclePaidForExit(UUID actorUserId, UUID tenancyId) {
        return billingCycleService.ensureLatestCyclePaidForExit(actorUserId, tenancyId);
    }

    public BillingCycleResponse initializeStartedTenancy(UUID actorUserId, TenancyResponse tenancy) {
        return billingCycleService.createFirstCycle(actorUserId, tenancy.id());
    }
}
