package com.khatiyan.a_auth.service;

import java.util.EnumMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Service;

import com.khatiyan.a_auth.model.OtpDeliveryChannel;
import com.khatiyan.a_auth.model.OtpDeliveryProviderType;
import com.khatiyan.a_auth.model.OtpPurpose;

import lombok.extern.slf4j.Slf4j;

/**
 * Coordinates OTP delivery across SMS, optional WhatsApp, and optional email.
 *
 * <p>SMS remains the default channel. Additional channels are only used when
 * the caller explicitly requests them and supplies the required recipient data.
 */
@Slf4j
@Service
public class OtpDeliveryService {

    private final Map<OtpDeliveryProviderType, OtpDeliveryProvider> providers;
    private final AsyncOtpDelivery asyncOtpDelivery;

    public OtpDeliveryService(List<OtpDeliveryProvider> providers, AsyncOtpDelivery asyncOtpDelivery) {
        this.providers = new EnumMap<>(OtpDeliveryProviderType.class);
        providers.forEach(provider -> this.providers.put(provider.type(), provider));
        this.asyncOtpDelivery = asyncOtpDelivery;
    }

    /**
     * Sends the generated OTP through the requested channel combination.
     */
    public void deliverOtp(String phone, String otp, OtpPurpose purpose, OtpDeliveryChannel channel) {
        deliverOtp(phone, null, otp, purpose, channel);
    }

    /**
     * Sends the generated OTP through the requested channel combination.
     */
    public void deliverOtp(String phone, String email, String otp, OtpPurpose purpose, OtpDeliveryChannel channel) {
        deliverOtp(phone, email, otp, purpose, channel, null);
    }

    /**
     * As above, with a line saying what the code is for. Only the SMS leg
     * carries it — see {@link OtpDeliveryProvider#sendOtp(String, String, OtpPurpose, String)}.
     */
    public void deliverOtp(
            String phone, String email, String otp, OtpPurpose purpose, OtpDeliveryChannel channel, String detail) {
        OtpDeliveryChannel resolvedChannel = channel == null ? OtpDeliveryChannel.SMS : channel;

        switch (resolvedChannel) {
            case SMS -> deliverSms(phone, otp, purpose, detail);
            case SMS_AND_WHATSAPP -> {
                deliverSms(phone, otp, purpose, detail);
                // Fire-and-forget on a background thread so a slow secondary
                // channel never delays the response after SMS is delivered.
                asyncOtpDelivery.deliverWhatsappBestEffort(phone, otp, purpose);
            }
            case EMAIL -> deliverEmail(email, otp, purpose);
            case SMS_AND_EMAIL -> {
                deliverSms(phone, otp, purpose, detail);
                asyncOtpDelivery.deliverEmailBestEffort(email, otp, purpose);
            }
        }
    }

    private void deliverSms(String phone, String otp, OtpPurpose purpose, String rawDetail) {
        OtpDeliveryProvider smsProvider = requiredProvider(OtpDeliveryProviderType.SMS);
        // GSM-7 only, so no SMS goes as costlier Unicode (user, 2026-11-25).
        String detail = SmsText.plain(rawDetail);
        if (rawDetail != null && detail == null) {
            log.warn("SMS detail dropped, not GSM-7 purpose={}", purpose);
        }
        if (detail == null) {
            smsProvider.sendOtp(phone, otp, purpose);
            return;
        }
        smsProvider.sendOtp(phone, otp, purpose, detail);
    }

    private void deliverEmail(String email, String otp, OtpPurpose purpose) {
        if (email == null || email.isBlank()) {
            throw new IllegalArgumentException("Email OTP delivery requested without an email recipient");
        }

        OtpDeliveryProvider emailProvider = requiredProvider(OtpDeliveryProviderType.EMAIL);
        try {
            emailProvider.sendOtp(email, otp, purpose);
        } catch (RuntimeException e) {
            // Log the real cause (SMTP host/port/timeout) with context; the request
            // still surfaces as a generic 500 so SMTP details never reach the user.
            log.error("Email OTP delivery failed email={} purpose={} reason={}", email, purpose, e.getMessage());
            throw e;
        }
    }

    private OtpDeliveryProvider requiredProvider(OtpDeliveryProviderType type) {
        OtpDeliveryProvider provider = providers.get(type);
        if (provider == null) {
            throw new IllegalStateException("OTP delivery provider is not configured: " + type);
        }

        return provider;
    }
}
