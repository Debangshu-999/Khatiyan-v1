package com.khatiyan.d_modules.notification.service.providers.fcm;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import com.khatiyan.d_modules.notification.model.NotificationCategory;
import com.khatiyan.d_modules.notification.model.NotificationPriority;
import com.khatiyan.d_modules.notification.model.PushNotificationCommand;
import com.khatiyan.d_modules.notification.model.PushProvider;
import com.khatiyan.d_modules.notification.model.PushSendResult;

class FirebasePushNotificationProviderTest {

    private static final String SEND_URL =
            "https://fcm.googleapis.com/v1/projects/" + FcmTestAccounts.PROJECT_ID + "/messages:send";
    private static final UUID RECIPIENT_ID = UUID.fromString("11111111-1111-1111-1111-111111111111");
    private static final UUID SOURCE_ID = UUID.fromString("22222222-2222-2222-2222-222222222222");

    private MockRestServiceServer server;
    private FirebasePushNotificationProvider provider;
    private int tokenCalls;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        tokenCalls = 0;
        FcmAccessTokens tokens = new FcmAccessTokens(FcmTestAccounts.account(), builder.build(), java.time.Clock.systemUTC()) {
            @Override
            public synchronized String current() {
                tokenCalls++;
                return "ya29.test";
            }
        };
        provider = new FirebasePushNotificationProvider(FcmTestAccounts.account(), tokens, builder.build());
    }

    @Test
    void isTheFirebaseProvider() {
        assertThat(provider.provider()).isEqualTo(PushProvider.FIREBASE);
    }

    @Test
    void sendsOneMessagePerTokenWithTheTapData() {
        server.expect(requestTo(SEND_URL))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("Authorization", "Bearer ya29.test"))
                .andExpect(jsonPath("$.message.token").value("token-a"))
                .andExpect(jsonPath("$.message.notification.title").value("Rent is due"))
                .andExpect(jsonPath("$.message.notification.body").value("₹6,500 for December"))
                .andExpect(jsonPath("$.message.data.recipientId").value(RECIPIENT_ID.toString()))
                .andExpect(jsonPath("$.message.data.category").value("PAYMENT"))
                .andExpect(jsonPath("$.message.data.sourceId").value(SOURCE_ID.toString()))
                .andExpect(jsonPath("$.message.android.priority").value("HIGH"))
                .andExpect(jsonPath("$.message.android.notification.channel_id").value("khatiyan-alerts"))
                .andRespond(withSuccess("{\"name\":\"projects/x/messages/1\"}", MediaType.APPLICATION_JSON));

        PushSendResult result = provider.send(command(NotificationPriority.HIGH, "token-a"));

        assertThat(result.delivered()).isTrue();
        assertThat(result.deadTokens()).isEmpty();
        server.verify();
    }

    @Test
    void sendsNormalPriorityForEverydayAlerts() {
        server.expect(requestTo(SEND_URL))
                .andExpect(jsonPath("$.message.android.priority").value("NORMAL"))
                .andRespond(withSuccess("{}", MediaType.APPLICATION_JSON));

        assertThat(provider.send(command(NotificationPriority.NORMAL, "token-a")).delivered()).isTrue();
        server.verify();
    }

    @Test
    void reportsAnUninstalledPhoneAsDeadButStillDeliversToTheOthers() {
        server.expect(requestTo(SEND_URL))
                .andExpect(jsonPath("$.message.token").value("token-a"))
                .andRespond(withStatus(HttpStatus.NOT_FOUND).contentType(MediaType.APPLICATION_JSON).body(unregistered()));
        server.expect(requestTo(SEND_URL))
                .andExpect(jsonPath("$.message.token").value("token-b"))
                .andRespond(withSuccess("{}", MediaType.APPLICATION_JSON));

        PushSendResult result = provider.send(command(NotificationPriority.NORMAL, "token-a", "token-b"));

        assertThat(result.delivered()).isTrue();
        assertThat(result.deadTokens()).containsExactly("token-a");
        server.verify();
    }

    @Test
    void failsForGoodWhenEveryPhoneIsGone() {
        server.expect(requestTo(SEND_URL))
                .andRespond(withStatus(HttpStatus.NOT_FOUND).contentType(MediaType.APPLICATION_JSON).body(unregistered()));

        PushSendResult result = provider.send(command(NotificationPriority.NORMAL, "token-a"));

        assertThat(result.delivered()).isFalse();
        assertThat(result.retryable()).isFalse();
        assertThat(result.deadTokens()).containsExactly("token-a");
    }

    @Test
    void retriesWhenFirebaseIsBusy() {
        server.expect(requestTo(SEND_URL))
                .andRespond(withStatus(HttpStatus.SERVICE_UNAVAILABLE).contentType(MediaType.APPLICATION_JSON)
                        .body("{\"error\":{\"code\":503,\"status\":\"UNAVAILABLE\",\"message\":\"busy\"}}"));

        PushSendResult result = provider.send(command(NotificationPriority.NORMAL, "token-a"));

        assertThat(result.delivered()).isFalse();
        assertThat(result.retryable()).isTrue();
        assertThat(result.deadTokens()).isEmpty();
    }

    @Test
    void aRejectedMessageNeverSwitchesOffThePhone() {
        // INVALID_ARGUMENT can mean our payload is wrong, and then it would say so
        // for every phone. Turning tokens off on it would silence everyone.
        server.expect(requestTo(SEND_URL))
                .andRespond(withStatus(HttpStatus.BAD_REQUEST).contentType(MediaType.APPLICATION_JSON)
                        .body("{\"error\":{\"code\":400,\"status\":\"INVALID_ARGUMENT\",\"message\":\"bad\","
                                + "\"details\":[{\"@type\":\"type.googleapis.com/google.firebase.fcm.v1.FcmError\","
                                + "\"errorCode\":\"INVALID_ARGUMENT\"}]}}"));

        PushSendResult result = provider.send(command(NotificationPriority.NORMAL, "token-a"));

        assertThat(result.delivered()).isFalse();
        assertThat(result.retryable()).isFalse();
        assertThat(result.deadTokens()).isEmpty();
    }

    @Test
    void anExpiredSignInIsRetriedWithAFreshToken() {
        server.expect(requestTo(SEND_URL))
                .andRespond(withStatus(HttpStatus.UNAUTHORIZED).contentType(MediaType.APPLICATION_JSON)
                        .body("{\"error\":{\"code\":401,\"status\":\"UNAUTHENTICATED\",\"message\":\"expired\"}}"));

        PushSendResult result = provider.send(command(NotificationPriority.NORMAL, "token-a"));

        assertThat(result.retryable()).isTrue();
        assertThat(result.deadTokens()).isEmpty();
    }

    private static String unregistered() {
        return "{\"error\":{\"code\":404,\"status\":\"NOT_FOUND\",\"message\":\"Requested entity was not found.\","
                + "\"details\":[{\"@type\":\"type.googleapis.com/google.firebase.fcm.v1.FcmError\","
                + "\"errorCode\":\"UNREGISTERED\"}]}}";
    }

    private static PushNotificationCommand command(NotificationPriority priority, String... tokens) {
        return new PushNotificationCommand(
                UUID.randomUUID(),
                RECIPIENT_ID,
                UUID.randomUUID(),
                "Rent is due",
                "₹6,500 for December",
                NotificationCategory.PAYMENT,
                priority,
                SOURCE_ID,
                List.of(tokens));
    }
}
