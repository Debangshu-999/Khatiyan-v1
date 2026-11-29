package com.khatiyan.d_modules.tenancy.service;

import com.khatiyan.c_shared.time.AppTime;
import org.springframework.beans.factory.annotation.Autowired;
import java.time.Clock;
import java.util.HashMap;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Lazy;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.khatiyan.c_shared.concurrency.VersionGuard;
import com.khatiyan.a_auth.AuthModule;
import com.khatiyan.c_shared.exception.NotFoundException;
import com.khatiyan.c_shared.reference.ReferenceCodeGenerator;
import com.khatiyan.c_shared.exception.BusinessException;
import com.khatiyan.c_shared.exception.ValidationException;
import com.khatiyan.d_modules.billing.BillingModule;
import com.khatiyan.d_modules.billing.api.dto.BillingCycleResponse;
import com.khatiyan.d_modules.property.PropertyModule;
import com.khatiyan.d_modules.property.api.dto.RoomResponse;
import com.khatiyan.d_modules.tenancy.api.dto.TenancyRoomChangeRequestResponse;
import com.khatiyan.d_modules.tenancy.event.TenancyRoomChangeApprovedEvent;
import com.khatiyan.d_modules.tenancy.event.TenancyRoomChangeExecutedEvent;
import com.khatiyan.d_modules.tenancy.event.TenancyRoomChangeExecutionFailedEvent;
import com.khatiyan.d_modules.tenancy.event.TenancyRoomChangeRejectedEvent;
import com.khatiyan.d_modules.tenancy.event.TenancyRoomChangeRequestedEvent;
import com.khatiyan.d_modules.tenancy.model.Tenancy;
import com.khatiyan.d_modules.tenancy.model.TenancyExitRequest;
import com.khatiyan.d_modules.tenancy.model.TenancyExitRequestStatus;
import com.khatiyan.d_modules.tenancy.model.TenancyRoomChangeRequest;
import com.khatiyan.d_modules.tenancy.model.TenancyRoomChangeRequestStatus;
import com.khatiyan.d_modules.tenancy.repository.TenancyExitRequestRepository;
import com.khatiyan.d_modules.tenancy.repository.TenancyRepository;
import com.khatiyan.d_modules.tenancy.repository.TenancyRoomChangeRequestRepository;

import lombok.extern.slf4j.Slf4j;

/**
 * Handles tenant room-change requests that execute at billing-cycle boundary.
 */
@Slf4j
@Service
public class TenancyRoomChangeRequestService {

    /** The app's clock (user, 2026-11-23): India time until Spring injects the bean, settable in tests. */
    private Clock clock = AppTime.systemClock();

    @Autowired
    void setClock(Clock clock) {
        this.clock = clock;
    }


    private static final ZoneId REQUEST_ZONE = ZoneId.of("Asia/Kolkata");

    private static final List<TenancyRoomChangeRequestStatus> OPEN_STATUSES = List.of(
            TenancyRoomChangeRequestStatus.REQUESTED,
            TenancyRoomChangeRequestStatus.APPROVED);

    private static final List<TenancyExitRequestStatus> EXIT_BLOCKING_STATUSES = List.of(
            TenancyExitRequestStatus.REQUESTED,
            TenancyExitRequestStatus.APPROVED,
            TenancyExitRequestStatus.WITHDRAWAL_REQUESTED);

    private final AuthModule authModule;
    private final ReferenceCodeGenerator referenceCodeGenerator;
    private final TenancyRoomChangeRequestRepository roomChangeRequestRepository;
    private final TenancyExitRequestRepository exitRequestRepository;
    private final TenancyRepository tenancyRepository;
    private final PropertyModule propertyModule;
    private final TenancyAccessPolicy tenancyAccessPolicy;
    private final BillingModule billingModule;
    private final TenancyService tenancyService;
    @SuppressWarnings("unused")
    private final ApplicationEventPublisher eventPublisher;

