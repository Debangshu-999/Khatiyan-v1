package com.khatiyan.d_modules.tenancy.api.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import com.khatiyan.d_modules.property.model.DamageLevel;
import com.khatiyan.d_modules.tenancy.model.MoveInChecklist;

/**
 * A stay's move-in checklist, for its tenant and for management.
 *
 * <p>{@code status} adds ACCEPTED_BY_DEFAULT to the stored answer: a checklist
 * the tenant left unanswered for 48 hours reads as accepted.
 */
public record MoveInChecklistResponse(
        UUID tenancyId,
        List<Item> items,
        Integer keysHandedOver,
        Instant recordedAt,
        Instant respondBy,
        String status,
        String tenantNote,
        Instant respondedAt,
        /** True for the stay's tenant while they may still answer. */
        boolean canRespond,
        /** True for the tenant while they may still dispute: one round, before any answer. */
        boolean canDispute,
        /** True for management while a dispute waits on them (2026-11-21). */
        boolean canResolve,
        Instant disputedAt,
        Instant resolvedAt,
        /** NA to D3 and what each means at this property, for the levels shown. */
        List<com.khatiyan.d_modules.property.api.dto.PropertyExitPolicyResponse.DamageLevelView> levels) {

    public record Item(String name, DamageLevel damageLevel, String note, boolean custom, List<String> photoUrls,
            com.khatiyan.d_modules.tenancy.model.MoveInSection section,
            /** Working, Damaged or Broken (2026-11-07). */
            com.khatiyan.d_modules.tenancy.model.ItemCondition condition,
            /** The tenant's dispute of it, when they disputed it (2026-11-21). */
            String disputeReason,
            String disputePhotoUrl,
            /** CORRECTED or KEPT once answered. */
            com.khatiyan.d_modules.tenancy.model.DisputeResolution resolution,
            String resolutionNote,
            /** As first recorded, when it was corrected. */
            com.khatiyan.d_modules.tenancy.model.ItemCondition originalCondition,
            List<String> originalPhotoUrls) {
    }

    public static MoveInChecklistResponse from(MoveInChecklist checklist, Instant now, boolean viewerIsTenant,
            List<com.khatiyan.d_modules.property.api.dto.PropertyExitPolicyResponse.DamageLevelView> levels) {
        boolean byDefault = checklist.acceptedByDefault(now);
        return new MoveInChecklistResponse(
                checklist.getTenancyId(),
                checklist.getItems().stream()
                        .map(item -> new Item(item.getName(), item.getDamageLevel(), item.getNote(), item.isCustom(),
                                List.copyOf(item.getPhotoUrls()), item.getSection(), item.condition(),
                                item.getDisputeReason(), item.getDisputePhotoUrl(), item.getResolution(),
                                item.getResolutionNote(), item.getOriginalCondition(),
                                item.getOriginalPhotoUrls() == null ? null : List.copyOf(item.getOriginalPhotoUrls())))
                        .toList(),
                checklist.getKeysHandedOver(),
                checklist.getRecordedAt(),
                checklist.respondBy(),
                byDefault ? "ACCEPTED_BY_DEFAULT" : checklist.getTenantResponse().name(),
                checklist.getTenantNote(),
                checklist.getRespondedAt(),
                viewerIsTenant && !byDefault && (checklist.getTenantResponse() == com.khatiyan.d_modules.tenancy.model.MoveInResponse.PENDING
                        || checklist.getTenantResponse() == com.khatiyan.d_modules.tenancy.model.MoveInResponse.RESOLVED),
                viewerIsTenant && !byDefault && checklist.getTenantResponse() == com.khatiyan.d_modules.tenancy.model.MoveInResponse.PENDING,
                !viewerIsTenant && checklist.getTenantResponse() == com.khatiyan.d_modules.tenancy.model.MoveInResponse.DISPUTED,
                checklist.getDisputedAt(),
                checklist.getResolvedAt(),
                levels);
    }
}
