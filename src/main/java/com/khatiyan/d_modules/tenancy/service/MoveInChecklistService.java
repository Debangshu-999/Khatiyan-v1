package com.khatiyan.d_modules.tenancy.service;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.khatiyan.c_shared.exception.NotFoundException;
import com.khatiyan.c_shared.exception.ValidationException;
import com.khatiyan.d_modules.tenancy.api.dto.MoveInChecklistInput;
import com.khatiyan.d_modules.tenancy.api.dto.MoveInChecklistResponse;
import com.khatiyan.d_modules.tenancy.model.MoveInChecklist;
import com.khatiyan.d_modules.tenancy.model.MoveInChecklistItem;
import com.khatiyan.d_modules.tenancy.model.Tenancy;
import com.khatiyan.d_modules.tenancy.repository.MoveInChecklistRepository;
import com.khatiyan.d_modules.tenancy.repository.TenancyRepository;

import lombok.extern.slf4j.Slf4j;

/**
 * The move-in checklist (user, 2026-10-29): recorded with the stay at
 * onboarding, read by its tenant and by management, answered by the tenant.
 */
@Slf4j
@Service
public class MoveInChecklistService {

    private final MoveInChecklistRepository checklists;
    private final TenancyRepository tenancies;
    private final TenancyAccessPolicy access;
    private final Clock clock;
    private final com.khatiyan.d_modules.property.PropertyModule properties;
    private final org.springframework.context.ApplicationEventPublisher events;

    public MoveInChecklistService(MoveInChecklistRepository checklists, TenancyRepository tenancies,
            TenancyAccessPolicy access, Clock clock, com.khatiyan.d_modules.property.PropertyModule properties,
            org.springframework.context.ApplicationEventPublisher events) {
        this.checklists = checklists;
        this.tenancies = tenancies;
        this.access = access;
        this.clock = clock;
        this.properties = properties;
        this.events = events;
    }

    /** What each level means at the stay's property, for whoever reads the checklist. */
    private java.util.List<com.khatiyan.d_modules.property.api.dto.PropertyExitPolicyResponse.DamageLevelView> levels(Tenancy tenancy) {
        return properties.getExitPolicy(tenancy.getPropertyId()).damageLevels();
    }

    /**
     * Records it with the stay, inside the onboarding's own transaction. The
     * onboarding has already checked who may create the stay.
     */
    @Transactional
    public void record(UUID tenancyId, UUID recordedBy, MoveInChecklistInput input) {
        Tenancy tenancy = tenancies.findById(tenancyId).orElseThrow(() -> new NotFoundException("Tenancy", tenancyId));
        if (!tenancy.isMonthly()) {
            throw new ValidationException("A move-in checklist is for monthly stays");
        }
        if (checklists.existsById(tenancyId)) {
            throw new ValidationException("This stay's move-in checklist is already recorded");
        }
        List<MoveInChecklistItem> items = input.items().stream()
                .map(item -> new MoveInChecklistItem(
                        item.name().strip(),
                        item.damageLevel(),
                        conditionOf(item),
                        item.note() == null || item.note().isBlank() ? null : item.note().strip(),
                        item.custom(),
                        item.photoUrls(),
                        item.section()))
                .toList();
        checklists.save(MoveInChecklist.record(tenancyId, recordedBy, clock.instant(), items, input.keysHandedOver()));
        log.info("Move-in checklist recorded tenancyId={} items={} actorUserId={}", tenancyId, items.size(), recordedBy);
    }

    /** Every item's condition, or what an old client's level reads as. */
    private static com.khatiyan.d_modules.tenancy.model.ItemCondition conditionOf(MoveInChecklistInput.ItemInput item) {
        if (item.condition() != null) {
            return item.condition();
        }
        if (item.damageLevel() != null) {
            return com.khatiyan.d_modules.tenancy.model.ItemCondition.fromLevel(item.damageLevel());
        }
        throw new ValidationException("Pick a condition for " + item.name().strip());
    }

