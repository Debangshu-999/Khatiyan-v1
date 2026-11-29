package com.khatiyan.d_modules.notification.service.providers.fcm;

import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.PrivateKey;
import java.security.spec.PKCS8EncodedKeySpec;
import java.util.Base64;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The Firebase service-account key the backend signs in with (user, 2026-11-26).
 *
 * <p>The JSON file the Firebase console downloads under Settings → Service
 * accounts. It lives outside the repo; {@code FCM_CREDENTIALS_FILE} points at it.
 * Only the four fields below are read.
 *
 * <p>{@code toString} leaves the key out, so the record can never print it.
 */
public record FcmServiceAccount(String projectId, String clientEmail, PrivateKey privateKey, String tokenUri) {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    public static FcmServiceAccount parse(String json) {
        JsonNode node = JSON.readTree(json);
        String projectId = required(node, "project_id");
        String clientEmail = required(node, "client_email");
        String tokenUri = node.path("token_uri").asString("https://oauth2.googleapis.com/token");
        return new FcmServiceAccount(projectId, clientEmail, privateKey(required(node, "private_key")), tokenUri);
    }

    private static String required(JsonNode node, String field) {
        String value = node.path(field).asString("");
        if (value.isBlank()) {
            throw new IllegalStateException("The Firebase service-account file has no " + field);
        }
        return value;
    }

    private static PrivateKey privateKey(String pem) {
        String body = pem
                .replace("-----BEGIN PRIVATE KEY-----", "")
                .replace("-----END PRIVATE KEY-----", "")
                .replaceAll("\\s", "");
        try {
            return KeyFactory.getInstance("RSA").generatePrivate(new PKCS8EncodedKeySpec(Base64.getDecoder().decode(body)));
        } catch (GeneralSecurityException | IllegalArgumentException ex) {
            throw new IllegalStateException("The Firebase service-account key could not be read", ex);
        }
    }

    @Override
    public String toString() {
        return "FcmServiceAccount[projectId=" + projectId + ", clientEmail=" + clientEmail + "]";
    }
}
