package com.khatiyan.d_modules.billing.service;

import java.awt.Color;
import java.awt.Font;
import java.awt.FontFormatException;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.font.FontRenderContext;
import java.awt.font.TextAttribute;
import java.awt.font.TextLayout;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.text.AttributedString;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

import javax.imageio.ImageIO;

import org.springframework.core.io.ClassPathResource;

/**
 * Indian-script text on the receipt, drawn as an image (user, 2026-11-25).
 *
 * <p>OpenHTMLtoPDF cannot join the letters of Bengali, Hindi, Tamil and the other
 * Indian scripts: a conjunct comes out as its separate pieces. Java's own text
 * drawing does it correctly, so any text holding an Indian script is drawn whole,
 * with the bundled Noto font for each script (Inter for the rest), into a PNG at
 * four times its printed size and placed inline. English text stays text.
 *
 * <p>Each Indian-script word is its own image, so a long line still wraps between
 * words. The words cannot be selected in the PDF; each image's {@code alt} carries
 * its word.
 */
final class IndicTextImage {

    /** Drawing size in pixels; the CSS shows the image at 1.2em high, so this is about 4x a 12px line. */
    private static final float DRAW_SIZE = 48f;
    private static final double LINE_EM = 1.2;
    private static final Color INK = new Color(0x0c, 0x17, 0x34);

    private IndicTextImage() {
    }

    /** The Noto font for each script, by the first code point of its Unicode block. */
    private static final class Fonts {
        static final Map<Integer, Font> BY_BLOCK = new LinkedHashMap<>();
        static final Font LATIN;

        static {
            BY_BLOCK.put(0x0900, load("NotoSansDevanagari"));
            BY_BLOCK.put(0x0980, load("NotoSansBengali"));
            BY_BLOCK.put(0x0A00, load("NotoSansGurmukhi"));
            BY_BLOCK.put(0x0A80, load("NotoSansGujarati"));
            BY_BLOCK.put(0x0B00, load("NotoSansOriya"));
            BY_BLOCK.put(0x0B80, load("NotoSansTamil"));
            BY_BLOCK.put(0x0C00, load("NotoSansTelugu"));
            BY_BLOCK.put(0x0C80, load("NotoSansKannada"));
            BY_BLOCK.put(0x0D00, load("NotoSansMalayalam"));
            BY_BLOCK.put(0x0600, load("NotoNaskhArabic"));
            LATIN = load("Inter-Regular");
        }

        private static Font load(String name) {
            try (InputStream in = new ClassPathResource("receipt/fonts/" + name + ".ttf").getInputStream()) {
                return Font.createFont(Font.TRUETYPE_FONT, in);
            } catch (IOException ex) {
                throw new UncheckedIOException("Receipt font missing: " + name, ex);
            } catch (FontFormatException ex) {
                throw new IllegalStateException("Receipt font unreadable: " + name, ex);
            }
        }
    }

    /** Devanagari to Malayalam (U+0900–U+0DFF) or Arabic (U+0600–U+06FF). */
    static boolean hasIndianScript(String text) {
        return text != null && text.codePoints().anyMatch(cp -> blockOf(cp) != null);
    }

    /** The escaped text, or an inline image of it when it holds an Indian script. */
    static String html(String text, boolean bold) {
        if (text == null || text.isEmpty()) {
            return "";
        }
        if (!hasIndianScript(text)) {
            return escape(text);
        }
        // Word by word (final review, 2026-11-25): one image for the whole line could
        // not wrap and ran out of its table cell. Letters join inside a word, so a
        // word stays whole; English words stay text.
        String[] words = text.split(" ", -1);
        StringBuilder html = new StringBuilder();
        for (int i = 0; i < words.length; i++) {
            if (i > 0) {
                html.append(' ');
            }
            html.append(hasIndianScript(words[i]) ? image(words[i], bold) : escape(words[i]));
        }
        return html.toString();
    }

    private static String image(String text, boolean bold) {
        BufferedImage image = draw(text, bold);
        double widthEm = LINE_EM * image.getWidth() / image.getHeight();
        return "<img class=\"indic\" alt=\"" + escape(text) + "\" style=\"width:"
                + String.format(Locale.ROOT, "%.3f", widthEm) + "em;height:" + LINE_EM + "em\" src=\"data:image/png;base64,"
                + Base64.getEncoder().encodeToString(png(image)) + "\"/>";
    }

    private static Integer blockOf(int codePoint) {
        if (codePoint >= 0x0600 && codePoint <= 0x06FF) {
            return 0x0600;
        }
        if (codePoint < 0x0900 || codePoint > 0x0DFF) {
            return null;
        }
        int start = 0x0900 + ((codePoint - 0x0900) / 0x80) * 0x80;
        return Fonts.BY_BLOCK.containsKey(start) ? start : null;
    }

    private static BufferedImage draw(String text, boolean bold) {
        int style = bold ? Font.BOLD : Font.PLAIN;
        AttributedString attributed = new AttributedString(text);
        // One font per character: its script's Noto, Inter for everything else. Joiners
        // (ZWJ, ZWNJ) and combining marks sit in the Indian blocks or stay with Inter,
        // which is fine: shaping happens inside a run, and a run is one script.
        int index = 0;
        while (index < text.length()) {
            int codePoint = text.codePointAt(index);
            Integer block = blockOf(codePoint);
            boolean joiner = codePoint == 0x200C || codePoint == 0x200D;
            Font base = block != null ? Fonts.BY_BLOCK.get(block)
                    : joiner && index > 0 && blockOf(text.codePointBefore(index)) != null
                            ? Fonts.BY_BLOCK.get(blockOf(text.codePointBefore(index)))
                            : Fonts.LATIN;
            int next = index + Character.charCount(codePoint);
            attributed.addAttribute(TextAttribute.FONT, base.deriveFont(style, DRAW_SIZE), index, next);
            index = next;
        }

        FontRenderContext context = new FontRenderContext(null, true, true);
        TextLayout layout = new TextLayout(attributed.getIterator(), context);
        int width = (int) Math.ceil(layout.getAdvance()) + 4;
        int height = (int) Math.ceil(layout.getAscent() + layout.getDescent() + layout.getLeading()) + 4;

        BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB);
        Graphics2D graphics = image.createGraphics();
        try {
            graphics.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
            graphics.setRenderingHint(RenderingHints.KEY_FRACTIONALMETRICS, RenderingHints.VALUE_FRACTIONALMETRICS_ON);
            graphics.setColor(INK);
            layout.draw(graphics, 2, 2 + layout.getAscent());
        } finally {
            graphics.dispose();
        }
        return image;
    }

    private static byte[] png(BufferedImage image) {
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            ImageIO.write(image, "png", out);
            return out.toByteArray();
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
    }

    /** XML-escaped, the receipt's own rule (it parses XHTML). */
    private static String escape(String value) {
        return value
                .replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&apos;");
    }
}
