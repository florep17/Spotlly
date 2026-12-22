package io.spotly.service;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.JWSSigner;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;

import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPublicKey;
import java.time.Instant;
import java.util.Date;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class NimbusGoogleTokenVerifierTest {

    private static KeyPair rsaKeyPair;
    private static NimbusJwtDecoder decoder;

    @BeforeAll
    static void initKeys() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        rsaKeyPair = generator.generateKeyPair();
        decoder = NimbusJwtDecoder.withPublicKey((RSAPublicKey) rsaKeyPair.getPublic()).build();
    }

    @Test
    void verifiesValidGoogleIdToken() throws Exception {
        NimbusGoogleTokenVerifier verifier = new NimbusGoogleTokenVerifier(decoder, "spotly-google-client-id");
        String token = signToken(
                "https://accounts.google.com",
                List.of("spotly-google-client-id"),
                "google-sub-123",
                "Driver@Example.com",
                true,
                Instant.now().plusSeconds(300)
        );

        GoogleTokenVerifier.GoogleUserInfo info = verifier.verify(token);

        assertThat(info.sub()).isEqualTo("google-sub-123");
        assertThat(info.email()).isEqualTo("Driver@Example.com");
        assertThat(info.emailVerified()).isTrue();
        assertThat(info.name()).isEqualTo("Jan Kowalski");
        assertThat(info.givenName()).isEqualTo("Jan");
    }

    @Test
    void rejectsWrongIssuer() throws Exception {
        NimbusGoogleTokenVerifier verifier = new NimbusGoogleTokenVerifier(decoder, "spotly-google-client-id");
        String token = signToken(
                "https://evil.example.com",
                List.of("spotly-google-client-id"),
                "sub-1",
                "user@example.com",
                true,
                Instant.now().plusSeconds(300)
        );

        assertThatThrownBy(() -> verifier.verify(token))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessageContaining("issuer");
    }

    @Test
    void rejectsWrongAudienceWhenClientIdConfigured() throws Exception {
        NimbusGoogleTokenVerifier verifier = new NimbusGoogleTokenVerifier(decoder, "spotly-google-client-id");
        String token = signToken(
                "https://accounts.google.com",
                List.of("other-client-id"),
                "sub-1",
                "user@example.com",
                true,
                Instant.now().plusSeconds(300)
        );

        assertThatThrownBy(() -> verifier.verify(token))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessageContaining("audience");
    }

    @Test
    void rejectsUnverifiedEmail() throws Exception {
        NimbusGoogleTokenVerifier verifier = new NimbusGoogleTokenVerifier(decoder, "");
        String token = signToken(
                "accounts.google.com",
                List.of("any-client"),
                "sub-1",
                "user@example.com",
                false,
                Instant.now().plusSeconds(300)
        );

        assertThatThrownBy(() -> verifier.verify(token))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessageContaining("not verified");
    }

    @Test
    void rejectsExpiredOrMalformedToken() throws Exception {
        NimbusGoogleTokenVerifier verifier = new NimbusGoogleTokenVerifier(decoder, "");
        String expired = signToken(
                "https://accounts.google.com",
                List.of("any-client"),
                "sub-1",
                "user@example.com",
                true,
                Instant.now().minusSeconds(600)
        );

        assertThatThrownBy(() -> verifier.verify(expired))
                .isInstanceOf(BadCredentialsException.class);
        assertThatThrownBy(() -> verifier.verify("not-a-jwt"))
                .isInstanceOf(BadCredentialsException.class);
    }

    private String signToken(
            String issuer,
            List<String> audience,
            String sub,
            String email,
            boolean emailVerified,
            Instant expiresAt) throws Exception {
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .issuer(issuer)
                .audience(audience)
                .subject(sub)
                .claim("email", email)
                .claim("email_verified", emailVerified)
                .claim("name", "Jan Kowalski")
                .claim("given_name", "Jan")
                .issueTime(Date.from(Instant.now().minusSeconds(60)))
                .expirationTime(Date.from(expiresAt))
                .build();

        SignedJWT jwt = new SignedJWT(new JWSHeader(JWSAlgorithm.RS256), claims);
        JWSSigner signer = new RSASSASigner(rsaKeyPair.getPrivate());
        jwt.sign(signer);
        return jwt.serialize();
    }
}
