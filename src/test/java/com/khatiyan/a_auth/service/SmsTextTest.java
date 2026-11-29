package com.khatiyan.a_auth.service;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** SMS stays in the GSM-7 alphabet, so it is never sent as costlier Unicode SMS (user, 2026-11-25). */
class SmsTextTest {

    @Test
    void theRupeeSignBecomesRs() {
        assertThat(SmsText.plain("Share this code only if you have paid ₹1,500.00 in cash for bill BIL-2026-000301."))
                .isEqualTo("Share this code only if you have paid Rs.1,500.00 in cash for bill BIL-2026-000301.");
    }

    @Test
    void anythingOutsideGsm7IsDropped() {
        assertThat(SmsText.plain("Paid for স্কাই লাক্সারি")).isNull();
        assertThat(SmsText.plain("Paid for José")).isNull();
    }

    @Test
    void nullStaysNull() {
        assertThat(SmsText.plain(null)).isNull();
    }
}