    @Transactional(readOnly = true)
    public MoveInChecklistResponse get(UUID viewer, UUID tenancyId) {
        Tenancy tenancy = tenancies.findById(tenancyId).orElseThrow(() -> new NotFoundException("Tenancy", tenancyId));
        boolean isTenant = viewer.equals(tenancy.getUserId());
        if (!isTenant) {
            access.ensureCanViewStays(viewer, tenancy.getPropertyId());
        }
        MoveInChecklist checklist = checklists.findById(tenancyId)
                .orElseThrow(() -> new NotFoundException("Move-in checklist", tenancyId));
        return MoveInChecklistResponse.from(checklist, clock.instant(), isTenant, levels(tenancy));
    }

    /**
     * The checklist when the stay has one, for the screens that offer it only
     * then. Empty, not an error, when none was recorded.
     */
    @Transactional(readOnly = true)
    public java.util.Optional<MoveInChecklistResponse> find(UUID viewer, UUID tenancyId) {
        Tenancy tenancy = tenancies.findById(tenancyId).orElseThrow(() -> new NotFoundException("Tenancy", tenancyId));
        boolean isTenant = viewer.equals(tenancy.getUserId());
        if (!isTenant) {
            access.ensureCanViewStays(viewer, tenancy.getPropertyId());
        }
        return checklists.findById(tenancyId).map(checklist -> MoveInChecklistResponse.from(checklist, clock.instant(), isTenant, levels(tenancy)));
    }

    /** Whether a stay has one, for the screens that offer to open it. */
    @Transactional(readOnly = true)
    public boolean exists(UUID tenancyId) {
        return checklists.existsById(tenancyId);
    }

    /** The tenant disputes items, a reason each (user, 2026-11-21). Management is told. */
    @Transactional
    public MoveInChecklistResponse dispute(UUID tenantUserId, UUID tenancyId,
            com.khatiyan.d_modules.tenancy.api.dto.DisputeMoveInChecklistRequest request) {
        Tenancy tenancy = tenancies.findById(tenancyId).orElseThrow(() -> new NotFoundException("Tenancy", tenancyId));
        if (!tenantUserId.equals(tenancy.getUserId())) {
            throw new ValidationException("Only the tenant can dispute their move-in checklist");
        }
        MoveInChecklist checklist = checklists.findById(tenancyId)
                .orElseThrow(() -> new NotFoundException("Move-in checklist", tenancyId));
        Instant now = clock.instant();
        checklist.dispute(request.items().stream()
                .map(item -> new MoveInChecklist.Dispute(item.index(), item.reason(), item.photoUrl()))
                .toList(), now);
        events.publishEvent(new com.khatiyan.d_modules.tenancy.event.MoveInChecklistDisputedEvent(
                tenancyId, tenantUserId, tenancy.getPropertyId(), request.items().size()));
        log.info("Move-in checklist disputed tenancyId={} items={}", tenancyId, request.items().size());
        return MoveInChecklistResponse.from(checklist, now, true, levels(tenancy));
    }

    /**
     * Management answers every disputed item (user, 2026-11-21): the owner or any
     * manager who may manage the property's stays. The tenant is told.
     */
    @Transactional
    public MoveInChecklistResponse resolve(UUID actorUserId, UUID tenancyId,
            com.khatiyan.d_modules.tenancy.api.dto.ResolveMoveInChecklistRequest request) {
        Tenancy tenancy = tenancies.findById(tenancyId).orElseThrow(() -> new NotFoundException("Tenancy", tenancyId));
        access.ensureCanManageStays(actorUserId, tenancy.getPropertyId());
        MoveInChecklist checklist = checklists.findById(tenancyId)
                .orElseThrow(() -> new NotFoundException("Move-in checklist", tenancyId));
        Instant now = clock.instant();
        boolean closed = checklist.resolve(request.items().stream()
                .map(item -> new MoveInChecklist.Resolution(item.index(), item.condition(), item.photoUrls(), item.note()))
                .toList(), actorUserId, now);
        // The tenant hears once, when the last disputed item is answered (user, 2026-11-22).
        if (closed) {
            events.publishEvent(new com.khatiyan.d_modules.tenancy.event.MoveInChecklistResolvedEvent(
                    tenancyId, tenancy.getUserId(), tenancy.getPropertyId()));
        }
        log.info("Move-in checklist dispute items resolved tenancyId={} actorUserId={} items={} closed={}",
                tenancyId, actorUserId, request.items().size(), closed);
        return MoveInChecklistResponse.from(checklist, now, false, levels(tenancy));
    }

