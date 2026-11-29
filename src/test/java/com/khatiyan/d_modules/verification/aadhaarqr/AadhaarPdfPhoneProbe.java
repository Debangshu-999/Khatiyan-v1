package com.khatiyan.d_modules.verification.aadhaarqr;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.interactive.digitalsignature.PDSignature;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;

/**
 * Does a real e-Aadhaar PDF print the full mobile number, and is the PDF itself
 * signed (user, 2026-11-28: could the full number replace the QR's last four)?
 *
 * <p>Runs only on the developer's machine, with {@code AADHAAR_FILE} naming the
 * PDF in the git-ignored {@code aadhaar-check} folder, {@code AADHAAR_PDF_PASSWORD}
 * its password and {@code AADHAAR_EXPECT_PHONE} the phone it should carry.
 * Prints only yes/no facts and digit counts: never the number, name or any
 * other detail from the document.
 */
@EnabledIfEnvironmentVariable(named = "AADHAAR_FILE", matches = ".+\\.pdf")
class AadhaarPdfPhoneProbe {

    @Test
    void whatTheEAadhaarCarriesAboutTheMobile() throws Exception {
        byte[] file = Files.readAllBytes(Path.of(System.getenv("AADHAAR_FILE")));
        String expected = digits(System.getenv("AADHAAR_EXPECT_PHONE"));
        if (expected.length() > 10) expected = expected.substring(expected.length() - 10);
        try (PDDocument document = PDDocument.load(file, System.getenv("AADHAAR_PDF_PASSWORD"))) {
            String text = new PDFTextStripper().getText(document);
            boolean mobileLabel = Pattern.compile("(?i)mobile").matcher(text).find();
            // Ten digits, possibly with masking characters, after a "Mobile" label.
            Matcher near = Pattern.compile("(?i)mobile[^0-9Xx*]{0,20}([0-9Xx* ]{10,16})").matcher(text);
            String found = near.find() ? near.group(1).replace(" ", "") : "";
            int shownDigits = digits(found).length();
            boolean masked = found.matches(".*[Xx*].*");
            boolean anyFullTen = false;
            boolean expectedAppears = !expected.isEmpty() && digits(text).contains(expected);
            Matcher ten = Pattern.compile("(?<![0-9])[6-9][0-9]{9}(?![0-9])").matcher(text);
            while (ten.find()) {
                anyFullTen = true;
            }
            int signatures = document.getSignatureDictionaries().size();
            String signer = signatures == 0 ? "-" : String.valueOf(firstSigner(document));
            if (signatures > 0) {
                describeSignature(document, file);
            }
            System.out.println("[e-aadhaar probe] mobileLabel=" + mobileLabel
                    + " | digitsShownAfterLabel=" + shownDigits
                    + " | masked=" + masked
                    + " | anyFullTenDigitMobileInText=" + anyFullTen
                    + " | expectedPhoneAppearsInFull=" + expectedAppears
                    + " | pdfSignatures=" + signatures
                    + " | signer=" + signer);
        }
    }

    /** The signature's validity, reach and certificates: public facts only, nothing about the holder. */
    private static void describeSignature(PDDocument document, byte[] file) throws Exception {
        PDSignature signature = document.getSignatureDictionaries().get(0);
        int[] range = signature.getByteRange();
        long covered = (long) range[2] + range[3];
        System.out.println("[e-aadhaar sig] filter=" + signature.getFilter() + " subFilter=" + signature.getSubFilter()
                + " | byteRangeEnd=" + covered + " fileLength=" + file.length
                + " | coversWholeFile=" + (covered == file.length));
        byte[] signedContent = signature.getSignedContent(file);
        org.bouncycastle.cms.CMSSignedData cms = new org.bouncycastle.cms.CMSSignedData(
                new org.bouncycastle.cms.CMSProcessableByteArray(signedContent), signature.getContents(file));
        var certs = cms.getCertificates();
        for (org.bouncycastle.cms.SignerInformation signer : cms.getSignerInfos().getSigners()) {
            @SuppressWarnings("unchecked")
            var matches = certs.getMatches(signer.getSID());
            for (Object holder : matches) {
                var cert = (org.bouncycastle.cert.X509CertificateHolder) holder;
                boolean valid = signer.verify(new org.bouncycastle.cms.jcajce.JcaSimpleSignerInfoVerifierBuilder()
                        .setProvider(new org.bouncycastle.jce.provider.BouncyCastleProvider()).build(cert));
                System.out.println("[e-aadhaar sig] signatureValid=" + valid + " | signer=" + cert.getSubject());
            }
        }
        for (Object holder : certs.getMatches(null)) {
            var cert = (org.bouncycastle.cert.X509CertificateHolder) holder;
            byte[] der = cert.getEncoded();
            String fingerprint = java.util.HexFormat.of().formatHex(
                    java.security.MessageDigest.getInstance("SHA-256").digest(der));
            System.out.println("[e-aadhaar cert] subject=" + cert.getSubject() + " | issuer=" + cert.getIssuer()
                    + " | notAfter=" + cert.getNotAfter().toInstant() + " | sha256=" + fingerprint);
        }
    }

    private static String firstSigner(PDDocument document) throws Exception {
        PDSignature signature = document.getSignatureDictionaries().get(0);
        return signature.getName();
    }

    private static String digits(String value) {
        return value == null ? "" : value.replaceAll("[^0-9]", "");
    }
}
