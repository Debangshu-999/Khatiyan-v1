package com.khatiyan.d_modules.support.api;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.khatiyan.c_shared.identity.UserPrincipal;
import com.khatiyan.d_modules.support.api.dto.SubmitBugReportRequest;
import com.khatiyan.d_modules.support.service.BugReportService;

import jakarta.validation.Valid;

/**
 * Report a problem. Answers 202 with no body: the reference code stays with us
 * and is never shown to the reporter (user, 2026-11-28).
 */
@RestController
@RequestMapping("/api/v1/support")
public class BugReportController {

    private final BugReportService service;

    public BugReportController(BugReportService service) {
        this.service = service;
    }

    @PostMapping("/bug-reports")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void submit(@AuthenticationPrincipal UserPrincipal user, @Valid @RequestBody SubmitBugReportRequest request) {
        service.submit(user.userId(), request);
    }
}
