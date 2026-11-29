package com.khatiyan.d_modules.verification.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.khatiyan.c_shared.exception.ValidationException;
import com.khatiyan.d_modules.servicebalance.model.ServiceCode;

/**
 * Aadhaar has no limit on tries, every other check keeps its attempts
 * (user, 2026-11-28: Aadhaar is checked offline for free; tries stay for paid
 * checks like a future PAN check through Decentro).
 */
class VerificationGrantTest {

    private static VerificationGrant grant(ServiceCode service, int attempts) {
        UUID owner = UUID.randomUUID();
        return VerificationGrant.order(
                UUID.randomUUID(), owner, UUID.randomUUID(), UUID.randomUUID(), service, attempts, owner);
    }

    @Test
    void anAadhaarCheckNeverRunsOut() {
        VerificationGrant aadhaar = grant(ServiceCode.AADHAAR, 0);

        for (int tries = 0; tries < 20; tries++) {
            aadhaar.useAttempt();
        }

        assertThat(aadhaar.getStatus()).isEqualTo(VerificationGrantStatus.PENDING);
        assertThat(aadhaar.getAttemptsUsed()).isEqualTo(20);
        assertThat(aadhaar.hasLimitedTries()).isFalse();
    }

    @Test
    void anAadhaarCheckIgnoresAnAttemptCountAndTakesNoTopUp() {
        VerificationGrant aadhaar = grant(ServiceCode.AADHAAR, 9);

        assertThat(aadhaar.getAttemptsGranted()).isZero();
        assertThatThrownBy(() -> aadhaar.addAttempts(2)).isInstanceOf(ValidationException.class);
        assertThatThrownBy(() -> aadhaar.grantMoreAttempts(2)).isInstanceOf(ValidationException.class);
    }

    @Test
    void aPaidCheckRunsOutAndATopUpOpensItAgain() {
        VerificationGrant paid = grant(ServiceCode.AADHAAR_OKYC, 1);

        paid.useAttempt();

        assertThat(paid.getStatus()).isEqualTo(VerificationGrantStatus.EXHAUSTED);
        assertThatThrownBy(paid::useAttempt).isInstanceOf(ValidationException.class);
        paid.addAttempts(2);
        assertThat(paid.getStatus()).isEqualTo(VerificationGrantStatus.PENDING);
        assertThat(paid.attemptsRemaining()).isEqualTo(2);
    }

    @Test
    void aPaidCheckStillNeedsOneToFiveAttempts() {
        assertThatThrownBy(() -> grant(ServiceCode.AADHAAR_OKYC, 0)).isInstanceOf(ValidationException.class);
        assertThatThrownBy(() -> grant(ServiceCode.AADHAAR_OKYC, 6)).isInstanceOf(ValidationException.class);
    }
}
