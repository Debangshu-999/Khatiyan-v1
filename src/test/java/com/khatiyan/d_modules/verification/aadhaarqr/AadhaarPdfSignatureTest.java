package com.khatiyan.d_modules.verification.aadhaarqr;

import static org.assertj.core.api.Assertions.assertThat;

import java.awt.image.BufferedImage;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.util.List;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/**
 * An e-Aadhaar PDF is trusted only under UIDAI's own signature, and only then is
 * its printed full mobile read (user, 2026-11-28). The real one is signed by the
 * same certificate UIDAI publishes for the QR, so no other trust source is used.
 */
class AadhaarPdfSignatureTest {

    private static KeyPair uidai;
    private static KeyPair stranger;
    private static final BufferedImage QR = new BufferedImage(200, 200, BufferedImage.TYPE_INT_RGB);

    @BeforeAll
    static void keys() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        uidai = generator.generateKeyPair();
        stranger = generator.generateKeyPair();
    }

    private static AadhaarSecureQrVerifier trustingUidai() {
        return new AadhaarSecureQrVerifier(List.of(new AadhaarSecureQrVerifier.TrustedKey("test", uidai.getPublic())));
    }

    @Test
    void aPdfSignedByUidaiGivesItsFullMobile() throws Exception {
        byte[] pdf = SignedPdfs.signed(QR, "9876543210", "ARJU2001", uidai);

        AadhaarPdfSignature.PdfFacts facts = AadhaarPdfSignature.read(pdf, "ARJU2001", trustingUidai());

        assertThat(facts.signedByUidai()).isTrue();
        assertThat(facts.mobile()).isEqualTo("9876543210");
    }

    @Test
    void aPdfSignedByAnyoneElseIsNotTrusted() throws Exception {
        byte[] pdf = SignedPdfs.signed(QR, "9876543210", "ARJU2001", stranger);

        AadhaarPdfSignature.PdfFacts facts = AadhaarPdfSignature.read(pdf, "ARJU2001", trustingUidai());

        assertThat(facts.signedByUidai()).isFalse();
        assertThat(facts.mobile()).isNull();
    }

    @Test
    void anUnsignedPdfIsNotTrusted() throws Exception {
        byte[] pdf = SignedPdfs.unsigned(QR, "9876543210", "ARJU2001");

        assertThat(AadhaarPdfSignature.read(pdf, "ARJU2001", trustingUidai()).signedByUidai()).isFalse();
    }

    /** Anything saved after the signature is outside what UIDAI signed. */
    @Test
    void aPdfChangedAfterSigningIsNotTrusted() throws Exception {
        byte[] pdf = SignedPdfs.editedAfterSigning(SignedPdfs.signed(QR, "9876543210", "ARJU2001", uidai));

        assertThat(AadhaarPdfSignature.read(pdf, "ARJU2001", trustingUidai()).signedByUidai()).isFalse();
    }

    @Test
    void aSignedPdfWithoutAPrintedMobileGivesNone() throws Exception {
        byte[] pdf = SignedPdfs.signed(QR, null, "ARJU2001", uidai);

        AadhaarPdfSignature.PdfFacts facts = AadhaarPdfSignature.read(pdf, "ARJU2001", trustingUidai());

        assertThat(facts.signedByUidai()).isTrue();
        assertThat(facts.mobile()).isNull();
    }
}
