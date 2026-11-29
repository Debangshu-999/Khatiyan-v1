package com.khatiyan.c_shared.upload;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Duration;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;

import com.khatiyan.c_shared.exception.ValidationException;

import lombok.extern.slf4j.Slf4j;

/**
 * Fetches an uploaded document through Cloudinary's admin download API
 * (user, 2026-11-29).
 *
 * <p>The account refuses PDF delivery on public links ("deny or ACL failure"),
 * so a chat file's own URL cannot be opened. The admin download is signed with
 * the API secret, works whatever the delivery setting, and is only ever called
 * by the server, after it has checked the reader may see the file. The secret
 * never leaves the server: the signed URL is used here and not handed out.
 *
 * <p>No SDK, as with {@link UploadSignatureService}: the signature is a SHA-1
 * over the sorted parameters followed by the secret.
 */
@Slf4j
@Service
public class CloudinaryDownloadService {

    /** Chat files are 5 MB at most; anything past this is not one of ours. */
    private static final long MAX_BYTES = 10L * 1024 * 1024;

    private final CloudinaryProperties properties;
    private final Clock clock;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

    public CloudinaryDownloadService(CloudinaryProperties properties, Clock clock) {
        this.properties = properties;
        this.clock = clock;
    }

    /** The bytes of a raw (document) upload, by its public id. */
    public byte[] downloadRaw(String publicId) {
        if (!properties.isConfigured()) {
            throw new ValidationException("File downloads are not configured on this server");
        }
        HttpRequest request = HttpRequest.newBuilder(URI.create(signedRawDownloadUrl(publicId)))
                .timeout(Duration.ofSeconds(30))
                .GET()
                .build();
        try {
            HttpResponse<byte[]> response = http.send(request, HttpResponse.BodyHandlers.ofByteArray());
            if (response.statusCode() != 200) {
                log.warn("Cloudinary download refused status={} publicId={}", response.statusCode(), publicId);
                throw new IllegalStateException("Cloudinary download refused: " + response.statusCode());
            }
            byte[] body = response.body();
            if (body.length > MAX_BYTES) {
                throw new IllegalStateException("Cloudinary download too large: " + body.length);
            }
            return body;
        } catch (IOException exception) {
            throw new IllegalStateException("Cloudinary download failed", exception);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Cloudinary download interrupted", exception);
        }
    }

    /** The signed admin download URL for a raw upload. Package-visible for the test. */
    String signedRawDownloadUrl(String publicId) {
        long timestamp = clock.instant().getEpochSecond();
        Map<String, String> signed = new TreeMap<>();
        signed.put("public_id", publicId);
        signed.put("timestamp", Long.toString(timestamp));
        signed.put("type", "upload");
        String toSign = signed.entrySet().stream()
                .map(entry -> entry.getKey() + "=" + entry.getValue())
                .collect(Collectors.joining("&"));

        Map<String, String> query = new LinkedHashMap<>(signed);
        query.put("api_key", properties.getApiKey());
        query.put("signature", sha1(toSign + properties.getApiSecret()));
        String encoded = query.entrySet().stream()
                .map(entry -> entry.getKey() + "=" + URLEncoder.encode(entry.getValue(), StandardCharsets.UTF_8))
                .collect(Collectors.joining("&"));
        return "https://api.cloudinary.com/v1_1/" + properties.getCloudName() + "/raw/download?" + encoded;
    }

    private static String sha1(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-1").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException(exception);
        }
    }
}
