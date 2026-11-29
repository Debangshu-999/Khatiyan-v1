package com.khatiyan.d_modules.notification.model;

import java.util.List;

/**
 * Provider-neutral result for one push send attempt.
 *
 * <p>{@code deadTokens} are phone tokens the provider says no longer exist (the
 * app was uninstalled or its data cleared). Delivery switches them off whatever
 * the outcome, so a gone phone is not tried again.
 */
public record PushSendResult(
    boolean delivered,
    boolean retryable,
    String failureReason,
    List<String> deadTokens
) {

    public PushSendResult {
        deadTokens = deadTokens == null ? List.of() : List.copyOf(deadTokens);
    }

    public static PushSendResult success() {
        return new PushSendResult(true, false, null, List.of());
    }

    public static PushSendResult retryableFailure(String failureReason) {
        return new PushSendResult(false, true, failureReason, List.of());
    }

    public static PushSendResult permanentFailure(String failureReason) {
        return new PushSendResult(false, false, failureReason, List.of());
    }

    public PushSendResult withDeadTokens(List<String> tokens) {
        return new PushSendResult(delivered, retryable, failureReason, tokens);
    }
}
