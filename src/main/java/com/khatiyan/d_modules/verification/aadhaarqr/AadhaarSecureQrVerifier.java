package com.khatiyan.d_modules.verification.aadhaarqr;

import java.io.IOException;
import java.io.InputStream;
import java.security.GeneralSecurityException;
import java.security.PublicKey;
import java.security.Signature;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/**
 * Whether an Aadhaar secure QR was signed by UIDAI, and unchanged since (user,
 * 2026-11-28).
 *
 * <p>Trusts only UIDAI's offline e-KYC and secure QR certificates, downloaded
 * on 2026-11-28 from uidai.gov.in's Data and Downloads page
 * (backend.uidai.gov.in) and kept in {@code resources/uidai/offline}: never a
 * key that arrives with the data. Every one is tried, the expired ones too: a
 * card printed in 2019 was signed by the key of 2019, and its certificate lapsing
 * since does not make that signature false.
 */
public final class AadhaarSecureQrVerifier {

    /** One key we trust, by the certificate file it came from. */
    public record TrustedKey(String name, PublicKey key) {
    }

    /** UIDAI's certificates, as published on 2026-11-28. Newest first, the likeliest signer. */
    static final List<String> UIDAI_CERTIFICATES = List.of(
            "uidai_offline_publickey_2026.cer",
            "uidai_offline_publickey_17022026.cer",
            "uidai_offline_publickey_26022021.cer",
            "uidai_offline_publickey_29032019.cer",
            "uidai_offline_publickey_26022019.cer",
            "uidai_12_06_18_cer.cer",
            "uidai_prod_cdup.cer");

    private final List<TrustedKey> trusted;

    public AadhaarSecureQrVerifier(List<TrustedKey> trusted) {
        this.trusted = List.copyOf(trusted);
    }

    public static AadhaarSecureQrVerifier fromUidaiCertificates() {
        List<TrustedKey> keys = new ArrayList<>();
        try {
            CertificateFactory factory = CertificateFactory.getInstance("X.509");
            for (String name : UIDAI_CERTIFICATES) {
                try (InputStream in = AadhaarSecureQrVerifier.class.getResourceAsStream("/uidai/offline/" + name)) {
                    if (in == null) {
                        throw new IllegalStateException("UIDAI certificate missing: " + name);
                    }
                    X509Certificate certificate = (X509Certificate) factory.generateCertificate(in);
                    keys.add(new TrustedKey(name, certificate.getPublicKey()));
                }
            }
        } catch (GeneralSecurityException | IOException failure) {
            throw new IllegalStateException("UIDAI certificates could not be read", failure);
        }
        return new AadhaarSecureQrVerifier(keys);
    }

    /** The certificate whose key signed this QR, or empty when none of ours did. */
    public Optional<String> signedBy(AadhaarSecureQr qr) {
        for (TrustedKey candidate : trusted) {
            try {
                Signature check = Signature.getInstance("SHA256withRSA");
                check.initVerify(candidate.key());
                check.update(qr.signedData());
                if (check.verify(qr.signature())) {
                    return Optional.of(candidate.name());
                }
            } catch (GeneralSecurityException notThisKey) {
                // Not a signature this key could have made: try the next.
            }
        }
        return Optional.empty();
    }

    /** Whether this key is one UIDAI published: the e-Aadhaar PDF is signed with the same one (2026-11-28). */
    public boolean trusts(java.security.PublicKey key) {
        return key != null && trusted.stream().anyMatch(candidate -> candidate.key().equals(key));
    }

    public List<String> trustedKeyNames() {
        return trusted.stream().map(TrustedKey::name).toList();
    }
}
