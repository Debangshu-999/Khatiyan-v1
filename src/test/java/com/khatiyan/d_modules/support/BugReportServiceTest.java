package com.khatiyan.d_modules.support;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import com.khatiyan.a_auth.AuthModule;
import com.khatiyan.a_auth.api.dto.UserSummaryResponse;
import com.khatiyan.a_auth.model.UserRole;
import com.khatiyan.c_shared.exception.FieldValidationException;
import com.khatiyan.c_shared.exception.TooManyRequestsException;
import com.khatiyan.c_shared.reference.ReferenceCodeGenerator;
import com.khatiyan.d_modules.mail.MailContent;
import com.khatiyan.d_modules.mail.MailModule;
import com.khatiyan.d_modules.support.api.dto.SubmitBugReportRequest;
import com.khatiyan.d_modules.support.model.BugReport;
import com.khatiyan.d_modules.support.model.BugReportStatus;
import com.khatiyan.d_modules.support.repository.BugReportRepository;
import com.khatiyan.d_modules.support.service.BugReportService;

/** Report a problem (2026-11-28): saved first, then mailed to the support inbox. */
class BugReportServiceTest {

    private static final Instant NOW = Instant.parse("2026-11-28T10:00:00Z");
    private static final UUID USER = UUID.randomUUID();
    private static final UUID PROPERTY = UUID.randomUUID();

    private final BugReportRepository repository = mock(BugReportRepository.class);
    private final ReferenceCodeGenerator codes = mock(ReferenceCodeGenerator.class);
    private final MailModule mail = mock(MailModule.class);
    private final AuthModule auth = mock(AuthModule.class);
    private final SupportProperties properties = new SupportProperties();
    private final Clock clock = Clock.fixed(NOW, ZoneId.of("Asia/Kolkata"));

    private BugReportService service;

    @BeforeEach
    void setUp() {
        properties.setEmail("support@example.com");
        service = new BugReportService(repository, codes, mail, auth, properties, clock);
        when(codes.nextCode("BUG")).thenReturn("BUG-2026-000001");
        when(repository.save(any(BugReport.class))).thenAnswer(call -> call.getArgument(0));
        when(auth.findById(USER)).thenReturn(Optional.of(new UserSummaryResponse(
                USER, "+919000012345", null, "Riya Sen", null, UserRole.USER, true, true, true, false, true)));
    }

    private static SubmitBugReportRequest request(String description) {
        return new SubmitBugReportRequest("module:billing", "Billing", description,
                List.of("https://res.cloudinary.com/demo/image/upload/khatiyan/bug-reports/a.jpg"),
                "OWNER", PROPERTY, "1.4.0", "Pixel 8", "Android 15");
    }

    @Test
    void savesTheReportWithACodeAndQueuesTheSupportMail() {
        service.submit(USER, request("   The bill total does not match the rooms.   "));

        ArgumentCaptor<BugReport> saved = ArgumentCaptor.forClass(BugReport.class);
        verify(repository).save(saved.capture());
        assertThat(saved.getValue().getReferenceCode()).isEqualTo("BUG-2026-000001");
        assertThat(saved.getValue().getStatus()).isEqualTo(BugReportStatus.RECEIVED);
        assertThat(saved.getValue().getDescription()).isEqualTo("The bill total does not match the rooms.");
        assertThat(saved.getValue().getUserId()).isEqualTo(USER);
        assertThat(saved.getValue().getPhotoUrls()).hasSize(1);

        ArgumentCaptor<MailContent> content = ArgumentCaptor.forClass(MailContent.class);
        verify(mail).queueTo(eq("support@example.com"), eq("BUG_REPORT"), eq("bug-report:BUG-2026-000001"),
                content.capture());
        List<String> details = content.getValue().details().stream()
                .map(detail -> detail.label() + ": " + detail.value()).toList();
        assertThat(details).contains("Where: Billing", "Reported by: Riya Sen", "App version: 1.4.0", "Phone: Pixel 8");
    }

    @Test
    void savesButQueuesNoMailWithoutASupportAddress() {
        properties.setEmail("  ");

        service.submit(USER, request("The bill total does not match the rooms."));

        verify(repository).save(any(BugReport.class));
        verify(mail, never()).queueTo(anyString(), anyString(), anyString(), any());
    }

    @Test
    void refusesAnEleventhReportWithinADay() {
        when(repository.countByUserIdAndCreatedAtAfter(USER, NOW.minus(Duration.ofHours(24)))).thenReturn(10L);

        assertThatThrownBy(() -> service.submit(USER, request("The bill total does not match the rooms.")))
                .isInstanceOf(TooManyRequestsException.class);
        verify(repository, never()).save(any());
    }

    @Test
    void refusesADescriptionShorterThanTenCharacters() {
        assertThatThrownBy(() -> service.submit(USER, request("   short   ")))
                .isInstanceOfSatisfying(FieldValidationException.class, refused ->
                        assertThat(refused.getFieldErrors()).extracting(error -> error.field()).containsExactly("description"));
        verify(repository, never()).save(any());
    }
}
