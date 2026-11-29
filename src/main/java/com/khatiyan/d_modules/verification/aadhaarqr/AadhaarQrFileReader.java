package com.khatiyan.d_modules.verification.aadhaarqr;

import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;

import javax.imageio.ImageIO;

import org.apache.pdfbox.cos.COSName;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDResources;
import org.apache.pdfbox.pdmodel.graphics.PDXObject;
import org.apache.pdfbox.pdmodel.graphics.form.PDFormXObject;
import org.apache.pdfbox.pdmodel.graphics.image.PDImageXObject;
import org.apache.pdfbox.pdmodel.encryption.InvalidPasswordException;
import org.apache.pdfbox.rendering.ImageType;
import org.apache.pdfbox.rendering.PDFRenderer;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.Binarizer;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.DecodeHintType;
import com.google.zxing.LuminanceSource;
import com.google.zxing.ReaderException;
import com.google.zxing.client.j2se.BufferedImageLuminanceSource;
import com.google.zxing.common.GlobalHistogramBinarizer;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;

/**
 * Finds the Aadhaar secure QR in an uploaded file and returns what it says
 * (user, 2026-11-28). Phone camera scanners, Google Lens included, could not
 * read the dense QR on a printed laminated card, so the backend reads the file.
 *
 * <p>Takes a photo of the card's QR side (JPEG or PNG) or the e-Aadhaar PDF with
 * its password. Each image is tried at its own size and at smaller ones, with
 * two ways of telling black from white, because a phone photo of a laminated
 * card has glare and grain a live scanner gives up on.
 *
 * <p>Reading proves nothing. The text goes to {@link AadhaarSecureQrDecoder} and
 * {@link AadhaarSecureQrVerifier} for UIDAI's signature.
 */
public final class AadhaarQrFileReader {

    public static class NoQrFound extends RuntimeException {
        public NoQrFound() {
            super("No QR code could be read in this file");
        }
    }

    public static class WrongPdfPassword extends RuntimeException {
        public WrongPdfPassword() {
            super("The PDF password is not right");
        }
    }

    public static class NotAnImageOrPdf extends RuntimeException {
        public NotAnImageOrPdf() {
            super("Upload a photo or the e-Aadhaar PDF");
        }
    }

    /** Larger than any phone photo or e-Aadhaar, refused before it is opened. */
    static final int MOST_BYTES = 15 * 1024 * 1024;
    /** About 48 megapixels: beyond any phone photo, so a crafted image cannot exhaust memory. */
    private static final long MOST_PIXELS = 48_000_000L;
    /** When its pictures do not read, the page is drawn at these resolutions, sharper each time. */
    private static final float[] PDF_DPIS = {300f, 600f};
    /** The widest side tried, then smaller ones: a dense QR in a huge photo reads better scaled down. */
    private static final int[] LONGEST_SIDES = {0, 2400, 1600, 1100};

    private AadhaarQrFileReader() {
    }

    public static String read(byte[] file, String pdfPassword) {
        if (file == null || file.length == 0 || file.length > MOST_BYTES) {
            throw new NotAnImageOrPdf();
        }
        if (isPdf(file)) {
            return readPdf(file, pdfPassword);
        }
        BufferedImage image;
        try {
            image = ImageIO.read(new ByteArrayInputStream(file));
        } catch (IOException unreadable) {
            throw new NotAnImageOrPdf();
        }
        if (image == null) {
            throw new NotAnImageOrPdf();
        }
        if ((long) image.getWidth() * image.getHeight() > MOST_PIXELS) {
            throw new NotAnImageOrPdf();
        }
        return readImage(image);
    }

    private static boolean isPdf(byte[] file) {
        return file.length > 4 && new String(file, 0, 5, StandardCharsets.ISO_8859_1).equals("%PDF-");
    }

    private static String readPdf(byte[] file, String password) {
        try (PDDocument document = PDDocument.load(file, password == null ? "" : password)) {
            int pages = Math.min(document.getNumberOfPages(), 3);
            // First the pictures stored in the PDF, at their own resolution (2026-11-28:
            // a real e-Aadhaar rendered at 300 DPI gave too few pixels per square of its
            // dense QR). Largest first: the QR is one of the bigger pictures on the page.
            List<BufferedImage> pictures = new ArrayList<>();
            for (int page = 0; page < pages; page++) {
                collectPictures(document.getPage(page).getResources(), pictures, 0);
            }
            pictures.sort((a, b) -> Long.compare((long) b.getWidth() * b.getHeight(), (long) a.getWidth() * a.getHeight()));
            for (BufferedImage picture : pictures) {
                try {
                    return readImage(picture);
                } catch (NoQrFound notThisPicture) {
                    // Try the next picture.
                }
            }
            // Then the page as drawn, sharper each time.
            PDFRenderer renderer = new PDFRenderer(document);
            for (float dpi : PDF_DPIS) {
                for (int page = 0; page < pages; page++) {
                    try {
                        return readImage(renderer.renderImageWithDPI(page, dpi, ImageType.GRAY));
                    } catch (NoQrFound notOnThisPage) {
                        // Look on.
                    }
                }
            }
            throw new NoQrFound();
        } catch (InvalidPasswordException wrong) {
            throw new WrongPdfPassword();
        } catch (IOException unreadable) {
            throw new NotAnImageOrPdf();
        }
    }

