package com.khatiyan.d_modules.tenancy.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.khatiyan.c_shared.exception.ValidationException;
import com.khatiyan.d_modules.property.model.DamageLevel;

/**
 * Disputing a move-in checklist (user, 2026-11-21): pick items with a reason
 * each, management answers every one, then the tenant accepts or it counts as
 * accepted 48 hours on. Frozen while disputed.
 */
class MoveInChecklistDisputeTest {

    private static final Instant RECORDED = Instant.parse("2026-11-21T06:00:00Z");
    private static final UUID OWNER = UUID.randomUUID();

    private static MoveInChecklist checklist() {
        return MoveInChecklist.record(UUID.randomUUID(), OWNER, RECORDED, List.of(
                new MoveInChecklistItem("Fan", DamageLevel.D1, ItemCondition.DAMAGED, null, false, List.of("fan.jpg"), MoveInSection.ROOM),
                new MoveInChecklistItem("TV", DamageLevel.NA, ItemCondition.WORKING, null, false, List.of("tv.jpg"), MoveInSection.ROOM)),
                2);
    }

    @Test
    void disputingFreezesTheChecklistAndNeverAutoAccepts() {
        MoveInChecklist checklist = checklist();
        checklist.dispute(List.of(new MoveInChecklist.Dispute(0, "It works, only a scratch", "mine.jpg")), RECORDED.plusSeconds(60));

        assertThat(checklist.getTenantResponse()).isEqualTo(MoveInResponse.DISPUTED);
        assertThat(checklist.getItems().get(0).getDisputeReason()).isEqualTo("It works, only a scratch");
        assertThat(checklist.getItems().get(0).getDisputePhotoUrl()).isEqualTo("mine.jpg");
        assertThat(checklist.getItems().get(1).disputed()).isFalse();
        Instant muchLater = RECORDED.plus(Duration.ofDays(30));
        assertThat(checklist.acceptedByDefault(muchLater)).isFalse();
        assertThat(checklist.frozen(muchLater)).isTrue();
    }

    @Test
    void aDisputeNeedsAnItemAndAReasonForEach() {
        assertThatThrownBy(() -> checklist().dispute(List.of(), RECORDED)).isInstanceOf(ValidationException.class);
        assertThatThrownBy(() -> checklist().dispute(List.of(new MoveInChecklist.Dispute(0, "  ", null)), RECORDED))
                .isInstanceOf(ValidationException.class);
        assertThatThrownBy(() -> checklist().dispute(List.of(new MoveInChecklist.Dispute(5, "No", null)), RECORDED))
                .isInstanceOf(ValidationException.class);
    }

    @Test
    void resolvingCorrectsKeepsTheOriginalAndGivesFortyEightHoursToAccept() {
        MoveInChecklist checklist = checklist();
        checklist.dispute(List.of(new MoveInChecklist.Dispute(0, "It works", null)), RECORDED.plusSeconds(60));
        Instant resolvedAt = RECORDED.plus(Duration.ofDays(5));

        checklist.resolve(List.of(new MoveInChecklist.Resolution(0, ItemCondition.WORKING, List.of("new.jpg"), "Checked, it works")), OWNER, resolvedAt);

        MoveInChecklistItem fan = checklist.getItems().get(0);
        assertThat(fan.condition()).isEqualTo(ItemCondition.WORKING);
        assertThat(fan.getOriginalCondition()).isEqualTo(ItemCondition.DAMAGED);
        assertThat(fan.getPhotoUrls()).containsExactly("new.jpg");
        assertThat(fan.getOriginalPhotoUrls()).containsExactly("fan.jpg");
        assertThat(fan.getResolution()).isEqualTo(DisputeResolution.CORRECTED);
        assertThat(checklist.getTenantResponse()).isEqualTo(MoveInResponse.RESOLVED);
        assertThat(checklist.frozen(resolvedAt.plus(Duration.ofHours(47)))).isTrue();
        assertThat(checklist.acceptedByDefault(resolvedAt.plus(Duration.ofHours(49)))).isTrue();
        assertThat(checklist.frozen(resolvedAt.plus(Duration.ofHours(49)))).isFalse();
    }

