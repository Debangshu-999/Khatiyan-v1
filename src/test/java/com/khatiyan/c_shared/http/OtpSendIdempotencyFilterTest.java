package com.khatiyan.c_shared.http;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import jakarta.servlet.FilterChain;

/**
 * Sending a code is idempotent per press (user, 2026-11-27): a double tap or a
 * network retry carries the same Idempotency-Key and gets the first answer back
 * instead of "Please wait before requesting another code", and no second code
 * is sent.
 */
class OtpSendIdempotencyFilterTest {

    private static final String CASH = "/api/v1/billing/cycles/7b0a1f7e-0000-4000-8000-000000000001/manual-payment/cash-code";

    private final Map<String, OtpSendIdempotencyFilter.Stored> memory = new HashMap<>();
    private final OtpSendIdempotencyFilter.Store store = new OtpSendIdempotencyFilter.Store() {
        @Override
        public Optional<OtpSendIdempotencyFilter.Stored> find(String key) {
            return Optional.ofNullable(memory.get(key));
        }

        @Override
        public void save(String key, OtpSendIdempotencyFilter.Stored stored) {
            memory.put(key, stored);
        }
    };
    private final OtpSendIdempotencyFilter filter = new OtpSendIdempotencyFilter(store, 0);
    private final AtomicInteger sends = new AtomicInteger();

    private final FilterChain sendsACode = (request, response) -> {
        if (sends.incrementAndGet() > 1) {
            ((jakarta.servlet.http.HttpServletResponse) response).setStatus(429);
            response.getWriter().write("{\"message\":\"Please wait before requesting another code\"}");
            return;
        }
        response.setContentType("application/json");
        response.getWriter().write("{\"sentTo\":\"+91 ••••• •3220\"}");
    };

    @Test
    void aRepeatWithTheSameKeyGetsTheFirstAnswerAndSendsNothing() throws Exception {
        MockHttpServletResponse first = post(CASH, "press-1", "Bearer token-a");
        MockHttpServletResponse second = post(CASH, "press-1", "Bearer token-a");

        assertThat(sends.get()).isEqualTo(1);
        assertThat(first.getStatus()).isEqualTo(200);
        assertThat(second.getStatus()).isEqualTo(200);
        assertThat(second.getContentAsString(StandardCharsets.UTF_8)).isEqualTo("{\"sentTo\":\"+91 ••••• •3220\"}");
    }

    @Test
    void aTwinRefusedWhileTheFirstRanIsAnsweredWithTheFirstsAnswer() throws Exception {
        // The twin arrives at the same instant, so the cache is still empty when it
        // starts; the first finishes while it waits, and its answer replaces the refusal.
        FilterChain twin = (request, response) -> {
            memory.put(memory.isEmpty() ? cacheKeyOfOnlyCall() : null, new OtpSendIdempotencyFilter.Stored(200, "application/json", "{\"sentTo\":\"x\"}"));
            ((jakarta.servlet.http.HttpServletResponse) response).setStatus(429);
            response.getWriter().write("{\"message\":\"Please wait\"}");
        };
        MockHttpServletRequest request = request(CASH, "press-2", "Bearer token-a");
        lastKey = filter.cacheKey(request, "press-2");
        MockHttpServletResponse response = new MockHttpServletResponse();

        filter.doFilter(request, response, twin);

        assertThat(response.getStatus()).isEqualTo(200);
        assertThat(response.getContentAsString()).isEqualTo("{\"sentTo\":\"x\"}");
    }

    @Test
    void aNewPressIsANewKeyAndIsRefusedAsBefore() throws Exception {
        post(CASH, "press-1", "Bearer token-a");
        MockHttpServletResponse resend = post(CASH, "press-2", "Bearer token-a");

        assertThat(sends.get()).isEqualTo(2);
        assertThat(resend.getStatus()).isEqualTo(429);
    }

    @Test
    void anotherSignedInPersonNeverGetsSomeoneElsesAnswer() throws Exception {
        post(CASH, "press-1", "Bearer token-a");
        MockHttpServletResponse other = post(CASH, "press-1", "Bearer token-b");

        assertThat(sends.get()).isEqualTo(2);
        assertThat(other.getStatus()).isEqualTo(429);
    }

    @Test
    void withoutAKeyOrOnAnotherPathNothingChanges() throws Exception {
        post(CASH, null, "Bearer token-a");
        post(CASH, null, "Bearer token-a");
        assertThat(sends.get()).isEqualTo(2);
        assertThat(filter.shouldNotFilter(request("/api/v1/billing/cycles/x/manual-payment", "press-1", "Bearer a"))).isTrue();
        assertThat(filter.shouldNotFilter(request("/api/v1/auth/otp/request", "press-1", null))).isFalse();
        assertThat(filter.shouldNotFilter(request("/api/v1/auth/email/login/request", "k", null))).isFalse();
        assertThat(filter.shouldNotFilter(request("/api/v1/auth/pin/reset/request", "k", null))).isFalse();
        assertThat(filter.shouldNotFilter(request("/api/v1/auth/pin/reset/email/request", "k", null))).isFalse();
        assertThat(filter.shouldNotFilter(request("/api/v1/compliance/me/agreement/signing-code", "k", "Bearer a"))).isFalse();
        assertThat(filter.shouldNotFilter(request("/api/v1/properties/p1/booking-requests/r1/token/cash-code", "k", "Bearer a"))).isFalse();
    }

    @Test
    void aFailureIsNotRemembered() throws Exception {
        FilterChain fails = (request, response) -> ((jakarta.servlet.http.HttpServletResponse) response).setStatus(503);
        filter.doFilter(request(CASH, "press-9", "Bearer a"), new MockHttpServletResponse(), fails);
        assertThat(memory).isEmpty();
    }

    private String lastKey;

    private String cacheKeyOfOnlyCall() {
        return lastKey;
    }

    private MockHttpServletResponse post(String path, String key, String auth) throws Exception {
        MockHttpServletResponse response = new MockHttpServletResponse();
        filter.doFilter(request(path, key, auth), response, sendsACode);
        return response;
    }

    private static MockHttpServletRequest request(String path, String key, String auth) {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", path);
        request.setRequestURI(path);
        if (key != null) {
            request.addHeader(OtpSendIdempotencyFilter.HEADER, key);
        }
        if (auth != null) {
            request.addHeader("Authorization", auth);
        }
        return request;
    }
}
