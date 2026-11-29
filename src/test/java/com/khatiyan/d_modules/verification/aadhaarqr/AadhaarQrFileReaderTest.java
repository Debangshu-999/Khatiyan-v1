package com.khatiyan.d_modules.verification.aadhaarqr;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.util.Map;
import java.util.Random;

import javax.imageio.ImageIO;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.encryption.AccessPermission;
import org.apache.pdfbox.pdmodel.encryption.StandardProtectionPolicy;
import org.apache.pdfbox.pdmodel.graphics.image.LosslessFactory;
import org.apache.pdfbox.pdmodel.graphics.image.PDImageXObject;
import org.junit.jupiter.api.Test;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.EncodeHintType;
import com.google.zxing.client.j2se.MatrixToImageWriter;
import com.google.zxing.qrcode.QRCodeWriter;
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel;

/**
 * Finding the Aadhaar QR in an uploaded file (user, 2026-11-28: no phone camera
 * scanner could read the dense QR on a printed card). The QRs here carry a
 * number as long as a real secure QR's, which is what makes them dense.
 */
class AadhaarQrFileReaderTest {

    /** About as long as a real secure QR's number: roughly 2,000 digits. */
    private static final String DENSE_NUMBER = denseNumber();

    private static String denseNumber() {
        Random random = new Random(7);
        StringBuilder digits = new StringBuilder("9");
        while (digits.length() < 2000) {
            digits.append(random.nextInt(10));
        }
        return digits.toString();
    }

    private static BufferedImage qrImage(String text, int size) throws Exception {
        return MatrixToImageWriter.toBufferedImage(new QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, size, size,
                Map.of(EncodeHintType.ERROR_CORRECTION, ErrorCorrectionLevel.M, EncodeHintType.MARGIN, 4)));
    }

    /** The QR on a larger card-like image, off centre, as a photo of a card is. */
    private static BufferedImage onACard(BufferedImage qr) {
        BufferedImage card = new BufferedImage(qr.getWidth() * 2, (int) (qr.getHeight() * 1.4), BufferedImage.TYPE_INT_RGB);
        Graphics2D g = card.createGraphics();
        g.setColor(new Color(235, 232, 225));
        g.fillRect(0, 0, card.getWidth(), card.getHeight());
        g.drawImage(qr, card.getWidth() - qr.getWidth() - 40, 60, null);
        g.dispose();
        return card;
    }

    private static byte[] png(BufferedImage image) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(image, "png", out);
        return out.toByteArray();
    }

    private static byte[] jpeg(BufferedImage image) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(image, "jpg", out);
        return out.toByteArray();
    }

    private static byte[] protectedPdf(BufferedImage qr, String password) throws Exception {
        try (PDDocument document = new PDDocument()) {
            PDPage page = new PDPage();
            document.addPage(page);
            PDImageXObject image = LosslessFactory.createFromImage(document, qr);
            try (PDPageContentStream content = new PDPageContentStream(document, page)) {
                content.drawImage(image, 300, 450, 220, 220);
            }
            StandardProtectionPolicy policy = new StandardProtectionPolicy("owner-" + password, password, new AccessPermission());
            policy.setEncryptionKeyLength(128);
            document.protect(policy);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            document.save(out);
            return out.toByteArray();
        }
    }

    @Test
    void readsTheQrFromAPhotoOfTheCard() throws Exception {
        assertThat(AadhaarQrFileReader.read(jpeg(onACard(qrImage(DENSE_NUMBER, 900))), null)).isEqualTo(DENSE_NUMBER);
        assertThat(AadhaarQrFileReader.read(png(qrImage(DENSE_NUMBER, 900)), null)).isEqualTo(DENSE_NUMBER);
    }

    @Test
    void readsTheQrFromAPasswordProtectedEAadhaar() throws Exception {
        byte[] pdf = protectedPdf(qrImage(DENSE_NUMBER, 900), "ARJU2001");
        assertThat(AadhaarQrFileReader.read(pdf, "ARJU2001")).isEqualTo(DENSE_NUMBER);
    }

    @Test
    void saysWhenThePdfPasswordIsWrong() throws Exception {
        byte[] pdf = protectedPdf(qrImage(DENSE_NUMBER, 900), "ARJU2001");
        assertThatThrownBy(() -> AadhaarQrFileReader.read(pdf, "WRONG1999"))
                .isInstanceOf(AadhaarQrFileReader.WrongPdfPassword.class);
        assertThatThrownBy(() -> AadhaarQrFileReader.read(pdf, null))
                .isInstanceOf(AadhaarQrFileReader.WrongPdfPassword.class);
    }

    @Test
    void saysWhenThereIsNoQrToRead() throws Exception {
        BufferedImage blank = new BufferedImage(800, 500, BufferedImage.TYPE_INT_RGB);
        assertThatThrownBy(() -> AadhaarQrFileReader.read(png(blank), null))
                .isInstanceOf(AadhaarQrFileReader.NoQrFound.class);
    }

    @Test
    void saysWhenTheFileIsNeitherAnImageNorAPdf() {
        assertThatThrownBy(() -> AadhaarQrFileReader.read("hello".getBytes(), null))
                .isInstanceOf(AadhaarQrFileReader.NotAnImageOrPdf.class);
    }
}
