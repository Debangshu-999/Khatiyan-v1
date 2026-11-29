package com.khatiyan.d_modules.notification.service.providers.fcm;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.Signature;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.concurrent.atomic.AtomicReference;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.http.client.MockClientHttpRequest;
import org.springframework.test.web.client.ExpectedCount;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

class FcmAccessTokensTest {

    private static final Instant NOW = Instant.parse("2026-11-26T06:00:00Z");
    private static final JsonMapper JSON = JsonMapper.builder().build();

    @Test
    void signsAJwtBearerAssertionWithTheMessagingScope() throws Exception {
        KeyPair keyPair = FcmTestAccounts.keyPair();
        FcmServiceAccount account = FcmServiceAccount.parse(FcmTestAccounts.json(keyPair));
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        AtomicReference<String> form = new AtomicReference<>();
        server.expect(requestTo(FcmTestAccounts.TOKEN_URI))
                .andExpect(method(HttpMethod.POST))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_FORM_URLENCODED))
                .andExpect(request -> form.set(((MockClientHttpRequest) request).getBodyAsString()))
                .andRespond(withSuccess("{\"access_token\":\"ya29.first\",\"expires_in\":3599,\"token_type\":\"Bearer\"}",
                        MediaType.APPLICATION_JSON));

        String token = new FcmAccessTokens(account, builder.build(), Clock.fixed(NOW, ZoneOffset.UTC)).current();

        assertThat(token).isEqualTo("ya29.first");
        String body = URLDecoder.decode(form.get(), StandardCharsets.UTF_8);
        assertThat(body).contains("grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer");
        String jwt = body.substring(body.indexOf("assertion=") + "assertion=".length()).split("&")[0];
        String[] parts = jwt.split("\\.");
        assertThat(parts).hasSize(3);

        JsonNode header = JSON.readTree(Base64.getUrlDecoder().decode(parts[0]));
        assertThat(header.path("alg").asString()).isEqualTo("RS256");
        JsonNode claims = JSON.readTree(Base64.getUrlDecoder().decode(parts[1]));
        assertThat(claims.path("iss").asString()).isEqualTo(FcmTestAccounts.CLIENT_EMAIL);
        assertThat(claims.path("aud").asString()).isEqualTo(FcmTestAccounts.TOKEN_URI);
        assertThat(claims.path("scope").asString()).isEqualTo("https://www.googleapis.com/auth/firebase.messaging");
        assertThat(claims.path("iat").asLong()).isEqualTo(NOW.getEpochSecond());
        assertThat(claims.path("exp").asLong()).isEqualTo(NOW.getEpochSecond() + 3600);

        Signature verifier = Signature.getInstance("SHA256withRSA");
        verifier.initVerify(keyPair.getPublic());
        verifier.update((parts[0] + "." + parts[1]).getBytes(StandardCharsets.US_ASCII));
        assertThat(verifier.verify(Base64.getUrlDecoder().decode(parts[2]))).isTrue();
        server.verify();
    }

    @Test
    void reusesTheTokenUntilFiveMinutesBeforeItExpires() {
        FcmServiceAccount account = FcmTestAccounts.account();
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(ExpectedCount.once(), requestTo(FcmTestAccounts.TOKEN_URI))
                .andRespond(withSuccess("{\"access_token\":\"ya29.first\",\"expires_in\":3600}", MediaType.APPLICATION_JSON));
        server.expect(ExpectedCount.once(), requestTo(FcmTestAccounts.TOKEN_URI))
                .andRespond(withSuccess("{\"access_token\":\"ya29.second\",\"expires_in\":3600}", MediaType.APPLICATION_JSON));
        MutableClock clock = new MutableClock(NOW);
        FcmAccessTokens tokens = new FcmAccessTokens(account, builder.build(), clock);

        assertThat(tokens.current()).isEqualTo("ya29.first");
        clock.now = NOW.plusSeconds(3600 - 301);
        assertThat(tokens.current()).isEqualTo("ya29.first");
        clock.now = NOW.plusSeconds(3600 - 300);
        assertThat(tokens.current()).isEqualTo("ya29.second");
        server.verify();
    }

    @Test
    void forgetsARejectedToken() {
        FcmServiceAccount account = FcmTestAccounts.account();
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(ExpectedCount.once(), requestTo(FcmTestAccounts.TOKEN_URI))
                .andRespond(withSuccess("{\"access_token\":\"ya29.first\",\"expires_in\":3600}", MediaType.APPLICATION_JSON));
        server.expect(ExpectedCount.once(), requestTo(FcmTestAccounts.TOKEN_URI))
                .andRespond(withSuccess("{\"access_token\":\"ya29.second\",\"expires_in\":3600}", MediaType.APPLICATION_JSON));
        FcmAccessTokens tokens = new FcmAccessTokens(account, builder.build(), Clock.fixed(NOW, ZoneOffset.UTC));

        assertThat(tokens.current()).isEqualTo("ya29.first");
        tokens.forget();
        assertThat(tokens.current()).isEqualTo("ya29.second");
        server.verify();
    }

    private static final class MutableClock extends Clock {
        private Instant now;

        private MutableClock(Instant now) {
            this.now = now;
        }

        @Override
        public java.time.ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(java.time.ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }
}
