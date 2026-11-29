package com.khatiyan.d_modules.verification.aadhaarqr;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.zip.GZIPInputStream;

/**
 * Reads the text an Aadhaar secure QR scans to (user, 2026-11-28).
 *
 * <p>The QR holds one long base-10 number. As bytes, it is gzip; unzipped, it is
 * 0xFF-separated text fields, then the photo, then (in the first version) up to
 * two 32-byte contact hashes, and last a 256-byte RSA signature over everything
 * before it. Reading proves nothing: see {@link AadhaarSecureQrVerifier}.
 */
public final class AadhaarSecureQrDecoder {

    /** The text is not a secure QR: an old unsigned card, another QR, or a misread. */
    public static class NotASecureQr extends RuntimeException {
        public NotASecureQr(String message) {
            super(message);
        }
    }

    static final int SIGNATURE_BYTES = 256;
    /** Text fields in the first secure QR: indicator, reference id, name ... village or town. */
    private static final int FIRST_VERSION_FIELDS = 16;
    /** From V2: the version, the same sixteen, and the mobile's last four digits. */
    private static final int VERSIONED_FIELDS = 18;
    /** Far more than any real QR unzips to, so a hostile number cannot exhaust memory. */
    private static final int MOST_BYTES = 64 * 1024;
    /** Far longer than any real QR's number, read before any arithmetic on it. */
    private static final int MOST_DIGITS = 20_000;

    private AadhaarSecureQrDecoder() {
    }

    public static AadhaarSecureQr decode(String scanned) {
        String text = scanned == null ? "" : scanned.trim();
        if (text.length() < 100 || text.length() > MOST_DIGITS || !text.chars().allMatch(Character::isDigit)) {
            throw new NotASecureQr("Not a secure Aadhaar QR");
        }
        byte[] bytes = unzip(new BigInteger(text).toByteArray());
        if (bytes.length <= SIGNATURE_BYTES) {
            throw new NotASecureQr("Too short for a signed QR");
        }

        byte[] signedData = Arrays.copyOfRange(bytes, 0, bytes.length - SIGNATURE_BYTES);
        byte[] signature = Arrays.copyOfRange(bytes, bytes.length - SIGNATURE_BYTES, bytes.length);

        boolean versioned = signedData.length > 1 && signedData[0] == 'V';
        int fieldCount = versioned ? VERSIONED_FIELDS : FIRST_VERSION_FIELDS;
        // Split only the text fields: the photo after them holds 0xFF bytes of its own.
        List<String> fields = new ArrayList<>();
        int start = 0;
        for (int at = 0; at < signedData.length && fields.size() < fieldCount; at++) {
            if ((signedData[at] & 0xFF) == 0xFF) {
                fields.add(new String(signedData, start, at - start, StandardCharsets.ISO_8859_1));
                start = at + 1;
            }
        }
        if (fields.size() < fieldCount) {
            throw new NotASecureQr("Fewer fields than a secure QR has");
        }

        int hashBytes = versioned ? 0 : 32 * Integer.bitCount(indicator(fields.get(0)) & 3);
        int photoEnd = Math.max(start, signedData.length - hashBytes);
        byte[] photo = Arrays.copyOfRange(signedData, start, photoEnd);

        int base = versioned ? 2 : 1;
        return new AadhaarSecureQr(
                versioned ? fields.get(0) : null,
                fields.get(base),
                fields.get(base + 1),
                fields.get(base + 2),
                fields.get(base + 3),
                versioned ? fields.get(VERSIONED_FIELDS - 1) : null,
                photo,
                List.copyOf(fields),
                signedData,
                signature);
    }

    private static int indicator(String field) {
        try {
            return Integer.parseInt(field.trim());
        } catch (NumberFormatException notANumber) {
            return 0;
        }
    }

    private static byte[] unzip(byte[] zipped) {
        // BigInteger may lead with a sign byte; gzip itself starts 1F 8B.
        int offset = zipped.length > 2 && zipped[0] == 0 && zipped[1] == 0x1F ? 1 : 0;
        try (GZIPInputStream in = new GZIPInputStream(new ByteArrayInputStream(zipped, offset, zipped.length - offset))) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[4096];
            int read;
            while ((read = in.read(buffer)) > 0) {
                out.write(buffer, 0, read);
                if (out.size() > MOST_BYTES) {
                    throw new NotASecureQr("Larger than any secure QR");
                }
            }
            return out.toByteArray();
        } catch (IOException notGzip) {
            throw new NotASecureQr("Not compressed the way a secure QR is");
        }
    }
}
