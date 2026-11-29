package com.khatiyan.d_modules.verification.aadhaarqr;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.ByteArrayOutputStream;
import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PrivateKey;
import java.security.Signature;
import java.util.List;
import java.util.zip.GZIPOutputStream;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/**
 * The Aadhaar secure QR, read and checked against UIDAI's signature (user,
 * 2026-11-28). These tests sign made-up QR data with a key of our own, in the
 * secure QR's shape; only the tests trust that key. A real card is checked by
 * hand, never committed.
 */
class AadhaarSecureQrTest {

    private static KeyPair ours;
    private static KeyPair stranger;

    @BeforeAll
    static void keys() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        ours = generator.generateKeyPair();
        stranger = generator.generateKeyPair();
    }

    /** A photo stand-in that holds 0xFF bytes, as a real JPEG2000 photo does. */
    private static final byte[] PHOTO = {0x00, 0x00, 0x00, 0x0C, 0x6A, 0x50, (byte) 0xFF, 0x4F, (byte) 0xFF, 0x51, 0x01, (byte) 0xFF};

    private static byte[] fields(String... values) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        for (String value : values) {
            out.writeBytes(value.getBytes(StandardCharsets.ISO_8859_1));
            out.write(0xFF);
        }
        return out.toByteArray();
    }

    private static byte[] v2Body() {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        out.writeBytes(fields("V2", "2", "123420261128101523456", "Arjun Mehta", "14-03-2001", "M",
                "S/O Ramesh Mehta", "Kolkata", "", "12", "Lake Road", "700029", "Gariahat", "West Bengal",
                "Lake Road", "Kolkata", "Kolkata", "7890"));
        out.writeBytes(PHOTO);
        return out.toByteArray();
    }

    private static byte[] signed(byte[] body, PrivateKey key) throws Exception {
        Signature signer = Signature.getInstance("SHA256withRSA");
        signer.initSign(key);
        signer.update(body);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        out.writeBytes(body);
        out.writeBytes(signer.sign());
        return out.toByteArray();
    }

    /** What the QR itself holds: the gzipped bytes as one big base-10 number. */
    private static String qrText(byte[] payload) throws Exception {
        ByteArrayOutputStream zipped = new ByteArrayOutputStream();
        try (GZIPOutputStream gzip = new GZIPOutputStream(zipped)) {
            gzip.write(payload);
        }
        return new BigInteger(1, zipped.toByteArray()).toString();
    }

    private static AadhaarSecureQrVerifier trustingOurs() {
        return new AadhaarSecureQrVerifier(List.of(new AadhaarSecureQrVerifier.TrustedKey("test", ours.getPublic())));
    }

    @Test
    void readsTheFieldsOfAVersionTwoQr() throws Exception {
        AadhaarSecureQr qr = AadhaarSecureQrDecoder.decode(qrText(signed(v2Body(), ours.getPrivate())));
        assertThat(qr.version()).isEqualTo("V2");
        assertThat(qr.name()).isEqualTo("Arjun Mehta");
        assertThat(qr.dateOfBirth()).isEqualTo("14-03-2001");
        assertThat(qr.gender()).isEqualTo("M");
        assertThat(qr.aadhaarLastFour()).isEqualTo("1234");
        assertThat(qr.mobileLastFour()).isEqualTo("7890");
        assertThat(qr.photo()).containsExactly(PHOTO);
        // The address in the card's own order, repeats and blanks dropped, and
        // without the care-of name (user, 2026-11-28: prefill the profile).
        assertThat(qr.address()).isEqualTo("12, Lake Road, Kolkata, Gariahat, West Bengal");
        assertThat(qr.pincode()).isEqualTo("700029");
    }

    @Test
    void acceptsTheSignatureOfATrustedKey() throws Exception {
        AadhaarSecureQr qr = AadhaarSecureQrDecoder.decode(qrText(signed(v2Body(), ours.getPrivate())));
        assertThat(trustingOurs().signedBy(qr)).contains("test");
    }

    @Test
    void refusesAnyEditedByte() throws Exception {
        byte[] payload = signed(v2Body(), ours.getPrivate());
        byte[] edited = payload.clone();
        // "Arjun" becomes "Brjun": the name, under an intact signature.
        int at = new String(payload, StandardCharsets.ISO_8859_1).indexOf("Arjun");
        edited[at] = 'B';
        AadhaarSecureQr qr = AadhaarSecureQrDecoder.decode(qrText(edited));
        assertThat(qr.name()).isEqualTo("Brjun Mehta");
        assertThat(trustingOurs().signedBy(qr)).isEmpty();
    }

    @Test
    void refusesAKeyWeDoNotTrust() throws Exception {
        AadhaarSecureQr qr = AadhaarSecureQrDecoder.decode(qrText(signed(v2Body(), stranger.getPrivate())));
        assertThat(trustingOurs().signedBy(qr)).isEmpty();
    }

    @Test
    void refusesTheOldUnsignedQr() {
        assertThatThrownBy(() -> AadhaarSecureQrDecoder.decode(
                "<?xml version=\"1.0\" encoding=\"UTF-8\"?><PrintLetterBarcodeData uid=\"123412341234\" name=\"X\"/>"))
                .isInstanceOf(AadhaarSecureQrDecoder.NotASecureQr.class);
    }

    @Test
    void refusesTextThatIsNotAQrAtAll() {
        assertThatThrownBy(() -> AadhaarSecureQrDecoder.decode("upi://pay?pa=someone@oksbi"))
                .isInstanceOf(AadhaarSecureQrDecoder.NotASecureQr.class);
        assertThatThrownBy(() -> AadhaarSecureQrDecoder.decode("123456789"))
                .isInstanceOf(AadhaarSecureQrDecoder.NotASecureQr.class);
    }

    @Test
    void trustsExactlyUidaisPublishedCertificates() {
        AadhaarSecureQrVerifier uidai = AadhaarSecureQrVerifier.fromUidaiCertificates();
        assertThat(uidai.trustedKeyNames()).containsExactlyInAnyOrder(
                "uidai_offline_publickey_2026.cer",
                "uidai_offline_publickey_17022026.cer",
                "uidai_offline_publickey_26022021.cer",
                "uidai_offline_publickey_29032019.cer",
                "uidai_offline_publickey_26022019.cer",
                "uidai_12_06_18_cer.cer",
                "uidai_prod_cdup.cer");
    }
}