    public TenancyRoomChangeRequestService(
            AuthModule authModule,
            ReferenceCodeGenerator referenceCodeGenerator,
            TenancyRoomChangeRequestRepository roomChangeRequestRepository,
            TenancyExitRequestRepository exitRequestRepository,
            TenancyRepository tenancyRepository,
            PropertyModule propertyModule,
            TenancyAccessPolicy tenancyAccessPolicy,
            @Lazy BillingModule billingModule,
            TenancyService tenancyService,
            ApplicationEventPublisher eventPublisher) {
        this.authModule = authModule;
        this.referenceCodeGenerator = referenceCodeGenerator;
        this.roomChangeRequestRepository = roomChangeRequestRepository;
        this.exitRequestRepository = exitRequestRepository;
        this.tenancyRepository = tenancyRepository;
        this.propertyModule = propertyModule;
        this.tenancyAccessPolicy = tenancyAccessPolicy;
        this.billingModule = billingModule;
        this.tenancyService = tenancyService;
        this.eventPublisher = eventPublisher;
    }

    @Transactional
    public TenancyRoomChangeRequestResponse requestRoomChange(
            UUID tenantUserId,
            UUID targetRoomId,
            String reason) {
        Tenancy tenancy = getTenantActiveTenancyForUpdate(tenantUserId);
        ensureNoOpenRequest(tenancy.getId());
        ensureNoBlockingExitRequest(tenancy.getId());
        TenancyRoomChangeRequest superseded = roomChangeRequestRepository
                .findFirstByTenancyIdOrderByCreatedAtDesc(tenancy.getId())
                .filter(previous -> previous.allowsReRaiseAt(Instant.now(clock)))
                .orElse(null);

        if (tenancy.getRoomId().equals(targetRoomId)) {
            throw new ValidationException("Target room must be different from current room");
        }

        BillingCycleResponse cycle = billingModule.getCurrentMyRentCycle(
                tenantUserId, LocalDate.now(clock.withZone(REQUEST_ZONE)));
        RoomResponse targetRoom = propertyModule.getActiveRoom(tenancy.getPropertyId(), targetRoomId);
        validateTargetRoom(tenancy, targetRoom);

        TenancyRoomChangeRequest request = TenancyRoomChangeRequest.request(
                referenceCodeGenerator.nextCode("TRC"),
                tenancy.getId(),
                tenancy.getUserId(),
                tenancy.getPropertyId(),
                tenancy.getRoomId(),
                targetRoom.id(),
                cycle.id(),
                cycle.periodEndDate(),
                reason,
                targetRoom.baseRentPaise(),
                superseded);

        TenancyRoomChangeRequest saved = roomChangeRequestRepository.save(request);
        log.info(
                "Tenancy room change requested requestId={} tenancyId={} currentRoomId={} targetRoomId={} effectiveTransferDate={} supersedes={}",
                saved.getId(),
                tenancy.getId(),
                tenancy.getRoomId(),
                targetRoom.id(),
                cycle.periodEndDate(),
                saved.getSupersededRequestId());
        eventPublisher.publishEvent(new TenancyRoomChangeRequestedEvent(
                saved.getId(),
                saved.getReferenceCode(),
                saved.getTenancyId(),
                saved.getTenantUserId(),
                saved.getPropertyId(),
                saved.getCurrentRoomId(),
                saved.getTargetRoomId(),
                saved.getEffectiveTransferDate()));

        return TenancyRoomChangeRequestResponse.from(saved);
    }

    @Transactional
    public TenancyRoomChangeRequestResponse approve(UUID actorUserId, UUID requestId, String adminNotes) {
        TenancyRoomChangeRequest request = getRequest(requestId);
        tenancyAccessPolicy.ensureCanManageRoomChanges(actorUserId, request.getPropertyId());
        // The request as the screen saw it (2026-09-29).
        VersionGuard.claim(request);
        ensureNoBlockingExitRequest(request.getTenancyId());
        ensureTransferDateAhead(request);
        ensureTargetStillAvailable(request);

        request.approve(actorUserId, adminNotes);
        // Hold the bed for the gap between approval and the transfer date.
        // Without this the bed stays available, another tenancy can take it, and
        // the scheduler's re-check then fails the approved move on transfer day.
        propertyModule.reserveRoomSlot(request.getPropertyId(), request.getTargetRoomId());
        log.info(
                "Tenancy room change approved and target bed reserved requestId={} actorUserId={} targetRoomId={}",
                requestId,
                actorUserId,
                request.getTargetRoomId());
        eventPublisher.publishEvent(new TenancyRoomChangeApprovedEvent(
                request.getId(),
                request.getReferenceCode(),
                request.getTenancyId(),
                request.getTenantUserId(),
                request.getPropertyId(),
                request.getTargetRoomId(),
                request.getEffectiveTransferDate()));

        return TenancyRoomChangeRequestResponse.from(request);
    }

