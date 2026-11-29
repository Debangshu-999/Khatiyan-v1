package com.khatiyan.d_modules.verification.aadhaarqr;

import java.security.PublicKey;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.interactive.digitalsignature.PDSignature;
import org.apache.pdfbox.text.PDFTextStripper;
import org.bouncycastle.cert.X509CertificateHolder;
import org.bouncycastle.cert.jcajce.JcaX509CertificateConverter;
import org.bouncycastle.cms.CMSProcessableByteArray;
import org.bouncycastle.cms.CMSSignedData;
import org.bouncycastle.cms.SignerInformation;
import org.bouncycastle.cms.jcajce.JcaSimpleSignerInfoVerifierBuilder;

/**
 * UIDAI's own signature on an e-Aadhaar PDF, and the full mobile it prints
 * (user, 2026-11-28).
 *
 * <p>The QR carries only the mobile's last four digits, so two phones ending the
 * same way could not be told apart. The e-Aadhaar PDF prints the whole number,
 * and UIDAI signs the PDF with the same certificate it publishes for the QR
 * ("DS Unique Identification Authority of India 06", checked on a real
 * e-Aadhaar). So the number is trusted exactly when:
 *
 * <ul>
 *   <li>the PDF carries a signature whose CMS verifies,
 *   <li>made by a key UIDAI published (the QR's pinned certificates, no other
 *       trust source), and
 *   <li>covering the whole file, so nothing was saved on top of it.
 * </ul>
 *
 * <p>The number is only compared, never stored or logged.
 */
public final class AadhaarPdfSignature {

    /** The mobile as printed after its label: ten digits, starting 6 to 9. */
    private static final Pattern MOBILE = Pattern.compile("(?i)mobile[^0-9]{0,20}([6-9][0-9]{9})(?![0-9])");

    /**
     * @param signedByUidai the PDF is UIDAI's, unchanged since it was signed
     * @param mobile        the full mobile it prints; null unless signed by UIDAI
     */
    public record PdfFacts(boolean signedByUidai, String mobile) {
        static final PdfFacts NOT_UIDAI = new PdfFacts(false, null);
    }

    private AadhaarPdfSignature() {
    }

    public static PdfFacts read(byte[] pdf, String password, AadhaarSecureQrVerifier uidai) {
        try (PDDocument document = PDDocument.load(pdf, password == null ? "" : password)) {
            List<PDSignature> signatures = document.getSignatureDictionaries();
            if (signatures.isEmpty()) {
                return PdfFacts.NOT_UIDAI;
            }
            PDSignature signature = signatures.getLast();
            if (!coversWholeFile(signature, pdf.length) || !signedByUidai(signature, pdf, uidai)) {
                return PdfFacts.NOT_UIDAI;
            }
            Matcher printed = MOBILE.matcher(new PDFTextStripper().getText(document));
            return new PdfFacts(true, printed.find() ? printed.group(1) : null);
        } catch (Exception unreadable) {
            // A wrong password or a damaged file was already refused when the QR
            // was read. Anything left over is not a PDF we can vouch for.
            return PdfFacts.NOT_UIDAI;
        }
    }

    private static boolean coversWholeFile(PDSignature signature, int fileLength) {
        int[] range = signature.getByteRange();
        return range != null && range.length == 4 && range[0] == 0 && (long) range[2] + range[3] == fileLength;
    }

    private static boolean signedByUidai(PDSignature signature, byte[] pdf, AadhaarSecureQrVerifier uidai)
            throws Exception {
        CMSSignedData cms = new CMSSignedData(
                new CMSProcessableByteArray(signature.getSignedContent(pdf)), signature.getContents(pdf));
        for (SignerInformation signer : cms.getSignerInfos().getSigners()) {
            for (Object match : cms.getCertificates().getMatches(signer.getSID())) {
                X509CertificateHolder holder = (X509CertificateHolder) match;
                PublicKey key = new JcaX509CertificateConverter().getCertificate(holder).getPublicKey();
                if (uidai.trusts(key)
                        && signer.verify(new JcaSimpleSignerInfoVerifierBuilder().build(holder))) {
                    return true;
                }
            }
        }
        return false;
    }
}
