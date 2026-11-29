package com.khatiyan.d_modules.dashboard.api.dto;

import java.util.UUID;

/**
 * An action center item (user, 2026-11-21): a tenant disputed their move-in
 * checklist and it waits on management to resolve. Listed until resolved.
 */
public record MoveInDisputeItem(
    UUID tenancyId,
    String tenantName,
    String roomNumber
) {
}
