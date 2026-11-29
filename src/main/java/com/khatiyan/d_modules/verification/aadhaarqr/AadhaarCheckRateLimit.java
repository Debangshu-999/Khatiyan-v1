package com.khatiyan.d_modules.verification.aadhaarqr;

import java.util.UUID;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.khatiyan.c_shared.exception.BusinessException;
import com.khatiyan.c_shared.rate_limit.RateLimitService;

/**
 * How often a tenant may run the Aadhaar file check (user, 2026-11-28): a few
 * times an hour per person, counted in Valkey (this backend's memory while
 * Valkey is down, like every other limit). Apart from the attempts an owner
 * grants: Aadhaar has no limit on tries, and this only paces them.
 *
 * <p>Checked before the file is read, because reading a PDF and its signature is
 * the costly part. Every press of Verify counts, a refused file included.
 */
@Component
public class AadhaarCheckRateLimit {

    static final int WINDOW_SECONDS = 3600;
    public static final String CODE = "AADHAAR_CHECK_RATE_LIMITED";

    private final RateLimitService limits;
    private final int perHour;

    @Autowired
    public AadhaarCheckRateLimit(
            RateLimitService limits,
            @Value("${app.verification.aadhaar-file.max-per-hour:5}") int perHour) {
        this.limits = limits;
        this.perHour = perHour;
    }

    public void check(UUID tenantUserId) {
        if (!limits.consume("rl:aadhaar-file:user:" + tenantUserId, perHour, WINDOW_SECONDS).allowed()) {
            throw new BusinessException(CODE, "Too many requests. Try again after some time.");
        }
    }
}
