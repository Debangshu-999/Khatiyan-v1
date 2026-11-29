package com.khatiyan.c_shared.upload;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.HexFormat;

import org.junit.jupiter.api.Test;

/**
 * Chat files come down through our server (user, 2026-11-29): Cloudinary refuses
 * PDF delivery on this account, so the server asks its admin download API with
 * a signed request instead of the public link.
 */
class CloudinaryDownloadServiceTest {

    private static final Instant NOW = Instant.parse("2026-11-29T10:00:00Z");

    private static CloudinaryDownloadService service() {
        CloudinaryProperties properties = new CloudinaryProperties();
        properties.setCloudName("demo-cloud");
        properties.setApiKey("key123");
        properties.setApiSecret("secret456");
        return new CloudinaryDownloadService(properties, Clock.fixed(NOW, ZoneOffset.UTC));
    }

    @Test
    void theRawDownloadIsSignedOverPublicIdTimestampAndType() throws Exception {
        String url = service().signedRawDownloadUrl("khatiyan/chat/report one.pdf");

        long timestamp = NOW.getEpochSecond();
        String expected = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-1").digest(
                ("public_id=khatiyan/chat/report one.pdf&timestamp=" + timestamp + "&type=upload" + "secret456")
                        .getBytes(StandardCharsets.UTF_8)));

        assertThat(url).startsWith("https://api.cloudinary.com/v1_1/demo-cloud/raw/download?");
        assertThat(url).contains("public_id=khatiyan%2Fchat%2Freport+one.pdf");
        assertThat(url).contains("timestamp=" + timestamp);
        assertThat(url).contains("type=upload");
        assertThat(url).contains("api_key=key123");
        assertThat(url).contains("signature=" + expected);
        assertThat(url).doesNotContain("secret456");
    }
}
