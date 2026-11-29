package com.khatiyan.d_modules.verification.aadhaarqr;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PrivateKey;
import java.security.Signature;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.zip.GZIPOutputStream;

import javax.imageio.ImageIO;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.encryption.AccessPermission;
import org.apache.pdfbox.pdmodel.encryption.StandardProtectionPolicy;
import org.apache.pdfbox.pdmodel.graphics.image.LosslessFactory;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.EncodeHintType;
import com.google.zxing.client.j2se.MatrixToImageWriter;
import com.google.zxing.qrcode.QRCodeWriter;
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel;
import com.khatiyan.a_auth.model.Gender;
import com.khatiyan.c_shared.exception.BusinessException;
import com.khatiyan.d_modules.verification.provider.CredentialOutcome;

/**
 * An uploaded e-Aadhaar or card photo, turned into the credential the
 * verification rules apply (user, 2026-11-28). Signed with a test key of our
 * own, in the secure QR's shape.
 */
class AadhaarFileCredentialsTest {

    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");
    /** 28 Nov 2026, 10:00 IST. */
    private static final Clock NOW = Clock.fixed(Instant.parse("2026-11-28T04:30:00Z"), IST);

    private static KeyPair ours;
    private static KeyPair stranger;

    @BeforeAll
    static void keys() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        ours = generator.generateKeyPair();
        stranger = generator.generateKeyPair();
    }

    private static AadhaarFileCredentials credentials() {
        return new AadhaarFileCredentials(
                new AadhaarSecureQrVerifier(List.of(new AadhaarSecureQrVerifier.TrustedKey("test", ours.getPublic()))),
                NOW,
                3);
    }

    /** A V6-shaped QR made at {@code madeAt} (yyyyMMddHHmmssSSS), for Arjun Mehta. */
    private static String qrText(String madeAt, String dob, String gender, PrivateKey key) throws Exception {
        return qrText(madeAt, dob, gender, "7890", key);
    }

    private static String qrText(String madeAt, String dob, String gender, String mobileLastFour, PrivateKey key)
            throws Exception {
        ByteArrayOutputStream body = new ByteArrayOutputStream();
        for (String field : new String[] {"V6", "2", "1234" + madeAt, "Arjun Mehta", dob, gender,
                "S/O Ramesh Mehta", "Kolkata", "", "12", "Lake Road", "700029", "Gariahat", "West Bengal",
                "Lake Road", "Kolkata", "Kolkata", mobileLastFour}) {
            body.writeBytes(field.getBytes(StandardCharsets.ISO_8859_1));
            body.write(0xFF);
        }
        body.writeBytes(new byte[] {0x00, 0x00, 0x00, 0x0C, 0x6A, 0x50, (byte) 0xFF, 0x4F});
        Signature signer = Signature.getInstance("SHA256withRSA");
        signer.initSign(key);
        signer.update(body.toByteArray());
        body.writeBytes(signer.sign());
        ByteArrayOutputStream zipped = new ByteArrayOutputStream();
        try (GZIPOutputStream gzip = new GZIPOutputStream(zipped)) {
            gzip.write(body.toByteArray());
        }
        return new BigInteger(1, zipped.toByteArray()).toString();
    }

    private static BufferedImage qrImage(String text) throws Exception {
        return MatrixToImageWriter.toBufferedImage(new QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, 900, 900,
                Map.of(EncodeHintType.ERROR_CORRECTION, ErrorCorrectionLevel.M, EncodeHintType.MARGIN, 4)));
    }

    private static byte[] photo(String text) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(qrImage(text), "png", out);
        return out.toByteArray();
    }

    /** An e-Aadhaar as UIDAI issues it: signed, with the full mobile printed (2026-11-28). */
    private static byte[] pdf(String text, String password) throws Exception {
        return SignedPdfs.signed(qrImage(text), "9800007890", password, ours);
    }

    @Test
    void aFreshEAadhaarGivesTheHoldersDetails() throws Exception {
        String text = qrText("20261127183015123", "14-03-2001", "M", ours.getPrivate());
        CredentialOutcome outcome = credentials().read(pdf(text, "ARJU2001"), "ARJU2001");
        assertThat(outcome.succeeded()).isTrue();
        assertThat(outcome.name()).isEqualTo("Arjun Mehta");
        assertThat(outcome.dateOfBirth()).isEqualTo(LocalDate.of(2001, 3, 14));
        assertThat(outcome.gender()).isEqualTo(Gender.MALE);
        assertThat(outcome.maskedLastFour()).isEqualTo("1234");
        // The full printed number, trusted under UIDAI's PDF signature, not the QR's last four.
        assertThat(outcome.maskedMobile()).isEqualTo("9800007890");
    }

    /** A PDF that is not UIDAI's, unchanged, is refused with its own reason (user, 2026-11-28). */
    @Test
    void aPdfWithoutUidaisSignatureIsRefused() throws Exception {
        String text = qrText("20261127183015123", "14-03-2001", "M", ours.getPrivate());
        byte[] unsigned = SignedPdfs.unsigned(qrImage(text), "9800007890", "ARJU2001");
        assertThatThrownBy(() -> credentials().read(unsigned, "ARJU2001"))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("Download your e-Aadhaar from the UIDAI website and upload it as it is");
    }

    @Test
    void aPdfChangedAfterUidaiSignedItIsRefused() throws Exception {
        String text = qrText("20261127183015123", "14-03-2001", "M", ours.getPrivate());
        byte[] edited = SignedPdfs.editedAfterSigning(pdf(text, "ARJU2001"));
        assertThatThrownBy(() -> credentials().read(edited, "ARJU2001"))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("Download your e-Aadhaar from the UIDAI website and upload it as it is");
    }

    @Test
    void anEAadhaarOlderThanThreeDaysIsRefused() throws Exception {
        String text = qrText("20261120101500000", "14-03-2001", "M", ours.getPrivate());
        assertThatThrownBy(() -> credentials().read(pdf(text, "ARJU2001"), "ARJU2001"))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("Download a fresh e-Aadhaar");
    }

    /** e-Aadhaar PDF only (user, 2026-11-28): a card photo cannot carry UIDAI's PDF signature or the full mobile. */
    @Test
    void aCardPhotoIsRefused() throws Exception {
        String text = qrText("20261127183015123", "14/03/2001", "F", ours.getPrivate());
        assertThatThrownBy(() -> credentials().read(photo(text), null))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("Upload your e-Aadhaar PDF");
    }

    @Test
    void anAadhaarWithoutMobileDigitsIsRefused() throws Exception {
        String text = qrText("20261127183015123", "14/03/2001", "F", "", ours.getPrivate());
        byte[] noMobile = SignedPdfs.signed(qrImage(text), null, "ARJU2001", ours);
        assertThatThrownBy(() -> credentials().read(noMobile, "ARJU2001"))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("does not carry your mobile number");
    }

    @Test
    void anAadhaarNotSignedByUidaiIsRefused() throws Exception {
        String text = qrText("20261127183015123", "14-03-2001", "M", stranger.getPrivate());
        assertThatThrownBy(() -> credentials().read(pdf(text, "ARJU2001"), "ARJU2001"))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("Download your e-Aadhaar from the UIDAI website and upload it as it is");
    }

    @Test
    void aWrongPdfPasswordSaysHowThePasswordIsMade() throws Exception {
        String text = qrText("20261127183015123", "14-03-2001", "M", ours.getPrivate());
        assertThatThrownBy(() -> credentials().read(pdf(text, "ARJU2001"), "ARJU1999"))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("ARJU2001 if your name is Arjun and you were born in 2001");
    }

    @Test
    void aPdfOverFiveMegabytesIsRefused() {
        byte[] big = new byte[5 * 1024 * 1024 + 1];
        System.arraycopy("%PDF-1.7".getBytes(StandardCharsets.ISO_8859_1), 0, big, 0, 8);
        assertThatThrownBy(() -> credentials().read(big, "ARJU2001"))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("larger than 5 MB");
    }

    @Test
    void anythingButAPdfIsRefused() throws Exception {
        ByteArrayOutputStream gif = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(50, 50, BufferedImage.TYPE_INT_RGB), "gif", gif);
        assertThatThrownBy(() -> credentials().read(gif.toByteArray(), null))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("Upload your e-Aadhaar PDF");
    }
}
