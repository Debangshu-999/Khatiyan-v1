package com.khatiyan.d_modules.chat.api.dto;

import java.util.UUID;

/**
 * Somebody the reader may start a one-to-one with.
 *
 * <p>{@code existingThreadId} is what stops the picker offering a duplicate: a
 * person already spoken to opens their thread rather than creating a second one.
 */
public record ChatContactResponse(
    UUID userId,
    String name,
    /** OWNER, MANAGER or TENANT — for grouping the picker, not for permissions. */
    String role,
    UUID existingThreadId,
    /** Their profile photo, for the picker's rows (user, 2026-11-29). Null when they have none. */
    String photoUrl
) {
    /** Without the photo, as callers before 2026-11-29 build it. */
    public ChatContactResponse(UUID userId, String name, String role, UUID existingThreadId) {
        this(userId, name, role, existingThreadId, null);
    }
}
