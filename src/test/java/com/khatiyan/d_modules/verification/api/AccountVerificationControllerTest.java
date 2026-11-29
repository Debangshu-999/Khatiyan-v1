package com.khatiyan.d_modules.verification.api;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Base64;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.mockito.InOrder;

import com.khatiyan.c_shared.exception.BusinessException;
import com.khatiyan.c_shared.identity.UserPrincipal;
import com.khatiyan.d_modules.verification.aadhaarqr.AadhaarCheckRateLimit;
import com.khatiyan.d_modules.verification.aadhaarqr.AadhaarFileCredentials;
import com.khatiyan.d_modules.verification.service.VerificationService;

/** The account's own Aadhaar check (user, 2026-11-28): the hourly limit first, then the blocked rule, then the file. */
class AccountVerificationControllerTest {

    private final VerificationService service = mock(VerificationService.class);
    private final AadhaarFileCredentials files = mock(AadhaarFileCredentials.class);
    private final AadhaarCheckRateLimit limit = mock(AadhaarCheckRateLimit.class);
    private final AccountVerificationController controller = new AccountVerificationController(service, files, limit);
    private final UUID userId = UUID.randomUUID();
    private final UserPrincipal user = new UserPrincipal(userId, "+919800000002", "USER", null);
    private final VerificationController.AadhaarFileRequest request =
            new VerificationController.AadhaarFileRequest(Base64.getEncoder().encodeToString(new byte[] {1, 2}), "pw");

    @Test
    void accountCheckUsesTheHourlyLimit() {
        when(service.verifiedTenantStatus(userId)).thenReturn(
                new VerificationService.VerifiedTenantStatus(null, true, null));

        controller.verifyWithAadhaarFile(user, request);

        InOrder order = inOrder(limit, service, files);
        order.verify(limit).check(userId);
        order.verify(service).requireCanVerifyAccount(userId);
        order.verify(files).read(any(), any());
    }

    @Test
    void aRefusedLimitReadsNothing() {
        doThrow(new BusinessException("AADHAAR_CHECK_RATE_LIMITED", "Too many requests. Try again after some time.")).when(limit).check(userId);

        assertThatThrownBy(() -> controller.verifyWithAadhaarFile(user, request)).isInstanceOf(BusinessException.class);
        verify(files, never()).read(any(), any());
    }
}
