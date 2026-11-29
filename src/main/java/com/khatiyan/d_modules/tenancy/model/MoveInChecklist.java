package com.khatiyan.d_modules.tenancy.model;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import com.khatiyan.c_shared.exception.ValidationException;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * The room's condition when a tenant moved in (user, 2026-10-29), recorded at
 * onboarding: each item with its damage level and 1 to 3 photos of it, the keys
 * handed over. The tenant has 48 hours to accept it or note a difference; unanswered,
 * it counts as accepted. One per stay (V6247).
 */
@Entity
@Table(name = "move_in_checklists", schema = "tenancy")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class MoveInChecklist {

    /** How long the tenant has to answer. */
    public static final Duration RESPONSE_WINDOW = Duration.ofHours(48);

    /** How long management has to answer a dispute before it confirms itself (user, 2026-11-27). */
    public static final Duration DISPUTE_WINDOW = Duration.ofHours(48);

    /** How often management is reminded of an unanswered dispute (user, 2026-11-27). */
    public static final Duration DISPUTE_REMINDER_EVERY = Duration.ofHours(8);

    @Id
    @Column(name = "tenancy_id")
    private UUID tenancyId;

    @ElementCollection
    @CollectionTable(name = "move_in_checklist_items", schema = "tenancy", joinColumns = @JoinColumn(name = "tenancy_id"))
    @OrderColumn(name = "display_order")
    private List<MoveInChecklistItem> items = new ArrayList<>();

    @Column(name = "keys_handed_over")
    private Integer keysHandedOver;

    @Column(name = "recorded_by_user_id", nullable = false)
    private UUID recordedByUserId;

    @Column(name = "recorded_at", nullable = false)
    private Instant recordedAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "tenant_response", nullable = false, length = 20)
    private MoveInResponse tenantResponse = MoveInResponse.PENDING;

    @Column(name = "tenant_note", length = 500)
    private String tenantNote;

    @Column(name = "responded_at")
    private Instant respondedAt;

    /** When the tenant disputed it (2026-11-21, V6280). */
    @Column(name = "disputed_at")
    private Instant disputedAt;

    /** When management answered every disputed item. */
    @Column(name = "resolved_at")
    private Instant resolvedAt;

    @Column(name = "resolved_by_user_id")
    private UUID resolvedByUserId;

    /** When management was last reminded of the open dispute (2026-11-27, V6284). */
    @Column(name = "dispute_reminded_at")
    private Instant disputeRemindedAt;

    @Version
    @Column(name = "version", nullable = false)
    private long version;

    public static MoveInChecklist record(UUID tenancyId, UUID recordedBy, Instant at,
            List<MoveInChecklistItem> items, Integer keysHandedOver) {
        if (items == null || items.isEmpty()) {
            throw new ValidationException("Add at least one item to the move-in checklist");
        }
        // Recorded on every checklist, at least one (user, 2026-10-29).
        if (keysHandedOver == null || keysHandedOver < 1) {
            throw new ValidationException("Enter how many keys were handed over, at least 1");
        }
        MoveInChecklist checklist = new MoveInChecklist();
        checklist.tenancyId = tenancyId;
        checklist.recordedByUserId = recordedBy;
        checklist.recordedAt = at;
        checklist.items.addAll(items);
        checklist.keysHandedOver = keysHandedOver;
        return checklist;
    }

    /**
     * The last moment the tenant can answer: 48 hours from the recording, or once a
     * dispute is resolved, 48 hours from the resolution. None while it is disputed.
     */
    public Instant respondBy() {
        if (tenantResponse == MoveInResponse.RESOLVED && resolvedAt != null) {
            return resolvedAt.plus(RESPONSE_WINDOW);
        }
        return recordedAt.plus(RESPONSE_WINDOW);
    }

    /** Unanswered past the window reads as accepted. A dispute never does: it is frozen. */
    public boolean acceptedByDefault(Instant now) {
        return (tenantResponse == MoveInResponse.PENDING || tenantResponse == MoveInResponse.RESOLVED)
                && now.isAfter(respondBy());
    }

    /**
     * Frozen (user, 2026-11-21): disputed, or resolved and not yet accepted. No
     * damage is recorded against the tenant meanwhile.
     */
    public boolean frozen(Instant now) {
        return tenantResponse == MoveInResponse.DISPUTED
                || (tenantResponse == MoveInResponse.RESOLVED && !acceptedByDefault(now));
    }

    /** What the tenant disputes, by its place in the list. */
    public record Dispute(int index, String reason, String photoUrl) {
    }

    /** Management's answer to one disputed item. */
    public record Resolution(int index, ItemCondition condition, java.util.List<String> photoUrls, String note) {
    }

    /**
     * The tenant disputes one or more items, a reason each and a photo if they took
     * one (user, 2026-11-21). One round: only from a checklist they have not answered.
     */
    public void dispute(java.util.List<Dispute> disputes, Instant now) {
        if (tenantResponse != MoveInResponse.PENDING) {
            throw new ValidationException("You have already answered this checklist");
        }
        if (now.isAfter(respondBy())) {
            throw new ValidationException("The 48 hours to answer this checklist have passed. It counts as accepted");
        }
        if (disputes == null || disputes.isEmpty()) {
            throw new ValidationException("Pick at least one item that is not as recorded");
        }
        java.util.Set<Integer> seen = new java.util.HashSet<>();
        for (Dispute dispute : disputes) {
            if (dispute.index() < 0 || dispute.index() >= items.size()) {
                throw new ValidationException("That item is not on this checklist");
            }
            if (!seen.add(dispute.index())) {
                throw new ValidationException("Each item can be disputed once");
            }
            String reason = dispute.reason() == null ? "" : dispute.reason().strip();
            if (reason.isEmpty()) {
                throw new ValidationException("Write why " + items.get(dispute.index()).getName() + " is not as recorded");
            }
            if (reason.length() > 300) {
                throw new ValidationException("Keep each reason under 300 characters");
            }
            String photo = dispute.photoUrl() == null || dispute.photoUrl().isBlank() ? null : dispute.photoUrl().strip();
            items.get(dispute.index()).dispute(reason, photo);
        }
        this.tenantResponse = MoveInResponse.DISPUTED;
        this.disputedAt = now;
        this.respondedAt = now;
    }

    /**
     * Management answers disputed items, one at a time or several at once (user,
     * 2026-11-22). Each is answered once. The dispute closes with the last one: the
     * checklist is then RESOLVED and the tenant's 48 hours start. True when it closed.
     */
    public boolean resolve(java.util.List<Resolution> resolutions, UUID actor, Instant now) {
        if (tenantResponse != MoveInResponse.DISPUTED) {
            throw new ValidationException("This checklist has no open dispute");
        }
        if (resolutions == null || resolutions.isEmpty()) {
            throw new ValidationException("Answer at least one disputed item");
        }
        java.util.Map<Integer, Resolution> byIndex = new java.util.HashMap<>();
        for (Resolution resolution : resolutions) {
            if (byIndex.put(resolution.index(), resolution) != null) {
                throw new ValidationException("Each item can be answered once");
            }
            if (resolution.index() < 0 || resolution.index() >= items.size()) {
                throw new ValidationException("That item is not on this checklist");
            }
            MoveInChecklistItem item = items.get(resolution.index());
            if (!item.disputed()) {
                throw new ValidationException(item.getName() + " was not disputed");
            }
            if (item.resolved()) {
                throw new ValidationException(item.getName() + " is already resolved");
            }
            String note = resolution.note() == null || resolution.note().isBlank() ? null : resolution.note().strip();
            if (note != null && note.length() > 300) {
                throw new ValidationException("Keep each reason under 300 characters");
            }
        }
        for (Resolution resolution : resolutions) {
            String note = resolution.note() == null || resolution.note().isBlank() ? null : resolution.note().strip();
            items.get(resolution.index()).resolve(resolution.condition(), resolution.photoUrls(), note);
        }
        boolean closed = items.stream().filter(MoveInChecklistItem::disputed).allMatch(MoveInChecklistItem::resolved);
        if (closed) {
            this.tenantResponse = MoveInResponse.RESOLVED;
            this.resolvedAt = now;
            this.resolvedByUserId = actor;
        }
        return closed;
    }

    /** The moment management's 48 hours to answer the dispute run out. None unless disputed. */
    public Instant disputeAnswerBy() {
        return disputedAt == null ? null : disputedAt.plus(DISPUTE_WINDOW);
    }

    /**
     * Management left the dispute unanswered for 48 hours (user, 2026-11-27): every
     * disputed item still unanswered takes the tenant's version, and the checklist
     * is confirmed. Items answered before the deadline keep their answer. True when
     * it lapsed now.
     */
    public boolean lapse(Instant now) {
        if (tenantResponse != MoveInResponse.DISPUTED || now.isBefore(disputeAnswerBy())) {
            return false;
        }
        items.stream()
                .filter(item -> item.disputed() && !item.resolved())
                .forEach(MoveInChecklistItem::lapse);
        this.tenantResponse = MoveInResponse.LAPSED;
        this.resolvedAt = now;
        this.resolvedByUserId = null;
        return true;
    }

    /**
     * A reminder to management is due every 8 hours while the dispute is open,
     * before the 48-hour deadline (user, 2026-11-27). A run that was missed sends
     * one catch-up, never one per missed period.
     */
    public boolean reminderDue(Instant now) {
        if (tenantResponse != MoveInResponse.DISPUTED || !now.isBefore(disputeAnswerBy())) {
            return false;
        }
        long period = reminderPeriod(now);
        return period >= 1 && (disputeRemindedAt == null || reminderPeriod(disputeRemindedAt) < period);
    }

    public void markReminded(Instant now) {
        this.disputeRemindedAt = now;
    }

    private long reminderPeriod(Instant at) {
        return Duration.between(disputedAt, at).toMinutes() / DISPUTE_REMINDER_EVERY.toMinutes();
    }

    /** The tenant accepts: a checklist they have not answered, or one whose dispute was resolved. */
    public void accept(Instant now) {
        if (tenantResponse != MoveInResponse.PENDING && tenantResponse != MoveInResponse.RESOLVED) {
            throw new ValidationException(tenantResponse == MoveInResponse.DISPUTED
                    ? "Your dispute is still with the property"
                    : "You have already answered this checklist");
        }
        if (now.isAfter(respondBy())) {
            throw new ValidationException("The 48 hours to answer this checklist have passed. It counts as accepted");
        }
        this.tenantResponse = MoveInResponse.ACCEPTED;
        this.tenantNote = null;
        this.respondedAt = now;
    }

    public void respond(boolean looksRight, String note, Instant now) {
        if (looksRight) {
            accept(now);
            return;
        }
        if (tenantResponse != MoveInResponse.PENDING) {
            throw new ValidationException("You have already answered this checklist");
        }
        if (now.isAfter(respondBy())) {
            throw new ValidationException("The 48 hours to answer this checklist have passed. It counts as accepted");
        }
        if (looksRight) {
            this.tenantResponse = MoveInResponse.ACCEPTED;
            this.tenantNote = null;
        } else {
            String cleaned = note == null ? "" : note.strip();
            if (cleaned.isEmpty()) {
                throw new ValidationException("Write what is different from the checklist");
            }
            this.tenantResponse = MoveInResponse.NOTED;
            this.tenantNote = cleaned;
        }
        this.respondedAt = now;
    }
}
