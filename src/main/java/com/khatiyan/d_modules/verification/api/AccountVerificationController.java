package com.khatiyan.d_modules.verification.api;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.khatiyan.c_shared.exception.BusinessException;
import com.khatiyan.c_shared.identity.UserPrincipal;
import com.khatiyan.d_modules.verification.aadhaarqr.AadhaarCheckRateLimit;
import com.khatiyan.d_modules.verification.aadhaarqr.AadhaarFileCredentials;
import com.khatiyan.d_modules.verification.api.dto.VerifiedTenantResponse;
import com.khatiyan.d_modules.verification.service.VerificationService;

import jakarta.validation.Valid;

/**
 * The Verified tenant badge from the Account screen (user, 2026-11-28): read it,
 * or earn it with the e-Aadhaar PDF, with no tenancy behind the check.
 */
@RestController
@RequestMapping("/api/v1/me/verified-tenant")
public class AccountVerificationController {

    private final VerificationService verificationService;
    private final AadhaarFileCredentials aadhaarFiles;
    private final AadhaarCheckRateLimit aadhaarCheckRateLimit;

    public AccountVerificationController(VerificationService verificationService, AadhaarFileCredentials aadhaarFiles,
            AadhaarCheckRateLimit aadhaarCheckRateLimit) {
        this.verificationService = verificationService;
        this.aadhaarFiles = aadhaarFiles;
        this.aadhaarCheckRateLimit = aadhaarCheckRateLimit;
    }

    @GetMapping
    public VerifiedTenantResponse badge(@AuthenticationPrincipal UserPrincipal user) {
        return VerifiedTenantResponse.from(verificationService.verifiedTenantStatus(user.userId()));
    }

    /**
     * The same limit as the tenancy check, before anything else; then the
     * blocked rule (a badge holder in a tenancy), before the file is read.
     */
    @PostMapping("/aadhaar-file")
    public ResponseEntity<VerificationService.AccountCheckResult> verifyWithAadhaarFile(
            @AuthenticationPrincipal UserPrincipal user,
            @Valid @RequestBody VerificationController.AadhaarFileRequest request) {
        aadhaarCheckRateLimit.check(user.userId());
        verificationService.requireCanVerifyAccount(user.userId());
        byte[] file;
        try {
            file = java.util.Base64.getDecoder().decode(request.fileBase64().trim());
        } catch (IllegalArgumentException notBase64) {
            throw new BusinessException("AADHAAR_PDF_ONLY", "Upload your e-Aadhaar PDF, downloaded from the UIDAI website.");
        }
        if (file.length > 10 * 1024 * 1024) {
            throw new BusinessException("AADHAAR_FILE_TOO_LARGE", "The PDF is larger than 5 MB. Upload the e-Aadhaar as downloaded.");
        }
        return ResponseEntity.ok(verificationService.verifyAccountWithAadhaarFile(
                user.userId(), aadhaarFiles.read(file, request.password())));
    }
}
