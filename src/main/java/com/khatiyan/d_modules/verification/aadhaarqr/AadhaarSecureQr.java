package com.khatiyan.d_modules.verification.aadhaarqr;

import java.util.List;

/**
 * What an Aadhaar secure QR holds, as read (user, 2026-11-28). Nothing here is
 * trustworthy until {@link AadhaarSecureQrVerifier} has found UIDAI's signature
 * over {@link #signedData()}.
 *
 * <p>The layout is not published by UIDAI. It is the one open-source readers and
 * a security audit agree on: 0xFF-separated text fields, the photo, optional
 * contact hashes, and a 256-byte RSA signature over every byte before it.
 *
 * @param version         "V2" and later; null for the first secure QR, which had no version field
 * @param referenceId     the last four Aadhaar digits followed by when the QR was made
 * @param mobileLastFour  the registered mobile's last four digits, from V2 on; null before
 * @param photo           the JPEG2000 photo, never stored
 * @param textFields      every text field in order, for a version this reader does not know yet
 */
public record AadhaarSecureQr(
        String version,
        String referenceId,
        String name,
        String dateOfBirth,
        String gender,
        String mobileLastFour,
        byte[] photo,
        List<String> textFields,
        byte[] signedData,
        byte[] signature) {

    /**
     * The address as one line, to prefill the profile (user, 2026-11-28): house,
     * street, landmark, locality, village or town, post office, sub-district,
     * district and state, blanks and repeats dropped. Not the care-of name: that
     * is a relative, not part of where this person lives. Null when none.
     */
    public String address() {
        int base = version != null ? 2 : 1;
        int[] order = {base + 7, base + 12, base + 6, base + 8, base + 14, base + 10, base + 13, base + 5, base + 11};
        java.util.LinkedHashMap<String, String> parts = new java.util.LinkedHashMap<>();
        for (int index : order) {
            if (index < textFields.size()) {
                String part = textFields.get(index) == null ? "" : textFields.get(index).trim();
                if (!part.isEmpty()) {
                    parts.putIfAbsent(part.toLowerCase(java.util.Locale.ROOT), part);
                }
            }
        }
        return parts.isEmpty() ? null : String.join(", ", parts.values());
    }

    /** The six-digit pincode, when the QR carries one. */
    public String pincode() {
        int index = (version != null ? 2 : 1) + 9;
        String pin = index < textFields.size() && textFields.get(index) != null ? textFields.get(index).trim() : "";
        return pin.matches("[0-9]{6}") ? pin : null;
    }

    /** The Aadhaar number's last four digits, the only part of it the QR carries. */
    public String aadhaarLastFour() {
        return referenceId != null && referenceId.length() >= 4 ? referenceId.substring(0, 4) : null;
    }
}
