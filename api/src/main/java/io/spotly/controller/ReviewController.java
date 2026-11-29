package io.spotly.controller;

import io.spotly.dto.review.CreateReviewRequest;
import io.spotly.dto.review.ReviewResponse;
import io.spotly.dto.review.SpotRatingSummary;
import io.spotly.service.ReviewService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/spots/{spotId}")
@RequiredArgsConstructor
@Tag(name = "Spot Reviews", description = "Endpoints for viewing and adding spot ratings and reviews")
public class ReviewController {

    private final ReviewService reviewService;

    @GetMapping("/reviews")
    @Operation(
            summary = "Get reviews for a parking spot",
            description = "Returns list of reviews and ratings for the given parking spot."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "List of reviews"),
            @ApiResponse(responseCode = "404", description = "Spot not found")
    })
    public ResponseEntity<List<ReviewResponse>> getReviews(@PathVariable UUID spotId) {
        return ResponseEntity.ok(reviewService.getReviewsForSpot(spotId));
    }

    @PostMapping("/reviews")
    @SecurityRequirement(name = "bearerAuth")
    @Operation(
            summary = "Add a review and rating for a parking spot",
            description = "Creates a review with rating (1-5) and optional comment."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "201", description = "Review submitted"),
            @ApiResponse(responseCode = "400", description = "Validation failed"),
            @ApiResponse(responseCode = "401", description = "Unauthorized"),
            @ApiResponse(responseCode = "404", description = "Spot not found")
    })
    public ResponseEntity<ReviewResponse> createReview(
            @PathVariable UUID spotId,
            @Valid @RequestBody CreateReviewRequest request,
            @AuthenticationPrincipal Jwt jwt) {
        ReviewResponse response = reviewService.createReview(spotId, request, jwt.getSubject());
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping("/rating")
    @Operation(
            summary = "Get average rating for a parking spot",
            description = "Returns average score and total count of reviews for the spot."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Rating summary"),
            @ApiResponse(responseCode = "404", description = "Spot not found")
    })
    public ResponseEntity<SpotRatingSummary> getRating(@PathVariable UUID spotId) {
        return ResponseEntity.ok(reviewService.getRatingSummary(spotId));
    }
}
