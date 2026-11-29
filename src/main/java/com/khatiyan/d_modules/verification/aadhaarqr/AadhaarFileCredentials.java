package com.khatiyan.d_modules.verification.aadhaarqr;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Optional;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.khatiyan.a_auth.model.Gender;
import com.khatiyan.c_shared.exception.BusinessException;
import com.khatiyan.d_modules.verification.provider.CredentialOutcome;

/**
 * An uploaded e-Aadhaar PDF, turned into the credential the verification rules
 * apply (user, 2026-11-28). The PDF only: card photos were dropped the same day.
 *
 * <p>Reads the QR from the file and checks UIDAI's signature over it, checks
 * UIDAI's own signature over the whole PDF, and requires it to be freshly
 * downloaded: an e-Aadhaar needs an OTP to the Aadhaar-registered mobile, so a
 * recent one shows the uploader had that OTP. The full mobile printed in the
 * signed PDF is what is compared with the tenant's phone.
 *
 * <p>Every problem with the FILE is refused here, before an attempt is used:
 * a wrong password, no QR, an unverified document.
 */
@Component
public class AadhaarFileCredentials {

    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");
    private static final DateTimeFormatter STAMP = DateTimeFormatter.ofPattern("yyyyMMddHHmmss");
    private static final List<DateTimeFormatter> BIRTH_DATES = List.of(
            DateTimeFormatter.ofPattern("dd-MM-yyyy"),
            DateTimeFormatter.ofPattern("dd/MM/yyyy"),
            DateTimeFormatter.ofPattern("yyyy-MM-dd"));

    private final AadhaarSecureQrVerifier verifier;
    private final Clock clock;
    private final int pdfMaxAgeDays;

    @Autowired
    public AadhaarFileCredentials(Clock clock,
            @Value("${app.verification.aadhaar-file.pdf-max-age-days:3}") int pdfMaxAgeDays) {
        this(AadhaarSecureQrVerifier.fromUidaiCertificates(), clock, pdfMaxAgeDays);
    }

    AadhaarFileCredentials(AadhaarSecureQrVerifier verifier, Clock clock, int pdfMaxAgeDays) {
        this.verifier = verifier;
        this.clock = clock;
        this.pdfMaxAgeDays = pdfMaxAgeDays;
    }

