package com.khatiyan.d_modules.notification.service.providers.fcm;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.client.RestClient;

import lombok.extern.slf4j.Slf4j;

/**
 * Turns the Firebase sender on when a service-account key is configured.
 *
 * <p>{@code FCM_CREDENTIALS_FILE} is the path to the key (outside the repo). Left
 * blank, there is no Firebase sender: push rows for Android phones end as failed,
 * and the in-app feed is unaffected. A path that is set but unreadable stops the
 * app at start, so a broken production secret is seen at once rather than as
 * silent phones.
 */
@Slf4j
@Configuration
@ConditionalOnExpression("'${app.notification.fcm.credentials-file:}' != ''")
public class FcmConfiguration {

    @Bean
    FcmServiceAccount fcmServiceAccount(@Value("${app.notification.fcm.credentials-file}") String credentialsFile) {
        try {
            FcmServiceAccount account = FcmServiceAccount.parse(
                    Files.readString(Path.of(credentialsFile), StandardCharsets.UTF_8));
            log.info("FCM push enabled projectId={}", account.projectId());
            return account;
        } catch (IOException ex) {
            throw new UncheckedIOException("Cannot read FCM_CREDENTIALS_FILE", ex);
        }
    }

    @Bean
    FcmAccessTokens fcmAccessTokens(FcmServiceAccount account, RestClient.Builder restClientBuilder, Clock clock) {
        return new FcmAccessTokens(account, restClientBuilder.build(), clock);
    }

    @Bean
    FirebasePushNotificationProvider firebasePushNotificationProvider(
            FcmServiceAccount account, FcmAccessTokens accessTokens, RestClient.Builder restClientBuilder) {
        return new FirebasePushNotificationProvider(account, accessTokens, restClientBuilder.build());
    }
}
