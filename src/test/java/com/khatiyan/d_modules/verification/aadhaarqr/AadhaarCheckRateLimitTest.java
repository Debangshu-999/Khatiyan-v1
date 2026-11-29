package com.khatiyan.d_modules.verification.aadhaarqr;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.khatiyan.c_shared.exception.BusinessException;
import com.khatiyan.c_shared.rate_limit.RateLimitResult;
import com.khatiyan.c_shared.rate_limit.RateLimitService;

/**
 * A tenant may run the Aadhaar file check only a few times an hour (user,
 * 2026-11-28), counted per person in Valkey, apart from any attempts an owner
 * grants.
 */
class AadhaarCheckRateLimitTest {

    private final RateLimitService limits = mock(RateLimitService.class);
    private final UUID tenant = UUID.randomUUID();
    private final AadhaarCheckRateLimit limit = new AadhaarCheckRateLimit(limits, 5);

    @Test
    void withinTheHourItPasses() {
        when(limits.consume(eq("rl:aadhaar-file:user:" + tenant), eq(5), eq(3600)))
                .thenReturn(RateLimitResult.allowed(4));

        assertThatCode(() -> limit.check(tenant)).doesNotThrowAnyException();
    }

    @Test
    void overTheLimitItIsRefusedWithItsOwnCode() {
        when(limits.consume(eq("rl:aadhaar-file:user:" + tenant), eq(5), eq(3600)))
                .thenReturn(RateLimitResult.rejected(1200));

        assertThatThrownBy(() -> limit.check(tenant))
                .isInstanceOf(BusinessException.class)
                .hasMessage("Too many requests. Try again after some time.")
                .extracting(problem -> ((BusinessException) problem).getCode())
                .isEqualTo("AADHAAR_CHECK_RATE_LIMITED");
    }
}
