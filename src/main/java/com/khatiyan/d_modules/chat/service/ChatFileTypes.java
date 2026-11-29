package com.khatiyan.d_modules.chat.service;

import java.util.Locale;
import java.util.Set;

/**
 * The documents a chat may carry (user, 2026-11-29): PDF, Word, Excel and CSV.
 *
 * <p>The upload signature already limits the formats Cloudinary will take; this
 * is the same rule on the message itself, so a hand-made request cannot attach
 * anything else.
 */
public final class ChatFileTypes {

    private static final Set<String> ALLOWED = Set.of(
            "application/pdf",
            "application/msword",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/vnd.ms-excel",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "text/csv");

    private ChatFileTypes() {
    }

    /** True for a PDF, Word, Excel or CSV content type, parameters ignored. */
    public static boolean allowed(String contentType) {
        if (contentType == null) {
            return false;
        }
        String bare = contentType.split(";", 2)[0].trim().toLowerCase(Locale.ROOT);
        return ALLOWED.contains(bare);
    }
}
