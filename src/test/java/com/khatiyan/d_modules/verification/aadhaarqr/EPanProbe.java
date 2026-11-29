package com.khatiyan.d_modules.verification.aadhaarqr;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Locale;
import java.util.regex.Pattern;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.interactive.digitalsignature.PDSignature;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;

/**
 * Can an e-PAN be checked the way the e-Aadhaar is (user, 2026-11-28): is the PDF
 * signed, does the signature cover the whole file and verify, who signed it, does
 * its text carry the PAN, the name and the date of birth, and does it have a QR.
 *
 * <p>Runs only on the developer's machine, with {@code EPAN_FILE} naming the PDF
 * in the git-ignored {@code aadhaar-check} folder, {@code EPAN_PASSWORD} its
 * password (the date of birth as DDMMYYYY), and {@code EPAN_EXPECT_NAME} /
 * {@code EPAN_EXPECT_DOB} (DD/MM/YYYY) the holder's Aadhaar-verified name and
 * date of birth. Prints only yes/no facts, counts and certificate names: never
 * the PAN, the name or anything else from the document.
 */
@EnabledIfEnvironmentVariable(named = "EPAN_FILE", matches = ".+")
class EPanProbe {

    private static final Pattern PAN = Pattern.compile("(?<![A-Z0-9])[A-Z]{5}[0-9]{4}[A-Z](?![A-Z0-9])");

    @Test
    void whatTheEPanCarries() throws Exception {
        byte[] file = Files.readAllBytes(Path.of(System.getenv("EPAN_FILE")));
        String password = System.getenv("EPAN_PASSWORD");
        boolean pdf = file.length > 4
                && new String(file, 0, 5, java.nio.charset.StandardCharsets.ISO_8859_1).equals("%PDF-");
        System.out.println("[e-pan probe] kind=" + (pdf ? "PDF" : "image") + " | bytes=" + file.length);
        // A scan of the card (user, 2026-11-28) may be a photo, or a PDF with no password.
        if (pdf) try (PDDocument document = PDDocument.load(file, password == null ? "" : password)) {
            String text = new PDFTextStripper().getText(document);
            String flat = text.replaceAll("\\s+", " ").toUpperCase(Locale.ROOT);
            String name = env("EPAN_EXPECT_NAME").replaceAll("\\s+", " ").toUpperCase(Locale.ROOT);
            String dob = env("EPAN_EXPECT_DOB");
            long panMatches = PAN.matcher(flat).results().count();
            System.out.println("[e-pan probe] pages=" + document.getNumberOfPages()
                    + " | textChars=" + text.length()
                    + " | panLikeValues=" + panMatches
                    + " | expectedNameInText=" + (!name.isBlank() && flat.contains(name))
                    + " | expectedDobInText=" + (!dob.isBlank() && flat.contains(dob))
                    + " | labels: name=" + flat.contains("NAME")
                    + " dob=" + (flat.contains("DATE OF BIRTH") || flat.contains("DOB"))
                    + " father=" + flat.contains("FATHER"));

            int signatures = document.getSignatureDictionaries().size();
            System.out.println("[e-pan sig] pdfSignatures=" + signatures);
            if (signatures > 0) {
                PDSignature signature = document.getSignatureDictionaries().getLast();
                int[] range = signature.getByteRange();
                long covered = (long) range[2] + range[3];
                System.out.println("[e-pan sig] filter=" + signature.getFilter() + " subFilter=" + signature.getSubFilter()
                        + " | coversWholeFile=" + (covered == file.length));
                var cms = new org.bouncycastle.cms.CMSSignedData(
                        new org.bouncycastle.cms.CMSProcessableByteArray(signature.getSignedContent(file)),
                        signature.getContents(file));
                var certs = cms.getCertificates();
                for (org.bouncycastle.cms.SignerInformation signer : cms.getSignerInfos().getSigners()) {
                    for (Object holder : certs.getMatches(signer.getSID())) {
                        var cert = (org.bouncycastle.cert.X509CertificateHolder) holder;
                        boolean valid = signer.verify(new org.bouncycastle.cms.jcajce.JcaSimpleSignerInfoVerifierBuilder()
                                .setProvider(new org.bouncycastle.jce.provider.BouncyCastleProvider()).build(cert));
                        System.out.println("[e-pan sig] signatureValid=" + valid + " | signer=" + cert.getSubject());
                    }
                }
                for (Object holder : certs.getMatches(null)) {
                    var cert = (org.bouncycastle.cert.X509CertificateHolder) holder;
                    String fingerprint = java.util.HexFormat.of().formatHex(
                            java.security.MessageDigest.getInstance("SHA-256").digest(cert.getEncoded()));
                    System.out.println("[e-pan cert] subject=" + cert.getSubject() + " | issuer=" + cert.getIssuer()
                            + " | notAfter=" + cert.getNotAfter().toInstant() + " | sha256=" + fingerprint);
                }
            }
        }

        // The QR, if one can be read: only its length and shape, never what it says.
        try {
            String qr = AadhaarQrFileReader.read(file, password);
            // Its shape only: plain readable fields (an older card) or a dense encoded block (enhanced QR).
            String upper = qr.toUpperCase(Locale.ROOT);
            System.out.println("[e-pan qr] read=true | length=" + qr.length()
                    + " | digitsOnly=" + qr.chars().allMatch(Character::isDigit)
                    + " | printable=" + qr.chars().allMatch(c -> c >= 32 && c < 127)
                    + " | hasPanShape=" + PAN.matcher(upper).find()
                    + " | expectedNameInQr=" + (!env("EPAN_EXPECT_NAME").isBlank()
                            && upper.contains(env("EPAN_EXPECT_NAME").replaceAll("\s+", " ").toUpperCase(Locale.ROOT)))
                    + " | expectedDobInQr=" + (!env("EPAN_EXPECT_DOB").isBlank() && qr.contains(env("EPAN_EXPECT_DOB"))));
        } catch (Exception noQr) {
            System.out.println("[e-pan qr] read=false (" + noQr.getClass().getSimpleName() + ")");
            if (!pdf) {
                tryHarder(file);
            }
        }
    }

