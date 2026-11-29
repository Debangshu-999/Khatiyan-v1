package com.khatiyan.d_modules.support;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/**
 * Where problem reports are mailed: {@code app.support.email}, from the
 * {@code SUPPORT_EMAIL} variable (user, 2026-11-28: settable as a system
 * variable, without a code change). An OS environment variable or a
 * {@code -D} system property wins over {@code .env}. Blank means reports are
 * saved but no mail is queued.
 */
@Component
@ConfigurationProperties(prefix = "app.support")
public class SupportProperties {

    private String email = "";

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        // .env is read as Java properties, which keep trailing spaces.
        this.email = email == null ? "" : email.trim();
    }

    public boolean hasEmail() {
        return !email.isBlank();
    }
}