    public CredentialOutcome read(byte[] file, String pdfPassword) {
        boolean pdf = file != null && file.length > 4
                && new String(file, 0, 5, StandardCharsets.ISO_8859_1).equals("%PDF-");
        // The e-Aadhaar PDF only, up to 5 MB (user, 2026-11-28). A card photo was
        // dropped: it cannot carry UIDAI's PDF signature, the full mobile number
        // or a recent download, so it was the one weaker way through.
        if (!pdf) {
            throw refusal("AADHAAR_PDF_ONLY", "Upload your e-Aadhaar PDF, downloaded from the UIDAI website.");
        }
        if (file.length > MOST_PDF_BYTES) {
            throw refusal("AADHAAR_FILE_TOO_LARGE", "The PDF is larger than 5 MB. Upload the e-Aadhaar as downloaded.");
        }
        String scanned;
        try {
            scanned = AadhaarQrFileReader.read(file, pdfPassword);
        } catch (AadhaarQrFileReader.WrongPdfPassword wrong) {
            throw refusal("AADHAAR_PDF_PASSWORD",
                    "The PDF password is not right. It is the first 4 letters of your name in capitals and "
                            + "your birth year, like ARJU2001 if your name is Arjun and you were born in 2001.");
        } catch (AadhaarQrFileReader.NoQrFound notFound) {
            throw refusal("AADHAAR_QR_NOT_FOUND", "No Aadhaar QR was found in this PDF. Upload the e-Aadhaar "
                    + "downloaded from the UIDAI website.");
        } catch (AadhaarQrFileReader.NotAnImageOrPdf wrongKind) {
            throw refusal("AADHAAR_PDF_ONLY", "Upload your e-Aadhaar PDF, downloaded from the UIDAI website.");
        }

        AadhaarSecureQr qr;
        try {
            qr = AadhaarSecureQrDecoder.decode(scanned);
        } catch (AadhaarSecureQrDecoder.NotASecureQr notSecure) {
            throw refusal("AADHAAR_QR_NOT_SECURE", "This QR cannot be checked. Older Aadhaar cards carry a QR "
                    + "without UIDAI's signature. Upload the e-Aadhaar PDF instead.");
        }
        if (verifier.signedBy(qr).isEmpty()) {
            throw unverifiedDocument();
        }
        // An e-Aadhaar PDF must be UIDAI's own, unchanged (user, 2026-11-28): its
        // signature is checked and only then is its full printed mobile used, in
        // place of the QR's last four digits. A PDF that is not, whatever the
        // reason, is one "Unverified document" that does not say which check failed.
        String mobile = qr.mobileLastFour();
        if (pdf) {
            AadhaarPdfSignature.PdfFacts facts = AadhaarPdfSignature.read(file, pdfPassword, verifier);
            if (!facts.signedByUidai()) {
                throw unverifiedDocument();
            }
            if (facts.mobile() != null) {
                mobile = facts.mobile();
            }
        }
        // Refused before an attempt is used (user, 2026-11-28): without the
        // mobile's digits nothing ties this Aadhaar to the phone they signed in
        // with. Older card QRs carry none, so they go to the e-Aadhaar PDF.
        if (mobile == null || mobile.isBlank()) {
            throw refusal("AADHAAR_NO_MOBILE",
                    com.khatiyan.d_modules.verification.service.VerificationService.NO_MOBILE_ON_AADHAAR);
        }

        if (pdf) {
            Optional<LocalDateTime> madeAt = madeAt(qr.referenceId());
            if (madeAt.isEmpty()
                    || Duration.between(madeAt.get(), LocalDateTime.now(clock.withZone(IST))).toDays() >= pdfMaxAgeDays) {
                throw refusal("AADHAAR_PDF_OLD", "This e-Aadhaar was downloaded more than " + pdfMaxAgeDays
                        + " days ago. Download a fresh e-Aadhaar from the UIDAI website and try again.");
            }
        }

        return new CredentialOutcome(
                true,
                null,
                qr.name() == null ? null : qr.name().trim(),
                birthDate(qr.dateOfBirth()),
                gender(qr.gender()),
                // The full number from a UIDAI-signed PDF, else the QR's last four.
                blankToNull(mobile),
                qr.aadhaarLastFour(),
                null,
                null,
                null,
                // Prefills the profile (user, 2026-11-28).
                qr.address(),
                qr.pincode());
    }

    /** When the QR was made: the 14 digits after the Aadhaar's last four, year first, in IST. */
    static Optional<LocalDateTime> madeAt(String referenceId) {
        if (referenceId == null || referenceId.length() < 4 + 14) {
            return Optional.empty();
        }
        try {
            return Optional.of(LocalDateTime.parse(referenceId.substring(4, 18), STAMP));
        } catch (DateTimeParseException unreadable) {
            return Optional.empty();
        }
    }

    private static LocalDate birthDate(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        for (DateTimeFormatter format : BIRTH_DATES) {
            try {
                return LocalDate.parse(value.trim(), format);
            } catch (DateTimeParseException notThisFormat) {
                // Try the next.
            }
        }
        // A birth year alone is not a date of birth: the rules ask for one.
        return null;
    }

    private static Gender gender(String value) {
        if (value == null) {
            return null;
        }
        return switch (value.trim().toUpperCase()) {
            case "M", "MALE" -> Gender.MALE;
            case "F", "FEMALE" -> Gender.FEMALE;
            case "T", "TRANSGENDER" -> Gender.TRANSGENDER;
            default -> null;
        };
    }

    static final int MOST_PDF_BYTES = 5 * 1024 * 1024;

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    /**
     * Any document whose UIDAI signature does not check out, QR or PDF (user,
     * 2026-11-28). The app titles it "Unverified document" and the message does
     * not say which check failed, so it is no guide to forging one.
     */
    static BusinessException unverifiedDocument() {
        return refusal(UNVERIFIED_DOCUMENT,
                "Download your e-Aadhaar from the UIDAI website and upload it as it is.");
    }

    public static final String UNVERIFIED_DOCUMENT = "AADHAAR_UNVERIFIED_DOCUMENT";

    private static BusinessException refusal(String code, String message) {
        return new BusinessException(code, message);
    }
}