    /**
     * A photo of the card: the QR is in the right part. Crop there, enlarge it and
     * try both of ZXing's binarizers, to tell "not readable from this photo" from
     * "no QR". Prints only whether it read and the shape.
     */
    private static void tryHarder(byte[] file) throws Exception {
        java.awt.image.BufferedImage whole = javax.imageio.ImageIO.read(new java.io.ByteArrayInputStream(file));
        if (whole == null) {
            return;
        }
        int w = whole.getWidth();
        int h = whole.getHeight();
        java.awt.image.BufferedImage right = whole.getSubimage(w * 60 / 100, 0, w - w * 60 / 100, h);
        for (int scale : new int[] {1, 2, 3, 4}) {
            java.awt.image.BufferedImage big = new java.awt.image.BufferedImage(
                    right.getWidth() * scale, right.getHeight() * scale, java.awt.image.BufferedImage.TYPE_INT_RGB);
            java.awt.Graphics2D g = big.createGraphics();
            g.setRenderingHint(java.awt.RenderingHints.KEY_INTERPOLATION,
                    java.awt.RenderingHints.VALUE_INTERPOLATION_NEAREST_NEIGHBOR);
            g.drawImage(right, 0, 0, big.getWidth(), big.getHeight(), null);
            g.dispose();
            var source = new com.google.zxing.client.j2se.BufferedImageLuminanceSource(big);
            for (boolean hybrid : new boolean[] {true, false}) {
                com.google.zxing.Binarizer binarizer = hybrid
                        ? new com.google.zxing.common.HybridBinarizer(source)
                        : new com.google.zxing.common.GlobalHistogramBinarizer(source);
                try {
                    var result = new com.google.zxing.qrcode.QRCodeReader().decode(
                            new com.google.zxing.BinaryBitmap(binarizer),
                            java.util.Map.of(com.google.zxing.DecodeHintType.TRY_HARDER, Boolean.TRUE));
                    String qr = result.getText();
                    byte[] raw = result.getRawBytes();
                    System.out.println("[e-pan qr hard] read=true | scale=" + scale + " | hybrid=" + hybrid
                            + " | textLength=" + qr.length() + " | rawBytes=" + (raw == null ? 0 : raw.length)
                            + " | digitsOnly=" + qr.chars().allMatch(Character::isDigit)
                            + " | printable=" + qr.chars().allMatch(c -> c >= 32 && c < 127)
                            + " | hasPanShape=" + PAN.matcher(qr.toUpperCase(Locale.ROOT)).find()
                            + " | expectedNameInQr=" + (!env("EPAN_EXPECT_NAME").isBlank()
                                    && qr.toUpperCase(Locale.ROOT).contains(env("EPAN_EXPECT_NAME").toUpperCase(Locale.ROOT)))
                            + " | ecLevel=" + result.getResultMetadata().get(com.google.zxing.ResultMetadataType.ERROR_CORRECTION_LEVEL));
                    return;
                } catch (com.google.zxing.ReaderException notThisWay) {
                    // Try the next scale or binarizer.
                }
            }
        }
        System.out.println("[e-pan qr hard] read=false at 1x to 4x, both binarizers");
    }

    private static String env(String name) {
        String value = System.getenv(name);
        return value == null ? "" : value.trim();
    }
}
