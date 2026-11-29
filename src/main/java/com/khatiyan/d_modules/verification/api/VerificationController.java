package com.khatiyan.d_modules.verification.api;

import java.util.List;
import java.util.UUID;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.khatiyan.c_shared.identity.UserPrincipal;
import com.khatiyan.d_modules.verification.VerificationModule;
import com.khatiyan.d_modules.verification.api.dto.AadhaarSessionResponse;
import com.khatiyan.d_modules.verification.api.dto.OtpChallengeResponse;
import com.khatiyan.d_modules.verification.api.dto.StartOtpRequest;
import com.khatiyan.d_modules.verification.api.dto.SubmitOtpRequest;
import com.khatiyan.d_modules.verification.api.dto.VerificationAttemptResponse;
import com.khatiyan.d_modules.verification.api.dto.VerificationGrantResponse;
import com.khatiyan.d_modules.verification.api.dto.VerificationResultResponse;
import com.khatiyan.d_modules.verification.service.VerificationService;
import com.khatiyan.d_modules.verification.aadhaarqr.AadhaarFileCredentials;
import com.khatiyan.c_shared.exception.BusinessException;

import jakarta.validation.Valid;

/**
 * The tenant's side of identity verification.
 *
 * <p><b>Every endpoint here acts on the signed-in tenant's own checks.</b> The
 * grant id in the path is never trusted on its own — the service refuses one
 * that belongs to somebody else, and refuses it as "not found" rather than
 * "forbidden", because confirming that a stranger's verification exists is
 * already more than a caller needs.
 *
 * <p>There is no owner-facing endpoint for starting or submitting anything, and
 * there must not be. An owner who could type a tenant's Aadhaar number would
 * make the separation this module is built on decorative.
 */
@RestController
@RequestMapping("/api/v1/verification")
public class VerificationController {

    private final VerificationModule verificationModule;
    private final VerificationService verificationService;
    private final AadhaarFileCredentials aadhaarFiles;
    private final com.khatiyan.d_modules.verification.aadhaarqr.AadhaarCheckRateLimit aadhaarCheckRateLimit;

    public VerificationController(
            VerificationModule verificationModule, VerificationService verificationService,
            AadhaarFileCredentials aadhaarFiles,
            com.khatiyan.d_modules.verification.aadhaarqr.AadhaarCheckRateLimit aadhaarCheckRateLimit) {
        this.verificationModule = verificationModule;
        this.verificationService = verificationService;
        this.aadhaarFiles = aadhaarFiles;
        this.aadhaarCheckRateLimit = aadhaarCheckRateLimit;
    }

    /** The upload: the e-Aadhaar PDF with its password (photos dropped 2026-11-28). */
    public record AadhaarFileRequest(
            @jakarta.validation.constraints.NotBlank
            @jakarta.validation.constraints.Size(max = 14_000_000) String fileBase64,
            @jakarta.validation.constraints.Size(max = 40) String password) {
    }

    /**
     * A check done with the tenant's own e-Aadhaar PDF (user,
     * 2026-11-28). The file is read and its UIDAI signature checked before an
     * attempt is used: a wrong password or an unverified document costs nothing and
     * says what to fix. The file is never kept.
     */
    @PostMapping("/grants/{grantId}/aadhaar-file")
    public ResponseEntity<VerificationAttemptResponse> verifyWithAadhaarFile(
            @AuthenticationPrincipal UserPrincipal user,
            @PathVariable UUID grantId,
            @Valid @RequestBody AadhaarFileRequest request) {
        // A few checks an hour per tenant, before the file is read (user, 2026-11-28).
        aadhaarCheckRateLimit.check(user.userId());
        byte[] file;
        try {
            file = java.util.Base64.getDecoder().decode(request.fileBase64().trim());
        } catch (IllegalArgumentException notBase64) {
            throw new BusinessException("AADHAAR_PDF_ONLY", "Upload your e-Aadhaar PDF, downloaded from the UIDAI website.");
        }
        if (file.length > 10 * 1024 * 1024) {
            throw new BusinessException("AADHAAR_FILE_TOO_LARGE", "The PDF is larger than 5 MB. Upload the e-Aadhaar as downloaded.");
        }
        return ResponseEntity.ok(VerificationAttemptResponse.from(verificationModule.completeWithAadhaarFile(
                grantId, user.userId(), aadhaarFiles.read(file, request.password()))));
    }

    /** Everything this tenant has been asked to complete. */
    @GetMapping("/my")
    public ResponseEntity<List<VerificationGrantResponse>> myChecks(@AuthenticationPrincipal UserPrincipal user) {
        return ResponseEntity.ok(verificationService.grantsForTenant(user.userId()).stream()
                .map(VerificationGrantResponse::from)
                .toList());
    }

    /**
     * Asks the provider to text this tenant a code.
     *
     * <p>The Aadhaar number in the body crosses this method on its way to the
     * provider and is written nowhere.
     */
    @PostMapping("/grants/{grantId}/otp")
    public ResponseEntity<OtpChallengeResponse> startOtp(
            @AuthenticationPrincipal UserPrincipal user,
            @PathVariable UUID grantId,
            @Valid @RequestBody StartOtpRequest request) {
        return ResponseEntity.ok(OtpChallengeResponse.from(
                verificationModule.startOtp(grantId, user.userId(), request.aadhaarNumber())));
    }

    /**
     * Submits the code.
     *
     * <p>Answers 200 whether or not it passed. A wrong code is an ordinary
     * outcome, and the app needs the grant back either way to show how many
     * tries are left.
     */
    @PostMapping("/attempts/{attemptId}/otp")
    public ResponseEntity<VerificationResultResponse> submitOtp(
            @AuthenticationPrincipal UserPrincipal user,
            @PathVariable UUID attemptId,
            @Valid @RequestBody SubmitOtpRequest request) {
        return ResponseEntity.ok(VerificationResultResponse.from(
                verificationModule.submitOtp(attemptId, user.userId(), request.otp())));
    }

    /**
     * Opens an Aadhaar App session, or hands back the one still open.
     *
     * <p>The app calls this only after it has found the Aadhaar App on this
     * phone and the tenant has said they are signed up in it: this is the call
     * that charges the owner.
     */
    @PostMapping("/grants/{grantId}/session")
    public ResponseEntity<AadhaarSessionResponse> startAadhaarSession(
            @AuthenticationPrincipal UserPrincipal user, @PathVariable UUID grantId) {
        return ResponseEntity.ok(AadhaarSessionResponse.from(
                verificationModule.startAadhaarSession(grantId, user.userId())));
    }

    /** Where an attempt stands. Polled when the tenant comes back from the Aadhaar App. */
    @GetMapping("/attempts/{attemptId}")
    public ResponseEntity<VerificationAttemptResponse> attempt(
            @AuthenticationPrincipal UserPrincipal user, @PathVariable UUID attemptId) {
        return ResponseEntity.ok(VerificationAttemptResponse.from(
                verificationModule.refreshAttempt(attemptId, user.userId())));
    }
}
