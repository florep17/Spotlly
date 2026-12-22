package io.spotly.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Set;

/**
 * Verifies Google RS256 ID tokens against Google's JWK Set endpoint.
 */
@Slf4j
@Service
public class NimbusGoogleTokenVerifier implements GoogleTokenVerifier {

    private static final Set<String> VALID_ISSUERS = Set.of(
            "https://accounts.google.com",
            "accounts.google.com"
    );

    private final JwtDecoder googleJwtDecoder;
    private final String expectedClientId;

    @Autowired
    public NimbusGoogleTokenVerifier(
            @Value("${spotly.oauth.google.jwk-set-uri:https://www.googleapis.com/oauth2/v3/certs}") String jwkSetUri,
            @Value("${spotly.oauth.google.client-id:}") String expectedClientId) {
        this(NimbusJwtDecoder.withJwkSetUri(jwkSetUri).build(), expectedClientId);
    }

    NimbusGoogleTokenVerifier(JwtDecoder googleJwtDecoder, String expectedClientId) {
        this.googleJwtDecoder = googleJwtDecoder;
        this.expectedClientId = expectedClientId != null ? expectedClientId.trim() : "";
    }

    @Override
    public GoogleUserInfo verify(String idToken) {
        if (idToken == null || idToken.isBlank()) {
            throw new BadCredentialsException("Google ID token is required");
        }

        Jwt jwt;
        try {
            jwt = googleJwtDecoder.decode(idToken.trim());
        } catch (JwtException ex) {
            log.warn("Google ID token verification failed: {}", ex.getMessage());
            throw new BadCredentialsException("Invalid Google ID token");
        }

        String issuer = jwt.getClaimAsString("iss");
        if (issuer == null || !VALID_ISSUERS.contains(issuer)) {
            log.warn("Google ID token rejected due to unexpected issuer: {}", issuer);
            throw new BadCredentialsException("Invalid Google ID token issuer");
        }

        if (!expectedClientId.isBlank()) {
            List<String> audience = jwt.getAudience();
            if (audience == null || !audience.contains(expectedClientId)) {
                log.warn("Google ID token rejected due to audience mismatch");
                throw new BadCredentialsException("Invalid Google ID token audience");
            }
        }

        String sub = jwt.getSubject();
        String email = jwt.getClaimAsString("email");
        boolean emailVerified = isEmailVerified(jwt.getClaim("email_verified"));

        if (sub == null || sub.isBlank() || email == null || email.isBlank()) {
            log.warn("Google ID token missing required sub or email claim");
            throw new BadCredentialsException("Google ID token missing required claims");
        }

        if (!emailVerified) {
            log.warn("Google ID token rejected because email is not verified for sub={}", sub);
            throw new BadCredentialsException("Google account email is not verified");
        }

        return new GoogleUserInfo(
                sub,
                email,
                true,
                jwt.getClaimAsString("name"),
                jwt.getClaimAsString("given_name")
        );
    }

    private static boolean isEmailVerified(Object claim) {
        if (claim instanceof Boolean bool) {
            return bool;
        }
        if (claim instanceof String str) {
            return Boolean.parseBoolean(str);
        }
        return false;
    }
}