    /**
     * Management undoes an approval while its short reversal window is open.
     * The request remains active, but returns to the decision queue and no
     * longer holds the target bed.
     */
    @Transactional
    public TenancyRoomChangeRequestResponse revertApproval(UUID actorUserId, UUID requestId) {
        TenancyRoomChangeRequest request = getRequest(requestId);
        tenancyAccessPolicy.ensureCanManageRoomChanges(actorUserId, request.getPropertyId());
        VersionGuard.claim(request);

        if (tenancyRepository.existsByFutureVacancySourceIdAndActiveTrue(requestId)) {
            throw new ValidationException("This room change has a future tenant booked into the bed it will free");
        }

        request.revertApproval(Instant.now(clock));
        propertyModule.releaseRoomSlotReservation(request.getPropertyId(), request.getTargetRoomId());
        log.info(
                "Tenancy room change approval reverted and target bed released requestId={} actorUserId={} targetRoomId={}",
                requestId,
                actorUserId,
                request.getTargetRoomId());

        return TenancyRoomChangeRequestResponse.from(request);
    }

    @Transactional
    public TenancyRoomChangeRequestResponse reject(UUID actorUserId, UUID requestId, String adminNotes) {
        TenancyRoomChangeRequest request = getRequest(requestId);
        tenancyAccessPolicy.ensureCanManageRoomChanges(actorUserId, request.getPropertyId());
        VersionGuard.claim(request);

        request.reject(actorUserId, adminNotes);
        log.info("Tenancy room change rejected requestId={} actorUserId={}", requestId, actorUserId);
        eventPublisher.publishEvent(new TenancyRoomChangeRejectedEvent(
                request.getId(),
                request.getReferenceCode(),
                request.getTenancyId(),
                request.getTenantUserId(),
                request.getPropertyId(),
                request.getAdminNotes()));

        return TenancyRoomChangeRequestResponse.from(request);
    }

    @Transactional
    public TenancyRoomChangeRequestResponse execute(UUID actorUserId, UUID requestId) {
        TenancyRoomChangeRequest request = getRequest(requestId);
        return executeApprovedRequest(actorUserId, request);
    }

    /** Approved moves due by today that a future booking is waiting on: retried hourly until they run. */
    @Transactional(readOnly = true)
    public List<UUID> findDueBookedRequestIds(LocalDate today, int limit) {
        List<UUID> due = findDueApprovedRequestIds(today, limit);
        return due.isEmpty() ? List.of() : tenancyRepository.findBookedFutureVacancySourceIds(due);
    }

    @Transactional(readOnly = true)
    public List<UUID> findDueApprovedRequestIds(LocalDate today, int limit) {
        int resolvedLimit = limit > 0 ? limit : 50;
        return roomChangeRequestRepository.findDueForExecutionIds(
                TenancyRoomChangeRequestStatus.APPROVED,
                today,
                PageRequest.of(0, resolvedLimit));
    }

    /**
     * Finds room change requests left unreviewed past the review window.
     */
    @Transactional(readOnly = true)
    public List<UUID> findStaleRequestIds(Instant now, int limit) {
        int resolvedLimit = limit > 0 ? limit : 50;
        Instant cutoff = now.minus(Duration.ofDays(TenancyExitRequest.REVIEW_WINDOW_DAYS));

        return roomChangeRequestRepository.findStaleForExpiryIds(
                TenancyRoomChangeRequestStatus.REQUESTED,
                cutoff,
                PageRequest.of(0, resolvedLimit));
    }

    /**
     * Expires one unreviewed room change request.
     *
     * <p>Only REQUESTED requests are touched, so no reserved bed is released by
     * this sweep — an approved room change holds a bed and must be closed
     * deliberately.
     */
    @Transactional
    public void expireStaleRequest(UUID requestId) {
        TenancyRoomChangeRequest request = getRequest(requestId);
        request.expire();

        log.info("Room change request expired unreviewed requestId={} tenancyId={}",
                requestId, request.getTenancyId());
    }

