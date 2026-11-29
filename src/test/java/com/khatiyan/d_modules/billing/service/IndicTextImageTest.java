package com.khatiyan.d_modules.billing.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;

/**
 * Indian-script text on the receipt is drawn as an image (user, 2026-11-25): the
 * PDF engine cannot join Bengali, Hindi or Tamil letters, Java's text drawing can.
 */
class IndicTextImageTest {

    private static final Pattern WIDTH = Pattern.compile("width:([0-9.]+)em");

    private static double width(String html) {
        Matcher matcher = WIDTH.matcher(html);
        assertThat(matcher.find()).as(html).isTrue();
        return Double.parseDouble(matcher.group(1));
    }

    @Test
    void englishStaysTextAndIsEscaped() {
        assertThat(IndicTextImage.html("Sky Luxury PG", false)).isEqualTo("Sky Luxury PG");
        assertThat(IndicTextImage.html("Ram & Sons PG", false)).isEqualTo("Ram &amp; Sons PG");
        assertThat(IndicTextImage.hasIndianScript("Sky Luxury PG")).isFalse();
    }

    @Test
    void indianScriptBecomesAnInlineImage() {
        String html = IndicTextImage.html("স্কাই লাক্সারি পিজি", true);
        assertThat(IndicTextImage.hasIndianScript("স্কাই")).isTrue();
        assertThat(html).startsWith("<img class=\"indic\"").contains("data:image/png;base64,")
                .contains("alt=\"স্কাই\"").contains("alt=\"লাক্সারি\"");
    }

    /**
     * One image per Indian-script word, with spaces between (final review, 2026-11-25):
     * a whole-line image could not wrap and ran out of its table cell. Letters
     * join inside a word, so a word is the unit that must stay whole.
     */
    @Test
    void eachIndianWordIsItsOwnImageSoTheLineCanWrap() {
        String mixed = IndicTextImage.html("Sky Luxury PG কলকাতা", false);
        assertThat(mixed).startsWith("Sky Luxury PG <img").containsOnlyOnce("<img");
        String address = IndicTextImage.html("১২ গাছিবৌলি রোড, হায়দরাবাদ", false);
        assertThat(address.split("<img", -1)).hasSize(5);
        assertThat(address).contains("/> <img");
    }

    @Test
    void theImageIsAsWideAsItsText() {
        assertThat(width(IndicTextImage.html("কল", false)))
                .isLessThan(width(IndicTextImage.html("কলকাতাকলকাতা", false)));
    }

    @Test
    void everyIndianScriptAndUrduDraws() {
        for (String text : new String[] {"मैं ठीक हूँ", "நான் நலம்", "నేను బాగున్నాను", "હું ઠીક છું", "ನಾನು ಚೆನ್ನಾಗಿದ್ದೇನೆ",
                "ഞാൻ സുഖമാണ്", "ਮੈਂ ਠੀਕ ਹਾਂ", "ମୁଁ ଭଲ ଅଛି", "میں ٹھیک ہوں"}) {
            assertThat(IndicTextImage.html(text, false)).as(text).startsWith("<img class=\"indic\"");
        }
    }
}
