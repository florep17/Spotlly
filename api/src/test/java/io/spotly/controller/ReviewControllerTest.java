package io.spotly.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.spotly.dto.review.CreateReviewRequest;
import io.spotly.entity.ParkingSpot;
import io.spotly.entity.User;
import io.spotly.repository.ParkingSpotRepository;
import io.spotly.repository.ReviewRepository;
import io.spotly.repository.UserRepository;
import io.spotly.service.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class ReviewControllerTest {

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper objectMapper;
    @Autowired JwtService jwtService;
    @Autowired UserRepository users;
    @Autowired ParkingSpotRepository spots;
    @Autowired ReviewRepository reviews;

    private User reviewer;
    private String reviewerToken;
    private ParkingSpot spot;

    @BeforeEach
    void setUp() {
        reviews.deleteAll();
        spots.deleteAll();
        users.deleteAll();

        User owner = users.save(User.builder().id("u-rev-owner").email("revowner@example.com").role("USER").build());
        reviewer = users.save(User.builder().id("u-rev-driver").email("driver@example.com").nickname("DriverPL").role("USER").build());
        reviewerToken = "Bearer " + jwtService.generateToken(reviewer);

        spot = spots.save(ParkingSpot.builder()
                .owner(owner)
                .title("Spot for Reviews")
                .latitude(new BigDecimal("52.2297000"))
                .longitude(new BigDecimal("21.0122000"))
                .addressStreet("Marszałkowska 10")
                .addressCity("Warszawa")
                .spotType("UNDERGROUND")
                .maxVehicleSize("MEDIUM")
                .accessType("OPEN")
                .hourlyRate(new BigDecimal("12.00"))
                .isActive(true)
                .build());
    }

    @Test
    void createAndGetReviewsAndSummary() throws Exception {
        CreateReviewRequest request = new CreateReviewRequest(5, "Świetne miejsce, czysto i bezpiecznie!");

        // Add review
        mvc.perform(post("/api/v1/spots/" + spot.getId() + "/reviews")
                        .header("Authorization", reviewerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.rating").value(5))
                .andExpect(jsonPath("$.authorNickname").value("DriverPL"))
                .andExpect(jsonPath("$.comment").value("Świetne miejsce, czysto i bezpiecznie!"));

        // Public get reviews
        mvc.perform(get("/api/v1/spots/" + spot.getId() + "/reviews"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].rating").value(5));

        // Rating summary
        mvc.perform(get("/api/v1/spots/" + spot.getId() + "/rating"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.averageRating").value(5.0))
                .andExpect(jsonPath("$.totalReviews").value(1));
    }
}
