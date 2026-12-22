package io.spotly.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.spotly.entity.User;
import io.spotly.repository.BookingRepository;
import io.spotly.repository.ParkingSpotRepository;
import io.spotly.repository.ReviewRepository;
import io.spotly.repository.SpotAvailabilityRepository;
import io.spotly.repository.UserRepository;
import io.spotly.service.GoogleTokenVerifier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class GoogleOAuthControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ParkingSpotRepository parkingSpotRepository;

    @Autowired
    private BookingRepository bookingRepository;

    @Autowired
    private SpotAvailabilityRepository spotAvailabilityRepository;

    @Autowired
    private ReviewRepository reviewRepository;

    @MockBean
    private GoogleTokenVerifier googleTokenVerifier;

    @BeforeEach
    void setUp() {
        reviewRepository.deleteAll();
        bookingRepository.deleteAll();
        spotAvailabilityRepository.deleteAll();
        parkingSpotRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Test
    void createsNewUserOnFirstGoogleOAuthLoginAndReusesOnSubsequentLogin() throws Exception {
        when(googleTokenVerifier.verify("valid-google-token"))
                .thenReturn(new GoogleTokenVerifier.GoogleUserInfo(
                        "google-sub-001",
                        "OAuthUser@Example.com",
                        true,
                        "Jan Nowak",
                        "Jan"
                ));

        MvcResult firstLogin = mockMvc.perform(post("/api/v1/auth/oauth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("id_token", "valid-google-token"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.access_token").isNotEmpty())
                .andExpect(jsonPath("$.token_type").value("Bearer"))
                .andExpect(jsonPath("$.user.email").value("oauthuser@example.com"))
                .andExpect(jsonPath("$.user.nickname").value("Jan Nowak"))
                .andExpect(jsonPath("$.user.first_name").value("Jan"))
                .andReturn();

        User created = userRepository.findByOauthProviderAndOauthSub("google", "google-sub-001").orElseThrow();
        assertThat(created.getEmail()).isEqualTo("oauthuser@example.com");
        assertThat(created.getPassword()).isNull();

        String spotlyJwt = objectMapper.readTree(firstLogin.getResponse().getContentAsString())
                .get("access_token").asText();

        mockMvc.perform(get("/api/v1/auth/me")
                        .header("Authorization", "Bearer " + spotlyJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(created.getId()))
                .andExpect(jsonPath("$.email").value("oauthuser@example.com"));

        // Second login returns same user without duplicating
        mockMvc.perform(post("/api/v1/auth/oauth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("id_token", "valid-google-token"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.id").value(created.getId()));

        assertThat(userRepository.count()).isEqualTo(1);
    }

    @Test
    void linksGoogleAccountWhenLocalUserWithSameEmailExists() throws Exception {
        User existing = userRepository.save(User.builder()
                .id("u-local-1")
                .email("local@example.com")
                .nickname("LocalDriver")
                .firstName("Local")
                .password("hashed-pw")
                .role("USER")
                .build());

        when(googleTokenVerifier.verify("link-token"))
                .thenReturn(new GoogleTokenVerifier.GoogleUserInfo(
                        "google-sub-999",
                        "local@example.com",
                        true,
                        "Local Google",
                        "Local"
                ));

        mockMvc.perform(post("/api/v1/auth/oauth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("id_token", "link-token"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.id").value(existing.getId()))
                .andExpect(jsonPath("$.user.nickname").value("LocalDriver"));

        User updated = userRepository.findById(existing.getId()).orElseThrow();
        assertThat(updated.getOauthProvider()).isEqualTo("google");
        assertThat(updated.getOauthSub()).isEqualTo("google-sub-999");
    }

    @Test
    void rejectsInvalidGoogleTokenWith401AndMissingTokenWith400() throws Exception {
        when(googleTokenVerifier.verify("bad-token"))
                .thenThrow(new BadCredentialsException("Invalid Google ID token"));

        mockMvc.perform(post("/api/v1/auth/oauth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("id_token", "bad-token"))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.message").value("Invalid Google ID token"));

        mockMvc.perform(post("/api/v1/auth/oauth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id_token\": \"\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details.idToken").isNotEmpty());
    }
}