    @Test
    void keepingAsRecordedChangesNothingButTheAnswer() {
        MoveInChecklist checklist = checklist();
        checklist.dispute(List.of(new MoveInChecklist.Dispute(0, "It works", null)), RECORDED.plusSeconds(60));
        checklist.resolve(List.of(new MoveInChecklist.Resolution(0, ItemCondition.DAMAGED, null, null)), OWNER, RECORDED.plusSeconds(120));

        MoveInChecklistItem fan = checklist.getItems().get(0);
        assertThat(fan.getResolution()).isEqualTo(DisputeResolution.KEPT);
        assertThat(fan.getOriginalCondition()).isNull();
        assertThat(fan.getPhotoUrls()).containsExactly("fan.jpg");
    }

    @Test
    void onlyDisputedItemsCanBeAnsweredAndAtLeastOne() {
        MoveInChecklist checklist = checklist();
        checklist.dispute(List.of(new MoveInChecklist.Dispute(0, "It works", null)), RECORDED.plusSeconds(60));

        assertThatThrownBy(() -> checklist.resolve(List.of(), OWNER, RECORDED.plusSeconds(120)))
                .isInstanceOf(ValidationException.class);
        assertThatThrownBy(() -> checklist.resolve(List.of(
                        new MoveInChecklist.Resolution(0, ItemCondition.WORKING, null, null),
                        new MoveInChecklist.Resolution(1, ItemCondition.WORKING, null, null)), OWNER, RECORDED.plusSeconds(120)))
                .isInstanceOf(ValidationException.class);
    }

    /** Items are resolved one at a time or in a batch (user, 2026-11-22); the dispute closes with the last one. */
    @Test
    void itemsResolveOneAtATimeAndTheDisputeClosesWithTheLast() {
        MoveInChecklist checklist = checklist();
        checklist.dispute(List.of(
                new MoveInChecklist.Dispute(0, "It works", null),
                new MoveInChecklist.Dispute(1, "Screen cracked", null)), RECORDED.plusSeconds(60));

        boolean closed = checklist.resolve(List.of(new MoveInChecklist.Resolution(0, ItemCondition.DAMAGED, null, null)),
                OWNER, RECORDED.plusSeconds(120));

        assertThat(closed).isFalse();
        assertThat(checklist.getTenantResponse()).isEqualTo(MoveInResponse.DISPUTED);
        assertThat(checklist.getItems().get(0).getResolution()).isEqualTo(DisputeResolution.KEPT);
        assertThat(checklist.getItems().get(1).getResolution()).isNull();
        // Answered once: a resolved item is not answered again.
        assertThatThrownBy(() -> checklist.resolve(List.of(new MoveInChecklist.Resolution(0, ItemCondition.WORKING, null, null)),
                OWNER, RECORDED.plusSeconds(180)))
                .isInstanceOf(ValidationException.class);

        boolean closedNow = checklist.resolve(List.of(new MoveInChecklist.Resolution(1, ItemCondition.BROKEN, null, "Agreed")),
                OWNER, RECORDED.plusSeconds(240));

        assertThat(closedNow).isTrue();
        assertThat(checklist.getTenantResponse()).isEqualTo(MoveInResponse.RESOLVED);
        assertThat(checklist.respondBy()).isEqualTo(RECORDED.plusSeconds(240).plus(java.time.Duration.ofHours(48)));
    }

    @Test
    void oneRoundOnlyAndTheTenantAcceptsAfterTheResolution() {
        MoveInChecklist checklist = checklist();
        checklist.dispute(List.of(new MoveInChecklist.Dispute(0, "It works", null)), RECORDED.plusSeconds(60));
        assertThatThrownBy(() -> checklist.accept(RECORDED.plusSeconds(90))).isInstanceOf(ValidationException.class);
        checklist.resolve(List.of(new MoveInChecklist.Resolution(0, ItemCondition.WORKING, null, null)), OWNER, RECORDED.plusSeconds(120));

        assertThatThrownBy(() -> checklist.dispute(List.of(new MoveInChecklist.Dispute(1, "Again", null)), RECORDED.plusSeconds(180)))
                .isInstanceOf(ValidationException.class);
        checklist.accept(RECORDED.plusSeconds(240));
        assertThat(checklist.getTenantResponse()).isEqualTo(MoveInResponse.ACCEPTED);
        assertThat(checklist.frozen(RECORDED.plusSeconds(300))).isFalse();
    }
}
