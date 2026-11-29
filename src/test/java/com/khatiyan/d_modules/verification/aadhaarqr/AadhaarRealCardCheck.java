package com.khatiyan.d_modules.verification.aadhaarqr;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;

/**
 * A real Aadhaar, checked by hand on the developer's own machine (user,
 * 2026-11-28). Runs only when {@code AADHAAR_FILE} names a photo of the card's
 * QR side or the e-Aadhaar PDF ({@code AADHAAR_PDF_PASSWORD} for its password),
 * kept in the git-ignored {@code aadhaar-check} folder, never committed.
 *
 * <p>Prints nothing that identifies the holder: no name, date of birth, number,
 * address or photo. Only whether the QR could be read, whether UIDAI's
 * signature checks out, which certificate signed it, and the shape of the data.
 */
@EnabledIfEnvironmentVariable(named = "AADHAAR_FILE", matches = ".+")
class AadhaarRealCardCheck {

    @Test
    void aRealCardCarriesUidaisSignature() throws Exception {
        byte[] file = Files.readAllBytes(Path.of(System.getenv("AADHAAR_FILE")));
        long started = System.nanoTime();
        String scanned;
        try {
            scanned = AadhaarQrFileReader.read(file, System.getenv("AADHAAR_PDF_PASSWORD"));
        } catch (AadhaarQrFileReader.NoQrFound notFound) {
            // Only the shape of the file: page count and picture sizes, nothing inside them.
            if (new String(file, 0, Math.min(5, file.length), java.nio.charset.StandardCharsets.ISO_8859_1).equals("%PDF-")) {
                try (org.apache.pdfbox.pdmodel.PDDocument document = org.apache.pdfbox.pdmodel.PDDocument.load(
                        file, System.getenv("AADHAAR_PDF_PASSWORD"))) {
                    StringBuilder shape = new StringBuilder("[real card] no QR read | pages=" + document.getNumberOfPages() + " | pictures:");
                    for (org.apache.pdfbox.pdmodel.PDPage page : document.getPages()) {
                        var resources = page.getResources();
                        for (var name : resources.getXObjectNames()) {
                            var object = resources.getXObject(name);
                            if (object instanceof org.apache.pdfbox.pdmodel.graphics.image.PDImageXObject image) {
                                shape.append(" ").append(image.getWidth()).append("x").append(image.getHeight())
                                        .append("(").append(image.getSuffix()).append(")");
                            } else if (object instanceof org.apache.pdfbox.pdmodel.graphics.form.PDFormXObject) {
                                shape.append(" form");
                            }
                        }
                    }
                    System.out.println(shape);
                }
            }
            throw notFound;
        }
        long readMillis = (System.nanoTime() - started) / 1_000_000;

        AadhaarSecureQr qr = AadhaarSecureQrDecoder.decode(scanned);
        Optional<String> signer = AadhaarSecureQrVerifier.fromUidaiCertificates().signedBy(qr);

        System.out.println("[real card] read in " + readMillis + " ms"
                + " | version=" + (qr.version() == null ? "first (no version field)" : qr.version())
                + " | textFields=" + qr.textFields().size()
                + " | photoBytes=" + qr.photo().length
                + " | mobileLastFourPresent=" + (qr.mobileLastFour() != null && !qr.mobileLastFour().isBlank())
                // The reference id after the last four digits: when the QR was made. Only its
                // shape and the age in days are shown, never the value (2026-11-28).
                + " | createdStampDigits=" + (qr.referenceId() == null ? 0 : Math.max(0, qr.referenceId().length() - 4))
                + " | ageDays=" + ageInDays(qr.referenceId())
                + " | signedBy=" + signer.orElse("NONE"));

        assertThat(signer).as("UIDAI's signature over the QR").isPresent();
    }

    /**
     * Days since the QR was made, trying both stamp orders seen in public notes
     * (year first, or day first). "unknown" when neither reads as a past date.
     */
    private static String ageInDays(String referenceId) {
        if (referenceId == null || referenceId.length() < 4 + 8) {
            return "unknown";
        }
        String stamp = referenceId.substring(4);
        java.time.LocalDate today = java.time.LocalDate.now(java.time.ZoneId.of("Asia/Kolkata"));
        for (String pattern : new String[] {"yyyyMMdd", "ddMMyyyy"}) {
            try {
                java.time.LocalDate made = java.time.LocalDate.parse(stamp.substring(0, 8),
                        java.time.format.DateTimeFormatter.ofPattern(pattern));
                if (!made.isAfter(today) && made.getYear() >= 2018) {
                    return java.time.temporal.ChronoUnit.DAYS.between(made, today) + " (" + (pattern.startsWith("y") ? "year first" : "day first") + ")";
                }
            } catch (java.time.format.DateTimeParseException notThisOrder) {
                // Try the other order.
            }
        }
        return "unknown";
    }
}
