package com.khatiyan.d_modules.notification.service.providers.fcm;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import com.khatiyan.d_modules.notification.model.NotificationPriority;
import com.khatiyan.d_modules.notification.model.PushNotificationCommand;
import com.khatiyan.d_modules.notification.model.PushProvider;
import com.khatiyan.d_modules.notification.model.PushSendResult;
import com.khatiyan.d_modules.notification.service.PushNotificationProvider;

import lombok.extern.slf4j.Slf4j;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Sends push through Firebase Cloud Messaging's v1 API (P4.3, 2026-11-26).
 *
 * <p>One request per phone token: v1 has no multicast. Each answer is read on
 * its own, then the attempt is summed up for {@code PushDeliveryService}:
 * <ul>
 * <li>any phone reached → delivered;</li>
 * <li>else any temporary trouble (busy, quota, an expired sign-in, the network)
 * → try again later;</li>
 * <li>else → failed for good.</li>
 * </ul>
 *
 * <p>A token is reported dead only on {@code UNREGISTERED} (the app is gone from
 * that phone) or {@code SENDER_ID_MISMATCH} (the token belongs to another
 * Firebase project). {@code INVALID_ARGUMENT} is not enough: a mistake in our own
 * payload says the same for every phone, and switching tokens off on it would
 * silence everyone.
 *
 * <p>The message carries {@code notification} so Android shows it itself when
 * the app is closed, on the "khatiyan-alerts" channel the app creates, and {@code data}
 * with the recipient so a tap can mark it read. Nothing personal is logged:
 * not the title, not the body, not the token.
 */
@Slf4j
public class FirebasePushNotificationProvider implements PushNotificationProvider {

    static final String CHANNEL_ID = "khatiyan-alerts";
    private static final JsonMapper JSON = JsonMapper.builder().build();

    private final FcmAccessTokens accessTokens;
    private final RestClient restClient;
    private final String sendUrl;

    public FirebasePushNotificationProvider(FcmServiceAccount account, FcmAccessTokens accessTokens, RestClient restClient) {
        this.accessTokens = accessTokens;
        this.restClient = restClient;
        this.sendUrl = "https://fcm.googleapis.com/v1/projects/" + account.projectId() + "/messages:send";
    }

    @Override
    public PushProvider provider() {
        return PushProvider.FIREBASE;
    }

    @Override
    public PushSendResult send(PushNotificationCommand command) {
        boolean anyDelivered = false;
        boolean anyRetryable = false;
        String lastFailure = "No phone token to send to";
        List<String> dead = new ArrayList<>();

        for (String token : command.providerTokens()) {
            Outcome outcome = sendOne(command, token);
            switch (outcome.kind) {
                case DELIVERED -> anyDelivered = true;
                case DEAD -> {
                    dead.add(token);
                    lastFailure = outcome.reason;
                }
                case RETRYABLE -> {
                    anyRetryable = true;
                    lastFailure = outcome.reason;
                }
                case FAILED -> lastFailure = outcome.reason;
            }
        }

        PushSendResult result = anyDelivered ? PushSendResult.success()
                : anyRetryable ? PushSendResult.retryableFailure(lastFailure)
                : PushSendResult.permanentFailure(lastFailure);
        if (!dead.isEmpty()) {
            log.info("FCM reported gone phones pushNotificationId={} count={}", command.pushNotificationId(), dead.size());
        }
        return result.withDeadTokens(dead);
    }

    private Outcome sendOne(PushNotificationCommand command, String token) {
        String accessToken;
        try {
            accessToken = accessTokens.current();
        } catch (RuntimeException ex) {
            log.warn("FCM sign-in failed pushNotificationId={}", command.pushNotificationId(), ex);
            return new Outcome(Kind.RETRYABLE, "FCM sign-in failed");
        }
        try {
            restClient.post()
                    .uri(sendUrl)
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("Authorization", "Bearer " + accessToken)
                    .body(JSON.writeValueAsString(Map.of("message", message(command, token))))
                    .retrieve()
                    .toBodilessEntity();
            return new Outcome(Kind.DELIVERED, null);
        } catch (RestClientResponseException ex) {
            return classify(command, ex);
        } catch (RestClientException ex) {
            log.warn("FCM unreachable pushNotificationId={}", command.pushNotificationId(), ex);
            return new Outcome(Kind.RETRYABLE, "FCM unreachable");
        }
    }

    private Outcome classify(PushNotificationCommand command, RestClientResponseException ex) {
        int status = ex.getStatusCode().value();
        String errorCode = fcmErrorCode(ex.getResponseBodyAsString());
        String reason = "FCM " + status + (errorCode.isEmpty() ? "" : " " + errorCode);
        log.warn("FCM refused a push pushNotificationId={} status={} errorCode={}",
                command.pushNotificationId(), status, errorCode);

        if ("UNREGISTERED".equals(errorCode) || "SENDER_ID_MISMATCH".equals(errorCode)) {
            return new Outcome(Kind.DEAD, reason);
        }
        if (status == 401) {
            accessTokens.forget();
            return new Outcome(Kind.RETRYABLE, reason);
        }
        if (status == 429 || status >= 500) {
            return new Outcome(Kind.RETRYABLE, reason);
        }
        return new Outcome(Kind.FAILED, reason);
    }

    /** {@code details[].errorCode} of the FcmError entry, or the top-level status. */
    private static String fcmErrorCode(String body) {
        if (body == null || body.isBlank()) {
            return "";
        }
        try {
            JsonNode error = JSON.readTree(body).path("error");
            for (JsonNode detail : error.path("details")) {
                String code = detail.path("errorCode").asString("");
                if (!code.isBlank()) {
                    return code;
                }
            }
            return error.path("status").asString("");
        } catch (RuntimeException ex) {
            return "";
        }
    }

    private static Map<String, Object> message(PushNotificationCommand command, String token) {
        Map<String, Object> notification = new LinkedHashMap<>();
        notification.put("title", command.title());
        if (command.body() != null && !command.body().isBlank()) {
            notification.put("body", command.body());
        }

        Map<String, String> data = new LinkedHashMap<>();
        if (command.recipientId() != null) {
            data.put("recipientId", command.recipientId().toString());
        }
        if (command.category() != null) {
            data.put("category", command.category().name());
        }
        if (command.sourceId() != null) {
            data.put("sourceId", command.sourceId().toString());
        }

        boolean urgent = command.priority() == NotificationPriority.HIGH || command.priority() == NotificationPriority.URGENT;
        Map<String, Object> android = new LinkedHashMap<>();
        android.put("priority", urgent ? "HIGH" : "NORMAL");
        android.put("notification", Map.of("channel_id", CHANNEL_ID));

        Map<String, Object> message = new LinkedHashMap<>();
        message.put("token", token);
        message.put("notification", notification);
        message.put("data", data);
        message.put("android", android);
        return message;
    }

    private enum Kind { DELIVERED, DEAD, RETRYABLE, FAILED }

    private record Outcome(Kind kind, String reason) {
    }
}
