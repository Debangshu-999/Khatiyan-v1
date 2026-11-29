package com.khatiyan.d_modules.verification.aadhaarqr;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.math.BigInteger;
import java.security.KeyPair;
import java.util.Calendar;
import java.util.Date;
import java.util.List;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.encryption.AccessPermission;
import org.apache.pdfbox.pdmodel.encryption.StandardProtectionPolicy;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.graphics.image.LosslessFactory;
import org.apache.pdfbox.pdmodel.interactive.digitalsignature.PDSignature;
import org.bouncycastle.asn1.x500.X500Name;
import org.bouncycastle.cert.X509CertificateHolder;
import org.bouncycastle.cert.jcajce.JcaCertStore;
import org.bouncycastle.cert.jcajce.JcaX509v3CertificateBuilder;
import org.bouncycastle.cms.CMSProcessableByteArray;
import org.bouncycastle.cms.CMSSignedDataGenerator;
import org.bouncycastle.cms.jcajce.JcaSignerInfoGeneratorBuilder;
import org.bouncycastle.operator.ContentSigner;
import org.bouncycastle.operator.jcajce.JcaContentSignerBuilder;
import org.bouncycastle.operator.jcajce.JcaDigestCalculatorProviderBuilder;

/** e-Aadhaar-shaped PDFs for tests: a QR, a printed mobile, a password, and a signature (2026-11-28). */
final class SignedPdfs {

    private SignedPdfs() {
    }

    /** An encrypted PDF with the QR picture and "Mobile: {mobile}" printed, unsigned. */
    static byte[] unsigned(java.awt.image.BufferedImage qr, String mobile, String password) throws Exception {
        try (PDDocument document = new PDDocument()) {
            PDPage page = new PDPage();
            document.addPage(page);
            try (PDPageContentStream content = new PDPageContentStream(document, page)) {
                content.drawImage(LosslessFactory.createFromImage(document, qr), 300, 450, 220, 220);
                if (mobile != null) {
                    content.beginText();
                    content.setFont(PDType1Font.HELVETICA, 10);
                    content.newLineAtOffset(60, 400);
                    content.showText("Mobile: " + mobile);
                    content.endText();
                }
            }
            StandardProtectionPolicy policy = new StandardProtectionPolicy("owner", password, new AccessPermission());
            policy.setEncryptionKeyLength(128);
            document.protect(policy);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            document.save(out);
            return out.toByteArray();
        }
    }

    /** The same, signed the way UIDAI signs (adbe.pkcs7.detached) by {@code key}. */
    static byte[] signed(java.awt.image.BufferedImage qr, String mobile, String password, KeyPair key) throws Exception {
        byte[] plain = unsigned(qr, mobile, password);
        X509CertificateHolder certificate = selfSigned(key);
        try (PDDocument document = PDDocument.load(plain, password)) {
            PDSignature signature = new PDSignature();
            signature.setFilter(PDSignature.FILTER_ADOBE_PPKLITE);
            signature.setSubFilter(PDSignature.SUBFILTER_ADBE_PKCS7_DETACHED);
            signature.setSignDate(Calendar.getInstance());
            document.addSignature(signature, content -> sign(content, key, certificate));
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            document.saveIncremental(out);
            return out.toByteArray();
        }
    }

    /** A signed PDF with bytes added after the signature, as an edit saved on top would. */
    static byte[] editedAfterSigning(byte[] signedPdf) {
        byte[] appended = "\n% an edit saved after signing\n".getBytes(java.nio.charset.StandardCharsets.ISO_8859_1);
        byte[] out = java.util.Arrays.copyOf(signedPdf, signedPdf.length + appended.length);
        System.arraycopy(appended, 0, out, signedPdf.length, appended.length);
        return out;
    }

    private static byte[] sign(InputStream content, KeyPair key, X509CertificateHolder certificate) {
        try {
            ContentSigner signer = new JcaContentSignerBuilder("SHA256withRSA").build(key.getPrivate());
            CMSSignedDataGenerator generator = new CMSSignedDataGenerator();
            generator.addSignerInfoGenerator(new JcaSignerInfoGeneratorBuilder(
                    new JcaDigestCalculatorProviderBuilder().build()).build(signer, certificate));
            generator.addCertificates(new JcaCertStore(List.of(certificate)));
            return generator.generate(new CMSProcessableByteArray(content.readAllBytes()), false).getEncoded();
        } catch (Exception failed) {
            throw new IllegalStateException(failed);
        }
    }

    private static X509CertificateHolder selfSigned(KeyPair key) throws Exception {
        X500Name name = new X500Name("CN=Test Signer, O=Test");
        Date from = new Date(System.currentTimeMillis() - 86_400_000L);
        Date to = new Date(System.currentTimeMillis() + 365L * 86_400_000L);
        return new JcaX509v3CertificateBuilder(name, BigInteger.ONE, from, to, name, key.getPublic())
                .build(new JcaContentSignerBuilder("SHA256withRSA").build(key.getPrivate()));
    }

    static InputStream stream(byte[] bytes) {
        return new ByteArrayInputStream(bytes);
    }
}
