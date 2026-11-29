package com.khatiyan.c_shared.http;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.regex.Pattern;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.ContentCachingResponseWrapper;

import com.khatiyan.c_shared.valkey.ValkeyHealth;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;

/**
 * Every request that sends a code is idempotent per press (user, 2026-11-27).
 *
 * <p>The app sends an {@code Idempotency-Key} that stays the same for one press
 * of a Send code button: a double tap, or a retry after a slow network. The
 * first request runs; its answer is kept for 10 minutes; a repeat with the same
 * key gets that answer back and sends nothing.
 *
 * <p>The OTP send schedule already serialises two sends to one number and
 * refuses a second within 30 seconds, so a repeat that ran at the same instant
 * as the first is refused. When that refusal belongs to a press whose first
 * request succeeded, the refusal is swapped for the first answer.
 *
 * <p>The key is scoped to the path and the caller's Authorization header, so
 * nobody else's answer can be read back. Only successes are kept. While Valkey
 * is down the filter steps aside and requests run as before.
 */
@Slf4j
@Component
public class OtpSendIdempotencyFilter extends OncePerRequestFilter {

    public static final String HEADER = "Idempotency-Key";
    static final Duration KEEP = Duration.ofMinutes(10);
    private static final String PREFIX = "khatiyan:idem:otp:";
    private static final int MAX_KEY_LENGTH = 100;

    /** The endpoints that send a code: sign-in, PIN, email, agreement signing, cash for a bill or a token. */
    static final List<Pattern> CODE_SENDS = List.of(
            Pattern.compile("^/api/v1/auth/otp/request$"),
            Pattern.compile("^/api/v1/auth/email/login/request$"),
            Pattern.compile("^/api/v1/auth/pin/reset/request$"),
            Pattern.compile("^/api/v1/auth/pin/reset/email/request$"),
            Pattern.compile("^/api/v1/compliance/me/agreement/signing-code$"),
            Pattern.compile("^/api/v1/billing/cycles/[^/]+/manual-payment/cash-code$"),
            Pattern.compile("^/api/v1/properties/[^/]+/booking-requests/[^/]+/token/cash-code$"));

    /** A kept answer. */
    public record Stored(int status, String contentType, String body) {
    }

    /** Where answers are kept. */
    public interface Store {
        Optional<Stored> find(String key);

        void save(String key, Stored stored);
    }

    private final Store store;
    /** How long a refused twin waits for the first request's answer to be kept. */
    private final long twinWaitMillis;

    @Autowired
    public OtpSendIdempotencyFilter(StringRedisTemplate valkey, ValkeyHealth valkeyHealth) {
        this(new ValkeyStore(valkey, valkeyHealth), 1_500);
    }

    OtpSendIdempotencyFilter(Store store, long twinWaitMillis) {
        this.store = store;
        this.twinWaitMillis = twinWaitMillis;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        if (!"POST".equalsIgnoreCase(request.getMethod())) {
            return true;
        }
        String key = request.getHeader(HEADER);
        if (key == null || key.isBlank() || key.length() > MAX_KEY_LENGTH) {
            return true;
        }
        String path = request.getRequestURI();
        return CODE_SENDS.stream().noneMatch(pattern -> pattern.matcher(path).matches());
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String cacheKey = cacheKey(request, request.getHeader(HEADER));
        Optional<Stored> kept = find(cacheKey);
        if (kept.isPresent()) {
            replay(response, kept.get());
            return;
        }

        ContentCachingResponseWrapper wrapper = new ContentCachingResponseWrapper(response);
        chain.doFilter(request, wrapper);
        int status = wrapper.getStatus();

        if (status >= 200 && status < 300) {
            save(cacheKey, new Stored(status, wrapper.getContentType(),
                    new String(wrapper.getContentAsByteArray(), StandardCharsets.UTF_8)));
        } else if (status == 429) {
            // A twin of this press may have sent the code a moment ago.
            Optional<Stored> twin = awaitTwin(cacheKey);
            if (twin.isPresent()) {
                wrapper.resetBuffer();
                response.reset();
                replay(response, twin.get());
                return;
            }
        }
        wrapper.copyBodyToResponse();
    }

    /** The path, the caller and the press, hashed. */
    String cacheKey(HttpServletRequest request, String idempotencyKey) {
        String caller = request.getHeader("Authorization");
        String raw = request.getRequestURI() + "|" + (caller == null ? "anonymous" : caller) + "|" + idempotencyKey;
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(raw.getBytes(StandardCharsets.UTF_8));
            return PREFIX + HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    private Optional<Stored> awaitTwin(String cacheKey) {
        long deadline = System.nanoTime() + Duration.ofMillis(twinWaitMillis).toNanos();
        while (true) {
            Optional<Stored> twin = find(cacheKey);
            if (twin.isPresent() || System.nanoTime() >= deadline) {
                return twin;
            }
            try {
                Thread.sleep(100);
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                return Optional.empty();
            }
        }
    }

    private Optional<Stored> find(String key) {
        try {
            return store.find(key);
        } catch (RuntimeException unavailable) {
            log.warn("Idempotency store unavailable on read: {}", unavailable.getMessage());
            return Optional.empty();
        }
    }

    private void save(String key, Stored stored) {
        try {
            store.save(key, stored);
        } catch (RuntimeException unavailable) {
            log.warn("Idempotency store unavailable on write: {}", unavailable.getMessage());
        }
    }

    private static void replay(HttpServletResponse response, Stored stored) throws IOException {
        response.setStatus(stored.status());
        if (stored.contentType() != null) {
            response.setContentType(stored.contentType());
        }
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        if (stored.body() != null && !stored.body().isEmpty()) {
            response.getWriter().write(stored.body());
        }
    }

    /** Answers kept in Valkey for 10 minutes. Skipped while Valkey is down. */
    static final class ValkeyStore implements Store {
        private static final String SEPARATOR = "\u001F";
        private final StringRedisTemplate valkey;
        private final ValkeyHealth health;

        ValkeyStore(StringRedisTemplate valkey, ValkeyHealth health) {
            this.valkey = valkey;
            this.health = health;
        }

        @Override
        public Optional<Stored> find(String key) {
            if (!health.available()) {
                return Optional.empty();
            }
            try {
                String value = valkey.opsForValue().get(key);
                if (value == null) {
                    return Optional.empty();
                }
                String[] parts = value.split(SEPARATOR, 3);
                return Optional.of(new Stored(Integer.parseInt(parts[0]),
                        parts[1].isEmpty() ? null : parts[1], parts.length > 2 ? parts[2] : ""));
            } catch (DataAccessException unavailable) {
                return Optional.empty();
            }
        }

        @Override
        public void save(String key, Stored stored) {
            if (!health.available()) {
                return;
            }
            try {
                valkey.opsForValue().set(key, stored.status() + SEPARATOR
                        + (stored.contentType() == null ? "" : stored.contentType()) + SEPARATOR
                        + (stored.body() == null ? "" : stored.body()), KEEP);
            } catch (DataAccessException unavailable) {
                // Nothing kept: a repeat runs again and is refused by the schedule, as before.
            }
        }
    }
}
