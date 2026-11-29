package com.khatiyan.d_modules.compliance.model;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/**
 * A tenant verified by e-KYC also declares the Aadhaar was their own; a manually
 * verified one does not (user, 2026-11-28).
 */
class LegalStatementEkycTest {

    private static final LegalStatement PLAIN = LegalStatement.TENANCY_AGREEMENT_ACCEPTANCE;
    private static final LegalStatement EKYC = LegalStatement.TENANCY_AGREEMENT_ACCEPTANCE_EKYC;

    @Test
    void theEkycWordingIsThePlainWordingWithTheAadhaarDeclaration() {
        assertThat(EKYC.text()).contains("the Aadhaar I submitted for identity verification is my own");
        assertThat(PLAIN.text()).doesNotContain("Aadhaar I submitted");
        // Everything the plain statement says, the e-KYC one says too.
        for (String paragraph : PLAIN.text().split("\n\n")) {
            assertThat(EKYC.text()).contains(paragraph);
        }
        assertThat(EKYC.key()).isEqualTo("TENANCY_AGREEMENT_ACCEPTANCE_EKYC");
        assertThat(EKYC.version()).isEqualTo(1);
    }

    @Test
    void thePlainWordingIsUnchanged() {
        assertThat(PLAIN.version()).isEqualTo(1);
        assertThat(PLAIN.text()).startsWith("I confirm that I have reviewed and understood the tenancy terms");
    }
}
