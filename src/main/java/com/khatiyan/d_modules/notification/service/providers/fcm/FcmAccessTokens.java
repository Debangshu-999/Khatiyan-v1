package com.khatiyan.d_modules.notification.service.providers.fcm;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.Signature;
import java.time.Clock;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.http.MediaType;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Short-lived Google access tokens for FCM, from the service-account key.
 *
 * <p>Google's own "JWT bearer" sign-in, done by hand with the JDK's RSA so the
 * backend needs no Google library: a JWT signed with the account's private key
 * is swapped at the account's token URI for an access token valid about an
 * hour. The token is kept and reused until five minutes before it runs out,
 * and dropped at once when FCM refuses it ({@link #forget()}).
 */
public class FcmAccessTokens {

    static final String SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
    private static final long ASSERTION_SECONDS = 3600;
    private static final long REFRESH_MARGIN_SECONDS = 300;
    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final Base64.Encoder URL = Base64.getUrlEncoder().withoutPadding();

    private final FcmServiceAccount account;
    private final RestClient restClient;
    private final Clock clock;

    private String token;
    private Instant refreshAt = Instant.MIN;

    public FcmAccessTokens(FcmServiceAccount account, RestClient restClient, Clock clock) {
        this.account = account;
        this.restClient = restClient;
        this.clock = clock;
    }

    /** A valid access token, fetched again only when the kept one is near its end. */
    public synchronized String current() {
        Instant now = clock.instant();
        if (token != null && now.isBefore(refreshAt)) {
            return token;
        }
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("grant_type", "urn:ietf:params:oauth:grant-type:jwt-bearer");
        form.add("assertion", assertion(now));
        JsonNode body = restClient.post()
                .uri(account.tokenUri())
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .body(form)
                .retrieve()
                .body(JsonNode.class);
        String fresh = body == null ? "" : body.path("access_token").asString("");
        if (fresh.isBlank()) {
            throw new IllegalStateException("Google returned no access token for FCM");
        }
        long lifetime = body.path("expires_in").asLong(ASSERTION_SECONDS);
        token = fresh;
        refreshAt = now.plusSeconds(lifetime - REFRESH_MARGIN_SECONDS);
        return token;
    }

    /** Drops the kept token, after FCM refused it. */
    public synchronized void forget() {
        token = null;
        refreshAt = Instant.MIN;
    }

    private String assertion(Instant now) {
        Map<String, Object> header = new LinkedHashMap<>();
        header.put("alg", "RS256");
        header.put("typ", "JWT");
        Map<String, Object> claims = new LinkedHashMap<>();
        claims.put("iss", account.clientEmail());
        claims.put("scope", SCOPE);
        claims.put("aud", account.tokenUri());
        claims.put("iat", now.getEpochSecond());
        claims.put("exp", now.getEpochSecond() + ASSERTION_SECONDS);
        String unsigned = URL.encodeToString(JSON.writeValueAsBytes(header)) + "."
                + URL.encodeToString(JSON.writeValueAsBytes(claims));
        try {
            Signature signer = Signature.getInstance("SHA256withRSA");
            signer.initSign(account.privateKey());
            signer.update(unsigned.getBytes(StandardCharsets.US_ASCII));
            return unsigned + "." + URL.encodeToString(signer.sign());
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("Could not sign the FCM sign-in", ex);
        }
    }
}