    @Transactional
    public TenancyRoomChangeRequestResponse executeDueApprovedRequest(UUID requestId) {
        TenancyRoomChangeRequest request = getRequest(requestId);
        if (request.getStatus() != TenancyRoomChangeRequestStatus.APPROVED) {
            // Decided some other way since the run picked it up. Nothing to do.
            return TenancyRoomChangeRequestResponse.from(request);
        }

        String blockedReason = scheduledExecutionBlockReason(request);
        if (blockedReason != null) {
            cancelFailedExecution(request, blockedReason);
            return TenancyRoomChangeRequestResponse.from(request);
        }

        // Runs with the owner's authority, like a scheduled exit. It used to run as
        // whoever approved it, re-checking their permissions on transfer day, so a
        // manager removed or downgraded after approving left the move failing every
        // night while it held the bed. The approver stays on the request as the
        // record of who decided it.
        UUID ownerId;
        try {
            ownerId = propertyModule.getActiveProperty(request.getPropertyId()).ownerId();
        } catch (NotFoundException exception) {
            cancelFailedExecution(request, "The property is no longer active.");
            return TenancyRoomChangeRequestResponse.from(request);
        }

        return executeApprovedRequest(ownerId, request);
    }

    /**
     * Cancels an approved move whose scheduled run threw, and tells everyone.
     *
     * <p>A transaction of its own. The run's has rolled back by the time this is
     * called, so the cancellation commits on its own instead of being undone with
     * it.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void closeAfterExecutionFailure(UUID requestId, RuntimeException exception) {
        UUID propertyId = roomChangeRequestRepository.findPropertyIdById(requestId).orElse(null);
        if (propertyId == null) return;
        propertyModule.lockRoomInventory(propertyId);
        TenancyRoomChangeRequest request = roomChangeRequestRepository.findByIdForUpdate(requestId).orElse(null);
        if (request == null
                || request.getStatus() != TenancyRoomChangeRequestStatus.APPROVED
                || request.getExecutedAt() != null) {
            return;
        }

        // A failed transfer cannot silently cancel the only vacancy promised
        // to an incoming tenant. Keep the approved move retryable (hourly, by
        // the booking run) and tell management once, with an action center
        // item, so a person fixes whatever stopped it.
        if (tenancyRepository.existsByFutureVacancySourceIdAndActiveTrue(requestId)) {
            log.error("Booked room change failed and remains approved for retry requestId={}", requestId, exception);
            tenancyService.reportBookedMoveFailed(requestId);
            return;
        }

        // A business refusal explains itself. Anything else is an internal error,
        // and that belongs in the log, not on somebody's phone.
        String reason = exception instanceof BusinessException
                && exception.getMessage() != null
                && !exception.getMessage().isBlank()
                        ? exception.getMessage()
                        : "A system error stopped this room change before anything was changed.";
        cancelFailedExecution(request, reason);
    }

    private void cancelFailedExecution(TenancyRoomChangeRequest request, String reason) {
        if (tenancyRepository.existsByFutureVacancySourceIdAndActiveTrue(request.getId())) {
            log.error("Booked room change could not execute and remains approved requestId={} reason={}",
                    request.getId(), reason);
            tenancyService.reportBookedMoveFailed(request.getId());
            return;
        }
        request.cancelAfterExecutionFailure(Instant.now(clock), reason);
        propertyModule.releaseRoomSlotReservation(request.getPropertyId(), request.getTargetRoomId());
        log.warn(
                "Scheduled room change cancelled and target bed released requestId={} reason={}",
                request.getId(),
                reason);
        eventPublisher.publishEvent(new TenancyRoomChangeExecutionFailedEvent(
                request.getId(),
                request.getReferenceCode(),
                request.getTenancyId(),
                request.getTenantUserId(),
                request.getPropertyId(),
                request.getTargetRoomId(),
                request.getEffectiveTransferDate(),
                reason));
    }

    @Transactional(readOnly = true)
    public List<TenancyRoomChangeRequestResponse> listMine(UUID tenantUserId) {
        return withPlaces(withNames(roomChangeRequestRepository.findByTenantUserId(tenantUserId)));
    }

    @Transactional(readOnly = true)
    public List<TenancyRoomChangeRequestResponse> listForTenancy(UUID actorUserId, UUID tenancyId) {
        Tenancy tenancy = tenancyRepository.findById(tenancyId)
                .orElseThrow(() -> new NotFoundException("Tenancy", tenancyId));
        tenancyAccessPolicy.ensureCanViewRoomChanges(actorUserId, tenancy.getPropertyId());

        return withNames(roomChangeRequestRepository.findByTenancyId(tenancyId));
    }

    @Transactional(readOnly = true)
    public List<TenancyRoomChangeRequestResponse> listForProperty(UUID actorUserId, UUID propertyId) {
        tenancyAccessPolicy.ensureCanViewRoomChanges(actorUserId, propertyId);

        return withNames(roomChangeRequestRepository.findByPropertyId(propertyId));
    }

    /** A property's requests still waiting for a decision. The dashboard counts only these. Same check as the full list. */
    @Transactional(readOnly = true)
    public List<TenancyRoomChangeRequestResponse> listPendingForProperty(UUID actorUserId, UUID propertyId) {
        tenancyAccessPolicy.ensureCanViewRoomChanges(actorUserId, propertyId);

        return withNames(roomChangeRequestRepository.findByPropertyIdAndStatus(
                propertyId, TenancyRoomChangeRequestStatus.REQUESTED));
    }