    /** The pictures in a page's resources, forms included, a few levels deep. */
    private static void collectPictures(PDResources resources, List<BufferedImage> into, int depth) throws IOException {
        if (resources == null || depth > 3) {
            return;
        }
        for (COSName name : resources.getXObjectNames()) {
            PDXObject object = resources.getXObject(name);
            if (object instanceof PDImageXObject image) {
                if ((long) image.getWidth() * image.getHeight() <= MOST_PIXELS && image.getWidth() >= 100 && image.getHeight() >= 100) {
                    into.add(image.getImage());
                }
            } else if (object instanceof PDFormXObject form) {
                collectPictures(form.getResources(), into, depth + 1);
            }
        }
    }

    private static String readImage(BufferedImage image) {
        Map<DecodeHintType, Object> hints = new EnumMap<>(DecodeHintType.class);
        hints.put(DecodeHintType.TRY_HARDER, Boolean.TRUE);
        hints.put(DecodeHintType.POSSIBLE_FORMATS, List.of(BarcodeFormat.QR_CODE));
        hints.put(DecodeHintType.CHARACTER_SET, StandardCharsets.ISO_8859_1.name());

        // A QR cropped tight to its edge, as a screenshot or a cropped photo is,
        // defeats the finder: a wider white border round it is tried as well.
        for (BufferedImage framed : List.of(image, withBorder(image))) {
            for (BufferedImage candidate : sizes(framed)) {
                LuminanceSource source = new BufferedImageLuminanceSource(candidate);
                for (Binarizer binarizer : List.of(new HybridBinarizer(source), new GlobalHistogramBinarizer(source))) {
                    try {
                        return new QRCodeReader().decode(new BinaryBitmap(binarizer), hints).getText();
                    } catch (ReaderException notHere) {
                        // Try the next way of looking at it.
                    }
                }
            }
        }
        // Last, an image that is nothing but the QR, read square by square.
        Map<DecodeHintType, Object> pure = new EnumMap<>(hints);
        pure.put(DecodeHintType.PURE_BARCODE, Boolean.TRUE);
        try {
            return new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(new BufferedImageLuminanceSource(image))), pure).getText();
        } catch (ReaderException notAPureQr) {
            throw new NoQrFound();
        }
    }

    /** The image on a white ground a fifth wider on every side. */
    private static BufferedImage withBorder(BufferedImage image) {
        int pad = Math.max(image.getWidth(), image.getHeight()) / 5;
        BufferedImage out = new BufferedImage(image.getWidth() + 2 * pad, image.getHeight() + 2 * pad, BufferedImage.TYPE_BYTE_GRAY);
        Graphics2D g = out.createGraphics();
        g.setColor(java.awt.Color.WHITE);
        g.fillRect(0, 0, out.getWidth(), out.getHeight());
        g.drawImage(image, pad, pad, null);
        g.dispose();
        return out;
    }

    private static List<BufferedImage> sizes(BufferedImage image) {
        List<BufferedImage> sizes = new ArrayList<>();
        int longest = Math.max(image.getWidth(), image.getHeight());
        // A QR stored at one or two pixels a square reads better enlarged without smoothing.
        if (longest < 1200) {
            int factor = (int) Math.ceil(1600.0 / longest);
            sizes.add(enlarged(image, Math.min(factor, 6)));
        }
        for (int side : LONGEST_SIDES) {
            if (side == 0) {
                sizes.add(image);
            } else if (side < longest) {
                sizes.add(scaled(image, side / (double) longest));
            }
        }
        return sizes;
    }

    private static BufferedImage enlarged(BufferedImage image, int factor) {
        BufferedImage out = new BufferedImage(image.getWidth() * factor, image.getHeight() * factor, BufferedImage.TYPE_BYTE_GRAY);
        Graphics2D g = out.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_NEAREST_NEIGHBOR);
        g.drawImage(image, 0, 0, out.getWidth(), out.getHeight(), null);
        g.dispose();
        return out;
    }

    private static BufferedImage scaled(BufferedImage image, double factor) {
        int width = Math.max(1, (int) Math.round(image.getWidth() * factor));
        int height = Math.max(1, (int) Math.round(image.getHeight() * factor));
        BufferedImage out = new BufferedImage(width, height, BufferedImage.TYPE_BYTE_GRAY);
        Graphics2D g = out.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
        g.drawImage(image, 0, 0, width, height, null);
        g.dispose();
        return out;
    }
}