    /** Every open dispute, oldest first, for the sweep (2026-11-27). */
    @Transactional(readOnly = true)
    public List<UUID> allDisputedTenancyIds() {
        return checklists.findAllDisputedTenancyIds();
    }

    /**
     * Management left the dispute unanswered for 48 hours (user, 2026-11-27): it
     * confirms itself with the tenant's version, and both sides are told. True
     * when it lapsed now.
     */
    @Transactional
    public boolean lapseIfDue(UUID tenancyId) {
        MoveInChecklist checklist = checklists.findById(tenancyId).orElse(null);
        if (checklist == null) {
            return false;
        }
        long unanswered = checklist.getItems().stream().filter(item -> item.disputed() && !item.resolved()).count();
        if (!checklist.lapse(clock.instant())) {
            return false;
        }
        Tenancy tenancy = tenancies.findById(tenancyId).orElseThrow(() -> new NotFoundException("Tenancy", tenancyId));
        events.publishEvent(new com.khatiyan.d_modules.tenancy.event.MoveInChecklistLapsedEvent(
                tenancyId, tenancy.getUserId(), tenancy.getPropertyId(), (int) unanswered));
        log.info("Move-in checklist dispute lapsed tenancyId={} unanswered={}", tenancyId, unanswered);
        return true;
    }

    /** Reminds management of an open dispute, every 8 hours (user, 2026-11-27). True when one was sent. */
    @Transactional
    public boolean remindIfDue(UUID tenancyId) {
        MoveInChecklist checklist = checklists.findById(tenancyId).orElse(null);
        Instant now = clock.instant();
        if (checklist == null || !checklist.reminderDue(now)) {
            return false;
        }
        checklist.markReminded(now);
        Tenancy tenancy = tenancies.findById(tenancyId).orElseThrow(() -> new NotFoundException("Tenancy", tenancyId));
        long hoursLeft = Math.max(1, java.time.Duration.between(now, checklist.disputeAnswerBy()).toHours());
        events.publishEvent(new com.khatiyan.d_modules.tenancy.event.MoveInChecklistDisputeReminderEvent(
                tenancyId, tenancy.getUserId(), tenancy.getPropertyId(), hoursLeft));
        log.info("Move-in checklist dispute reminder tenancyId={} hoursLeft={}", tenancyId, hoursLeft);
        return true;
    }

    /** Disputed, or resolved and not yet accepted: no damage against the tenant meanwhile. */
    @Transactional(readOnly = true)
    public boolean frozen(UUID tenancyId) {
        return checklists.findById(tenancyId).map(checklist -> checklist.frozen(clock.instant())).orElse(false);
    }

    /** The property's stays whose dispute waits on management, oldest first. */
    @Transactional(readOnly = true)
    public List<UUID> disputedTenancyIds(UUID propertyId) {
        return checklists.findDisputedTenancyIds(propertyId);
    }

    @Transactional
    public MoveInChecklistResponse respond(UUID tenantUserId, UUID tenancyId, boolean looksRight, String note) {
        Tenancy tenancy = tenancies.findById(tenancyId).orElseThrow(() -> new NotFoundException("Tenancy", tenancyId));
        if (!tenantUserId.equals(tenancy.getUserId())) {
            throw new ValidationException("Only the tenant can answer their move-in checklist");
        }
        MoveInChecklist checklist = checklists.findById(tenancyId)
                .orElseThrow(() -> new NotFoundException("Move-in checklist", tenancyId));
        Instant now = clock.instant();
        checklist.respond(looksRight, note, now);
        log.info("Move-in checklist answered tenancyId={} response={}", tenancyId, checklist.getTenantResponse());
        return MoveInChecklistResponse.from(checklist, now, true, levels(tenancy));
    }
}
