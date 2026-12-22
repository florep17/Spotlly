package io.spotly.service;

/**
 * Verifies Google OAuth2 ID tokens and extracts verified identity claims.
 */
public interface GoogleTokenVerifier {

    GoogleUserInfo verify(String idToken);

    record GoogleUserInfo(
            String sub,
            String email,
            boolean emailVerified,
            String name,
            String givenName
    ) {
    }
}