    /**
     * Closes any open room change for a tenancy that has ended and gives back the
     * bed an approved one was holding. Without this the hold would outlive the
     * tenancy and quietly cost the property a bed forever.
     */
    @Transactional
    public void closeOpenRequestsForEndedTenancy(UUID tenancyId) {
        tenancyRepository.findPropertyIdById(tenancyId).ifPresent(propertyModule::lockRoomInventory);
        for (TenancyRoomChangeRequest request : roomChangeRequestRepository.findByTenancyId(tenancyId)) {
            if (!request.cancelBecauseTenancyEnded()) {
                continue;
            }

            propertyModule.releaseRoomSlotReservation(request.getPropertyId(), request.getTargetRoomId());
            log.info(
                    "Room change cancelled and reserved bed released because tenancy ended requestId={} tenancyId={} targetRoomId={}",
                    request.getId(),
                    tenancyId,
                    request.getTargetRoomId());
        }
    }

    private TenancyRoomChangeRequestResponse executeApprovedRequest(
            UUID actorUserId,
            TenancyRoomChangeRequest request) {
        tenancyAccessPolicy.ensureCanManageRoomChanges(actorUserId, request.getPropertyId());

        if (request.getStatus() != TenancyRoomChangeRequestStatus.APPROVED) {
            throw new ValidationException("Only approved room change requests can be executed");
        }

        if (request.getEffectiveTransferDate().isAfter(LocalDate.now(clock.withZone(REQUEST_ZONE)))) {
            throw new ValidationException("Room change request is not due for execution");
        }

        String blockedReason = scheduledExecutionBlockReason(request);
        if (blockedReason != null) {
            throw new ValidationException(blockedReason);
        }

        // Release our own hold BEFORE the transfer: the transfer publishes
        // TenancyRoomTransferredEvent, whose listener occupies a bed on the
        // target, and occupyOneSlot counts reservations. Holding both would make
        // the room look one bed over capacity and reject the very move the
        // reservation was taken for.
        propertyModule.releaseRoomSlotReservation(request.getPropertyId(), request.getTargetRoomId());
        ensureTargetStillAvailable(request);
        Tenancy tenancy = tenancyService.transferRoom(
                actorUserId,
                request.getTenancyId(),
                request.getTargetRoomId(),
                request.getEffectiveTransferDate(),
                tenancyRepository.existsByFutureVacancySourceIdAndActiveTrue(request.getId()));
        Long rentAmountPaise = tenancy.getRentAmountPaise();
        if (rentAmountPaise == null) {
            throw new ValidationException("Executed room change is missing updated rent amount");
        }

        // The next cycle exists by now: it is generated ten days before it opens,
        // and the move runs at the end of this one. Carried onto the new room and
        // rent here, in the same transaction, or refused if it has already opened.
        billingModule.applyRoomTransferToUpcomingCycles(
                request.getTenancyId(), request.getBillingCycleId(), request.getTargetRoomId(), rentAmountPaise);

        request.markExecuted(rentAmountPaise);
        log.info("Tenancy room change executed requestId={} actorUserId={}", request.getId(), actorUserId);
        eventPublisher.publishEvent(new TenancyRoomChangeExecutedEvent(
                request.getId(),
                request.getReferenceCode(),
                request.getTenancyId(),
                request.getTenantUserId(),
                request.getPropertyId(),
                request.getTargetRoomId(),
                rentAmountPaise));

        return TenancyRoomChangeRequestResponse.from(request);
    }

