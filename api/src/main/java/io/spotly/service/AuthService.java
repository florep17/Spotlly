package io.spotly.service;

import io.spotly.dto.AuthResponse;
import io.spotly.dto.GoogleOAuthRequest;
import io.spotly.dto.LoginRequest;
import io.spotly.dto.RegisterRequest;
import io.spotly.dto.UserDto;
import io.spotly.entity.User;
import io.spotly.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuthService {

    private static final String GOOGLE_PROVIDER = "google";

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final GoogleTokenVerifier googleTokenVerifier;

    @Transactional
    public AuthResponse login(LoginRequest request) {
        String email = request.getEmail().trim().toLowerCase();
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> {
                    log.warn("Failed login attempt for unknown email={}", email);
                    return new BadCredentialsException("Invalid email or password");
                });
        if (user.getPassword() == null || !passwordEncoder.matches(request.getPassword(), user.getPassword())) {
            log.warn("Failed login attempt due to invalid password for userId={}", user.getId());
            throw new BadCredentialsException("Invalid email or password");
        }

        log.info("User logged in successfully: userId={}", user.getId());
        return buildAuthResponse(user);
    }

    @Transactional
    public AuthResponse loginWithGoogle(GoogleOAuthRequest request) {
        GoogleTokenVerifier.GoogleUserInfo googleUser = googleTokenVerifier.verify(request.getIdToken());
        String email = googleUser.email().trim().toLowerCase();

        User user = userRepository.findByOauthProviderAndOauthSub(GOOGLE_PROVIDER, googleUser.sub())
                .orElseGet(() -> findOrCreateGoogleUser(email, googleUser));

        log.info("Google OAuth login succeeded: userId={}", user.getId());
        return buildAuthResponse(user);
    }

    private User findOrCreateGoogleUser(String email, GoogleTokenVerifier.GoogleUserInfo googleUser) {
        return userRepository.findByEmail(email)
                .map(existing -> linkGoogleAccount(existing, googleUser))
                .orElseGet(() -> createGoogleUser(email, googleUser));
    }

    private User linkGoogleAccount(User existing, GoogleTokenVerifier.GoogleUserInfo googleUser) {
        if (existing.getOauthProvider() != null
                && (!GOOGLE_PROVIDER.equals(existing.getOauthProvider())
                || !googleUser.sub().equals(existing.getOauthSub()))) {
            log.warn("OAuth link conflict for userId={} existingProvider={}",
                    existing.getId(), existing.getOauthProvider());
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email is already linked to another OAuth account");
        }
        existing.setOauthProvider(GOOGLE_PROVIDER);
        existing.setOauthSub(googleUser.sub());
        if (existing.getNickname() == null || existing.getNickname().isBlank()) {
            existing.setNickname(deriveNickname(googleUser, existing.getEmail()));
        }
        if (existing.getFirstName() == null || existing.getFirstName().isBlank()) {
            existing.setFirstName(deriveFirstName(googleUser, existing.getNickname()));
        }
        log.info("Linked Google OAuth account to existing userId={}", existing.getId());
        return userRepository.save(existing);
    }

    private User createGoogleUser(String email, GoogleTokenVerifier.GoogleUserInfo googleUser) {
        String userId = generateUserId();
        String nickname = deriveNickname(googleUser, email);
        String firstName = deriveFirstName(googleUser, nickname);

        User newUser = User.builder()
                .id(userId)
                .email(email)
                .nickname(nickname)
                .firstName(firstName)
                .role("USER")
                .oauthProvider(GOOGLE_PROVIDER)
                .oauthSub(googleUser.sub())
                .build();

        User saved = userRepository.save(newUser);
        log.info("Registered new Google OAuth userId={}", saved.getId());
        return saved;
    }

    private AuthResponse buildAuthResponse(User user) {
        String token = jwtService.generateToken(user);
        return AuthResponse.builder()
                .accessToken(token)
                .tokenType("Bearer")
                .expiresInSeconds(jwtService.getExpirationSeconds())
                .user(UserDto.fromEntity(user))
                .build();
    }

    private static String deriveNickname(GoogleTokenVerifier.GoogleUserInfo googleUser, String email) {
        String candidate = googleUser.name();
        if (candidate == null || candidate.isBlank()) {
            candidate = googleUser.givenName();
        }
        if (candidate == null || candidate.isBlank()) {
            int atIdx = email.indexOf('@');
            candidate = atIdx > 0 ? email.substring(0, atIdx) : email;
        }
        String trimmed = candidate.trim();
        return trimmed.length() > 100 ? trimmed.substring(0, 100) : trimmed;
    }

    private static String deriveFirstName(GoogleTokenVerifier.GoogleUserInfo googleUser, String fallbackNickname) {
        String candidate = googleUser.givenName();
        if (candidate == null || candidate.isBlank()) {
            candidate = fallbackNickname;
        }
        String trimmed = candidate.trim();
        return trimmed.length() > 100 ? trimmed.substring(0, 100) : trimmed;
    }

    @Transactional
    public AuthResponse register(RegisterRequest request) {
        String email = request.getEmail().trim().toLowerCase();
        if (userRepository.existsByEmail(email)) {
            log.warn("Registration rejected because email already exists: {}", email);
            throw new ResponseStatusException(HttpStatus.CONFLICT, "User with email " + email + " already exists");
        }

        String nickname = request.getNickname().trim();
        String userId = generateUserId();

        User user = User.builder()
                .id(userId)
                .email(email)
                .nickname(nickname)
                .firstName(nickname)
                .password(passwordEncoder.encode(request.getPassword()))
                .role("USER")
                .build();

        user = userRepository.save(user);
        log.info("Registered new user {} with id: {}", email, userId);

        return buildAuthResponse(user);
    }

    @Transactional(readOnly = true)
    public UserDto getUserById(String userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
        return UserDto.fromEntity(user);
    }

    @Transactional
    public UserDto updateProfile(String userId, io.spotly.dto.user.UpdateProfileRequest request) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
        if (request.getNickname() != null) {
            user.setNickname(request.getNickname().trim());
        }
        if (request.getFirstName() != null) {
            user.setFirstName(request.getFirstName().trim());
        }
        user = userRepository.save(user);
        log.info("Updated profile for userId={}", userId);
        return UserDto.fromEntity(user);
    }

    @Transactional
    public void changePassword(String userId, io.spotly.dto.user.ChangePasswordRequest request) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
        if (user.getPassword() == null || !passwordEncoder.matches(request.getOldPassword(), user.getPassword())) {
            log.warn("Password change rejected due to invalid current password for userId={}", userId);
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Current password does not match");
        }
        user.setPassword(passwordEncoder.encode(request.getNewPassword()));
        userRepository.save(user);
        log.info("Password changed successfully for userId={}", userId);
    }

    @Transactional(readOnly = true)
    public java.util.List<UserDto> getAllUsers() {
        return userRepository.findAll().stream()
                .map(UserDto::fromEntity)
                .toList();
    }

    private String generateUserId() {
        return "u-" + UUID.randomUUID().toString();
    }
}

