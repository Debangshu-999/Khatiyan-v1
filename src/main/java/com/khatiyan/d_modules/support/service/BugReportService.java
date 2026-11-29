package com.khatiyan.d_modules.support.service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.khatiyan.a_auth.AuthModule;
import com.khatiyan.a_auth.api.dto.UserSummaryResponse;
import com.khatiyan.c_shared.exception.ErrorResponse;
import com.khatiyan.c_shared.exception.FieldValidationException;
import com.khatiyan.c_shared.exception.TooManyRequestsException;
import com.khatiyan.c_shared.reference.ReferenceCodeGenerator;
import com.khatiyan.d_modules.mail.MailContent;
import com.khatiyan.d_modules.mail.MailModule;
import com.khatiyan.d_modules.support.SupportProperties;
import com.khatiyan.d_modules.support.api.dto.SubmitBugReportRequest;
import com.khatiyan.d_modules.support.model.BugReport;
import com.khatiyan.d_modules.support.repository.BugReportRepository;

import lombok.extern.slf4j.Slf4j;

/**
 * Takes a problem report: saves it, then queues the mail to the support inbox
 * in the same transaction (2026-11-28). The outbox sends and retries the mail,
 * so a mail that fails never loses the report.
 */
@Slf4j
@Service
public class BugReportService {

    /** At most this many reports per account in any 24 hours. */
    public static final int DAILY_LIMIT = 10;
    private static final Duration WINDOW = Duration.ofHours(24);
    private static final DateTimeFormatter WHEN = DateTimeFormatter.ofPattern("d MMM yyyy, h:mm a", Locale.ENGLISH);

    private final BugReportRepository repository;
    private final ReferenceCodeGenerator codes;
    private final MailModule mail;
    private final AuthModule authModule;
    private final SupportProperties properties;
    private final Clock clock;

    public BugReportService(BugReportRepository repository, ReferenceCodeGenerator codes, MailModule mail,
            AuthModule authModule, SupportProperties properties, Clock clock) {
        this.repository = repository;
        this.codes = codes;
        this.mail = mail;
        this.authModule = authModule;
        this.properties = properties;
        this.clock = clock;
    }

    @Transactional
    public void submit(UUID userId, SubmitBugReportRequest request) {
        Instant now = clock.instant();
        Instant since = now.minus(WINDOW);
        if (repository.countByUserIdAndCreatedAtAfter(userId, since) >= DAILY_LIMIT) {
            long waitSeconds = repository.findFirstByUserIdAndCreatedAtAfterOrderByCreatedAtAsc(userId, since)
                    .map(oldest -> Duration.between(now, oldest.getCreatedAt().plus(WINDOW)).toSeconds())
                    .orElse(WINDOW.toSeconds());
            throw new TooManyRequestsException(
                    "You have sent 10 reports today. Try again tomorrow.", waitSeconds);
        }

        String description = request.description() == null ? "" : request.description().trim();
        if (description.length() < BugReport.MIN_DESCRIPTION) {
            throw new FieldValidationException(List.of(new ErrorResponse.FieldError(
                    "description", "Tell us a little more, at least 10 characters.")));
        }

        List<String> photos = request.photoUrls() == null ? List.of() : request.photoUrls();
        BugReport report = repository.save(BugReport.receive(
                codes.nextCode("BUG"), userId, trimmed(request.accountType()), request.propertyId(),
                request.areaKey().trim(), request.areaLabel().trim(), description, photos,
                trimmed(request.appVersion()), trimmed(request.deviceModel()), trimmed(request.osVersion())));

        if (!properties.hasEmail()) {
            log.warn("Problem report {} saved, but no mail queued: SUPPORT_EMAIL is not set", report.getReferenceCode());
            return;
        }
        mail.queueTo(properties.getEmail(), "BUG_REPORT", "bug-report:" + report.getReferenceCode(),
                content(report, now));
    }

    private MailContent content(BugReport report, Instant at) {
        UserSummaryResponse reporter = authModule.findById(report.getUserId()).orElse(null);
        List<MailContent.Detail> details = new ArrayList<>();
        details.add(new MailContent.Detail("Reference", report.getReferenceCode()));
        details.add(new MailContent.Detail("Where", report.getAreaLabel()));
        details.add(new MailContent.Detail("Reported by", reporter == null ? null : reporter.fullName()));
        details.add(new MailContent.Detail("Mobile", reporter == null ? null : reporter.phone()));
        details.add(new MailContent.Detail("Account", report.getAccountType()));
        details.add(new MailContent.Detail("Property", report.getPropertyId() == null ? null : report.getPropertyId().toString()));
        details.add(new MailContent.Detail("App version", report.getAppVersion()));
        details.add(new MailContent.Detail("Phone", report.getDeviceModel()));
        details.add(new MailContent.Detail("Android", report.getOsVersion()));
        details.add(new MailContent.Detail("Reported at", WHEN.format(at.atZone(clock.getZone())) + " IST"));
        for (int i = 0; i < report.getPhotoUrls().size(); i++) {
            details.add(new MailContent.Detail("Photo " + (i + 1), report.getPhotoUrls().get(i)));
        }
        return new MailContent(
                "Problem reported: " + report.getAreaLabel() + " (" + report.getReferenceCode() + ")",
                // The grey line after the subject: the start of what happened.
                report.getDescription().length() <= 120 ? report.getDescription()
                        : report.getDescription().substring(0, 117) + "...",
                "A problem was reported",
                List.of(report.getDescription()),
                details,
                null,
                List.of());
    }

    private static String trimmed(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
