package com.khatiyan.d_modules.notification.service.providers.fcm;

import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.NoSuchAlgorithmException;
import java.util.Base64;

/**
 * A throwaway service account for tests: a fresh RSA key in the same JSON shape
 * the Firebase console downloads.
 */
final class FcmTestAccounts {

    static final String TOKEN_URI = "https://oauth2.example.test/token";
    static final String CLIENT_EMAIL = "sender@khatiyan-test.iam.gserviceaccount.com";
    static final String PROJECT_ID = "khatiyan-test";

    private FcmTestAccounts() {
    }

    static KeyPair keyPair() {
        try {
            KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
            generator.initialize(2048);
            return generator.generateKeyPair();
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }

    static String json(KeyPair keyPair) {
        String body = Base64.getMimeEncoder(64, "\n".getBytes()).encodeToString(keyPair.getPrivate().getEncoded());
        String pem = "-----BEGIN PRIVATE KEY-----\n" + body + "\n-----END PRIVATE KEY-----\n";
        return """
                {
                  "type": "service_account",
                  "project_id": "%s",
                  "private_key_id": "abc123",
                  "private_key": "%s",
                  "client_email": "%s",
                  "token_uri": "%s"
                }
                """.formatted(PROJECT_ID, pem.replace("\n", "\\n"), CLIENT_EMAIL, TOKEN_URI);
    }

    static FcmServiceAccount account() {
        return FcmServiceAccount.parse(json(keyPair()));
    }
}
