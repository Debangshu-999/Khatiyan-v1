package com.khatiyan.d_modules.tenancy.api.dto;

import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

/** The items the tenant disputes, a reason each and an optional photo (2026-11-21). */
public record DisputeMoveInChecklistRequest(
        @NotEmpty(message = "Pick at least one item that is not as recorded") @Valid List<Item> items) {

    public record Item(
            int index,
            @Size(max = 300, message = "Keep each reason under 300 characters") String reason,
            String photoUrl) {
    }
}
