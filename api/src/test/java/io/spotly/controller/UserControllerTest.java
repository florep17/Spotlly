package io.spotly.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.spotly.dto.user.ChangePasswordRequest;
import io.spotly.dto.user.UpdateProfileRequest;
import io.spotly.entity.User;
import io.spotly.repository.UserRepository;
import io.spotly.service.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class UserControllerTest {

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper objectMapper;
    @Autowired JwtService jwtService;
    @Autowired UserRepository userRepository;
    @Autowired PasswordEncoder passwordEncoder;

    private User testUser;
    private String userToken;

    @BeforeEach
    void setUp() {
        userRepository.deleteAll();
        testUser = userRepository.save(User.builder()
                .id("u-test-profile")
                .email("profile@example.com")
                .nickname("CoolDriver")
                .firstName("Cool")
                .password(passwordEncoder.encode("oldPassword123"))
                .role("USER")
                .build());
        userToken = "Bearer " + jwtService.generateToken(testUser);
    }

    @Test
    void getMeReturnsCurrentUserProfile() throws Exception {
        mvc.perform(get("/api/v1/users/me").header("Authorization", userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("u-test-profile"))
                .andExpect(jsonPath("$.email").value("profile@example.com"))
                .andExpect(jsonPath("$.nickname").value("CoolDriver"));
    }

    @Test
    void updateProfileModifiesNicknameAndFirstName() throws Exception {
        UpdateProfileRequest request = new UpdateProfileRequest("NewNickname", "Jan");
        mvc.perform(put("/api/v1/users/me").header("Authorization", userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nickname").value("NewNickname"))
                .andExpect(jsonPath("$.first_name").value("Jan"));
    }

    @Test
    void changePasswordVerifiesOldPassword() throws Exception {
        // Wrong old password
        ChangePasswordRequest wrongOld = new ChangePasswordRequest("wrongOld", "newSecret123");
        mvc.perform(put("/api/v1/users/me/password").header("Authorization", userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(wrongOld)))
                .andExpect(status().isBadRequest());

        // Correct old password
        ChangePasswordRequest correct = new ChangePasswordRequest("oldPassword123", "newSecret123");
        mvc.perform(put("/api/v1/users/me/password").header("Authorization", userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(correct)))
                .andExpect(status().isNoContent());
    }
}
