package com.khatiyan.a_auth.service;

/**
 * SMS text in the GSM-7 alphabet only (user, 2026-11-25). One character outside it
 * sends the whole message as Unicode SMS: 70 characters a part instead of 160, so
 * a message costs about 2.5 times as much. The rupee sign was already doing that to
 * every cash-code SMS, so it becomes "Rs.". Anything else outside the alphabet (an
 * Indian-script property name, an accented letter) drops the detail, and the code
 * goes alone.
 */
public final class SmsText {

    /** The GSM 03.38 basic set: letters, digits, space, newline and the punctuation an SMS here uses. */
    private static final String GSM7_PUNCTUATION = " \n.,:;!?'\"()-/@&%+=*#_<>$";

    private SmsText() {
    }

    /** The text with the rupee sign as "Rs.", or null when it is null or still has a character outside GSM-7. */
    public static String plain(String text) {
        if (text == null) {
            return null;
        }
        String replaced = text.replace("₹", "Rs.");
        for (int i = 0; i < replaced.length(); i++) {
            char c = replaced.charAt(i);
            boolean letterOrDigit = (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9');
            if (!letterOrDigit && GSM7_PUNCTUATION.indexOf(c) < 0) {
                return null;
            }
        }
        return replaced;
    }
}
