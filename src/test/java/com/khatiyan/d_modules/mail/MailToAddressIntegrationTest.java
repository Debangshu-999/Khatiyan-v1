package com.khatiyan.d_modules.mail;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.khatiyan.a_auth.model.User;
import com.khatiyan.a_auth.model.UserRole;
import com.khatiyan.a_auth.repository.UserRepository;
import com.khatiyan.d_modules.mail.service.MailDelivery;
import com.khatiyan.support.IntegrationTest;

import jakarta.mail.Message;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;

/**
 * A mail can go to a fixed address, not only to a user (2026-11-28, Report a
 * problem: each report is mailed to the support inbox). A user's mail still
 * goes to their verified address, read when it is sent.
 */
@IntegrationTest
class MailToAddressIntegrationTest {

    @Autowired private MailModule mail;
    @Autowired private MailDelivery delivery;
    @Autowired private UserRepository users;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private PlatformTransactionManager transactionManager;
    // The implementation, not the interface: the mail health check needs a JavaMailSenderImpl bean.
    @MockitoBean private JavaMailSenderImpl mailSender;

    private final String keyPrefix = "mail-to-address-test:" + UUID.randomUUID() + ":";
    private UUID userId;

    private static final MailContent CONTENT = new MailContent(
            "A problem was reported", null, "A problem was reported", List.of("Something broke."), null, null, null);

    @BeforeEach
    void stubTheSender() {
        when(mailSender.createMimeMessage()).thenAnswer(call -> new MimeMessage((Session) null));
    }

    @AfterEach
    void removeFixture() {
        jdbc.update("DELETE FROM mail.outbox WHERE dedupe_key LIKE ?", keyPrefix + "%");
        if (userId != null) {
            jdbc.update("DELETE FROM auth.users WHERE id = ?", userId);
        }
    }

    private UUID queuedId(String key) {
        return jdbc.queryForObject("SELECT id FROM mail.outbox WHERE dedupe_key = ?", UUID.class, key);
    }

    private String status(UUID id) {
        return jdbc.queryForObject("SELECT status FROM mail.outbox WHERE id = ?", String.class, id);
    }

    private String sentTo() throws Exception {
        ArgumentCaptor<MimeMessage> sent = ArgumentCaptor.forClass(MimeMessage.class);
        verify(mailSender).send(sent.capture());
        return sent.getValue().getRecipients(Message.RecipientType.TO)[0].toString();
    }

    @Test
    void queuesAndSendsToAFixedAddress() throws Exception {
        String key = keyPrefix + "bug:1";
        assertThat(mail.queueTo("support@example.com", "BUG_REPORT", key, CONTENT)).isTrue();

        UUID id = queuedId(key);
        assertThat(delivery.sendOne(id)).isTrue();

        assertThat(sentTo()).isEqualTo("support@example.com");
        assertThat(status(id)).isEqualTo("SENT");
    }

    @Test
    void aUserMailStillGoesToTheVerifiedAddress() throws Exception {
        TransactionTemplate tx = new TransactionTemplate(transactionManager);
        String phone = "+9196" + String.format("%08d", Math.floorMod(UUID.randomUUID().hashCode(), 100_000_000));
        userId = tx.execute(status -> {
            User user = User.create(phone, "Mail Test", UserRole.USER);
            user.updateRecoveryEmail("tenant@example.com");
            user.markEmailVerified();
            return users.save(user).getId();
        });
        String key = keyPrefix + "user:1";
        assertThat(mail.queue(userId, "VISIT_SCHEDULED", key, CONTENT)).isTrue();

        assertThat(delivery.sendOne(queuedId(key))).isTrue();

        assertThat(sentTo()).isEqualTo("tenant@example.com");
    }

    @Test
    void aSecondQueueToWithTheSameKeyQueuesNothing() {
        String key = keyPrefix + "bug:2";
        assertThat(mail.queueTo("support@example.com", "BUG_REPORT", key, CONTENT)).isTrue();
        assertThat(mail.queueTo("support@example.com", "BUG_REPORT", key, CONTENT)).isFalse();
    }

    @Test
    void aBlankAddressQueuesNothing() {
        assertThat(mail.queueTo(" ", "BUG_REPORT", keyPrefix + "bug:3", CONTENT)).isFalse();
        verify(mailSender, org.mockito.Mockito.never()).send(any(MimeMessage.class));
    }
}