    /**
     * An approval has to leave the move a night to run in.
     *
     * <p>The run happens shortly after midnight for moves due that day, so a move
     * approved on or after its transfer date would run late, against a billing
     * cycle that has already turned over. A request that has run out of time is
     * rejected and raised again, which gives it a fresh date.
     */
    private void ensureTransferDateAhead(TenancyRoomChangeRequest request) {
        if (!request.getEffectiveTransferDate().isAfter(LocalDate.now(clock.withZone(REQUEST_ZONE)))) {
            throw new ValidationException(
                    "This request's move date has already passed. Reject it and ask the tenant to raise a new"
                            + " room change.");
        }
    }

    private void ensureTargetStillAvailable(TenancyRoomChangeRequest request) {
        Tenancy tenancy = tenancyRepository.findById(request.getTenancyId())
                .orElseThrow(() -> new NotFoundException("Tenancy", request.getTenancyId()));
        RoomResponse targetRoom = propertyModule.getActiveRoom(request.getPropertyId(), request.getTargetRoomId());
        validateTargetRoom(tenancy, targetRoom);
    }

    private void validateTargetRoom(Tenancy tenancy, RoomResponse targetRoom) {
        if (!targetRoom.propertyId().equals(tenancy.getPropertyId())) {
            throw new ValidationException("Target room does not belong to tenancy property");
        }
        if (targetRoom.id().equals(tenancy.getRoomId())) {
            throw new ValidationException("Target room must be different from current room");
        }
        if (!targetRoom.active()) {
            throw new ValidationException("Target room is not active");
        }
        if (!"VACANT".equals(targetRoom.status().name())
                && !"PARTIALLY_OCCUPIED".equals(targetRoom.status().name())) {
            throw new ValidationException("Target room is not available for room change");
        }
        if (targetRoom.availableVacancies() <= 0) {
            throw new ValidationException("Target room has no available vacancy");
        }
        if (targetRoom.baseRentPaise() <= 0) {
            throw new ValidationException("Target room rent must be configured before room change");
        }
    }

    private Tenancy getTenantActiveTenancyForUpdate(UUID tenantUserId) {
        return tenancyRepository.findByUserIdAndActiveTrueForUpdate(tenantUserId)
                .orElseThrow(() -> new NotFoundException("ActiveTenancy", tenantUserId));
    }

    private TenancyRoomChangeRequest getRequest(UUID requestId) {
        UUID propertyId = roomChangeRequestRepository.findPropertyIdById(requestId)
                .orElseThrow(() -> new NotFoundException("TenancyRoomChangeRequest", requestId));
        propertyModule.lockRoomInventory(propertyId);
        return roomChangeRequestRepository.findByIdForUpdate(requestId)
                .orElseThrow(() -> new NotFoundException("TenancyRoomChangeRequest", requestId));
    }

    private void ensureNoOpenRequest(UUID tenancyId) {
        if (roomChangeRequestRepository.findOpenByTenancyId(tenancyId, OPEN_STATUSES).isPresent()) {
            throw new ValidationException(
                    "An active room change request already exists. Open My Requests to review it.");
        }
    }

    private void ensureNoBlockingExitRequest(UUID tenancyId) {
        if (exitRequestRepository.findOpenByTenancyId(tenancyId, EXIT_BLOCKING_STATUSES).isPresent()) {
            throw new ValidationException(
                    "An active exit request must be resolved before a room change request can be raised.");
        }
    }

