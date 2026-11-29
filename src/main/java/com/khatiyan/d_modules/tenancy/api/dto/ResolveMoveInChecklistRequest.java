package com.khatiyan.d_modules.tenancy.api.dto;

import java.util.List;

import com.khatiyan.d_modules.tenancy.model.ItemCondition;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

/**
 * Management's answer to every disputed item (2026-11-21): its condition, new
 * photos when they changed (null keeps the recorded ones), an optional reason.
 */
public record ResolveMoveInChecklistRequest(@NotEmpty @Valid List<Item> items) {

    public record Item(
            int index,
            ItemCondition condition,
            @Size(max = 3, message = "Add at most 3 photos") List<String> photoUrls,
            @Size(max = 300, message = "Keep each reason under 300 characters") String note) {
    }
}
