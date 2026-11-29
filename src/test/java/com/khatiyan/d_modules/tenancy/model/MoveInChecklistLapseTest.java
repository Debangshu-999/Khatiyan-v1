package com.khatiyan.d_modules.tenancy.model;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.khatiyan.d_modules.property.model.DamageLevel;

/**
 * A dispute the property leaves unanswered (user, 2026-11-27): management is
 * reminded every 8 hours, and 48 hours after the dispute the checklist confirms
 * itself with the tenant's version of every unanswered item.
 */
class MoveInChecklistLapseTest {

    private static final Instant RECORDED = Instant.parse("2026-11-21T06:00:00Z");
    private static final Instant DISPUTED = RECORDED.plus(Duration.ofHours(2));
    private static final UUID OWNER = UUID.randomUUID();

    private static MoveInChecklist disputed() {
        MoveInChecklist checklist = MoveInChecklist.record(UUID.randomUUID(), OWNER, RECORDED, List.of(
                new MoveInChecklistItem("Fan", DamageLevel.D1, ItemCondition.DAMAGED, null, false, List.of("fan.jpg"), MoveInSection.ROOM),
                new MoveInChecklistItem("TV", DamageLevel.NA, ItemCondition.WORKING, null, false, List.of("tv.jpg"), MoveInSection.ROOM),
                new MoveInChecklistItem("Bed", DamageLevel.NA, ItemCondition.WORKING, null, false, List.of("bed.jpg"), MoveInSection.ROOM)),
                2);
        checklist.dispute(List.of(
                new MoveInChecklist.Dispute(0, "It works, only a scratch", null),
                new MoveInChecklist.Dispute(1, "Remote missing", "remote.jpg")), DISPUTED);
        return checklist;
    }

    @Test
    void beforeFortyEightHoursNothingLapses() {
        MoveInChecklist checklist = disputed();

        assertThat(checklist.lapse(DISPUTED.plus(Duration.ofHours(47)))).isFalse();
        assertThat(checklist.getTenantResponse()).isEqualTo(MoveInResponse.DISPUTED);
    }

    @Test
    void afterFortyEightHoursTheTenantsVersionStandsAndTheChecklistIsConfirmed() {
        MoveInChecklist checklist = disputed();
        Instant lapsedAt = DISPUTED.plus(Duration.ofHours(48)).plusSeconds(1);

        assertThat(checklist.lapse(lapsedAt)).isTrue();

        assertThat(checklist.getTenantResponse()).isEqualTo(MoveInResponse.LAPSED);
        assertThat(checklist.getResolvedAt()).isEqualTo(lapsedAt);
        assertThat(checklist.getResolvedByUserId()).isNull();
        assertThat(checklist.getItems().get(0).getResolution()).isEqualTo(DisputeResolution.LAPSED);
        assertThat(checklist.getItems().get(1).getResolution()).isEqualTo(DisputeResolution.LAPSED);
        assertThat(checklist.getItems().get(2).getResolution()).isNull();
        assertThat(checklist.frozen(lapsedAt)).isFalse();
        assertThat(checklist.lapse(lapsedAt.plusSeconds(60))).isFalse();
    }

    @Test
    void itemsManagementAnsweredBeforeTheDeadlineKeepTheirAnswer() {
        MoveInChecklist checklist = disputed();
        checklist.resolve(List.of(new MoveInChecklist.Resolution(0, ItemCondition.WORKING, List.of("new.jpg"), null)),
                OWNER, DISPUTED.plus(Duration.ofHours(10)));

        checklist.lapse(DISPUTED.plus(Duration.ofHours(49)));

        assertThat(checklist.getItems().get(0).getResolution()).isEqualTo(DisputeResolution.CORRECTED);
        assertThat(checklist.getItems().get(1).getResolution()).isEqualTo(DisputeResolution.LAPSED);
    }

    @Test
    void aResolvedChecklistNeverLapses() {
        MoveInChecklist checklist = disputed();
        checklist.resolve(List.of(
                new MoveInChecklist.Resolution(0, ItemCondition.DAMAGED, null, null),
                new MoveInChecklist.Resolution(1, ItemCondition.WORKING, null, null)), OWNER, DISPUTED.plus(Duration.ofHours(5)));

        assertThat(checklist.lapse(DISPUTED.plus(Duration.ofHours(60)))).isFalse();
        assertThat(checklist.getTenantResponse()).isEqualTo(MoveInResponse.RESOLVED);
    }

    @Test
    void managementIsRemindedEveryEightHoursUntilTheDeadline() {
        MoveInChecklist checklist = disputed();

        assertThat(checklist.reminderDue(DISPUTED.plus(Duration.ofHours(7)))).isFalse();
        assertThat(checklist.reminderDue(DISPUTED.plus(Duration.ofHours(8)))).isTrue();
        checklist.markReminded(DISPUTED.plus(Duration.ofHours(8)));
        assertThat(checklist.reminderDue(DISPUTED.plus(Duration.ofHours(15)))).isFalse();
        assertThat(checklist.reminderDue(DISPUTED.plus(Duration.ofHours(16)))).isTrue();
        checklist.markReminded(DISPUTED.plus(Duration.ofHours(16)));
        // A missed run catches up once, not once per missed period.
        assertThat(checklist.reminderDue(DISPUTED.plus(Duration.ofHours(41)))).isTrue();
        checklist.markReminded(DISPUTED.plus(Duration.ofHours(41)));
        assertThat(checklist.reminderDue(DISPUTED.plus(Duration.ofHours(47)))).isFalse();
        // At 48 hours it lapses instead.
        assertThat(checklist.reminderDue(DISPUTED.plus(Duration.ofHours(48)))).isFalse();
    }

    @Test
    void noReminderOnceTheDisputeIsAnswered() {
        MoveInChecklist checklist = disputed();
        checklist.resolve(List.of(
                new MoveInChecklist.Resolution(0, ItemCondition.DAMAGED, null, null),
                new MoveInChecklist.Resolution(1, ItemCondition.WORKING, null, null)), OWNER, DISPUTED.plus(Duration.ofHours(5)));

        assertThat(checklist.reminderDue(DISPUTED.plus(Duration.ofHours(8)))).isFalse();
    }
}