    /**
     * A stable business reason when an approved move is no longer safe to run,
     * or null when it is. A scheduled run cancels the move with this reason and
     * tells everyone. A manual execute refuses with it.
     */
    private String scheduledExecutionBlockReason(TenancyRoomChangeRequest request) {
        Tenancy tenancy = tenancyRepository.findByIdForUpdate(request.getTenancyId()).orElse(null);
        if (tenancy == null || !tenancy.isCurrentlyActive()) {
            return "The tenancy is no longer active at this property.";
        }
        if (!request.getTenantUserId().equals(tenancy.getUserId())
                || !request.getPropertyId().equals(tenancy.getPropertyId())) {
            return "The request no longer matches the tenant's active property.";
        }
        if (!request.getCurrentRoomId().equals(tenancy.getRoomId())) {
            return "The tenant is no longer in the room recorded on this request.";
        }
        if (exitRequestRepository.findOpenByTenancyId(
                request.getTenancyId(), EXIT_BLOCKING_STATUSES).isPresent()) {
            return "An exit request is open for this tenancy.";
        }
        return null;
    }

    /**
     * Maps requests to responses with tenant and decider names attached, in one
     * batch lookup rather than a query per row.
     */
    private List<TenancyRoomChangeRequestResponse> withNames(List<TenancyRoomChangeRequest> requests) {
        Set<UUID> userIds = new HashSet<>();
        for (TenancyRoomChangeRequest request : requests) {
            userIds.add(request.getTenantUserId());
            if (request.getDecidedByUserId() != null) {
                userIds.add(request.getDecidedByUserId());
            }
        }

        var users = authModule.findByIds(userIds);
        Map<UUID, String> roles = users.entrySet().stream()
                .filter(entry -> entry.getValue().role() != null)
                .collect(Collectors.toMap(Map.Entry::getKey, entry -> entry.getValue().role().name()));
        Map<UUID, String> names = users.entrySet().stream()
                .collect(Collectors.toMap(Map.Entry::getKey, entry -> entry.getValue().fullName()));
        Set<UUID> bookedSourceIds = requests.isEmpty()
                ? Set.of()
                : new HashSet<>(tenancyRepository.findBookedFutureVacancySourceIds(
                        requests.stream().map(TenancyRoomChangeRequest::getId).toList()));

        return requests.stream()
                .map(request -> TenancyRoomChangeRequestResponse.from(
                        request, names, bookedSourceIds.contains(request.getId()), roles))
                .toList();
    }

    /**
     * The property and room names on the tenant's own list (2026-11-11), so a
     * card can say where it was raised. One lookup per property, not per request.
     */
    private List<TenancyRoomChangeRequestResponse> withPlaces(List<TenancyRoomChangeRequestResponse> responses) {
        Set<UUID> propertyIds = new HashSet<>();
        responses.forEach(response -> propertyIds.add(response.propertyId()));
        Map<UUID, String> propertyNames = new HashMap<>();
        propertyModule.findActiveProperties(propertyIds).forEach(property -> propertyNames.put(property.id(), property.name()));
        Map<UUID, Map<UUID, RoomResponse>> rooms = new HashMap<>();
        for (UUID propertyId : propertyIds) {
            Set<UUID> roomIds = new HashSet<>();
            responses.stream().filter(response -> response.propertyId().equals(propertyId)).forEach(response -> { roomIds.add(response.currentRoomId()); roomIds.add(response.targetRoomId()); });
            rooms.put(propertyId, propertyModule.findRoomsForDisplay(propertyId, roomIds));
        }
        return responses.stream().map(response -> {
            Map<UUID, RoomResponse> here = rooms.getOrDefault(response.propertyId(), Map.of());
            return response.withPlaces(propertyNames.get(response.propertyId()), roomNumber(here, response.currentRoomId()), roomNumber(here, response.targetRoomId()));
        }).toList();
    }

    private static String roomNumber(Map<UUID, RoomResponse> rooms, UUID roomId) {
        RoomResponse room = roomId == null ? null : rooms.get(roomId);
        return room == null ? null : room.roomNumber();
    }

}
