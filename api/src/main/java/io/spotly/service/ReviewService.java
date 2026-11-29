package io.spotly.service;

import io.spotly.dto.review.CreateReviewRequest;
import io.spotly.dto.review.ReviewResponse;
import io.spotly.dto.review.SpotRatingSummary;
import io.spotly.entity.ParkingSpot;
import io.spotly.entity.Review;
import io.spotly.entity.User;
import io.spotly.repository.ParkingSpotRepository;
import io.spotly.repository.ReviewRepository;
import io.spotly.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class ReviewService {

    private final ReviewRepository reviewRepository;
    private final ParkingSpotRepository parkingSpotRepository;
    private final UserRepository userRepository;

    @Transactional(readOnly = true)
    public List<ReviewResponse> getReviewsForSpot(UUID spotId) {
        if (!parkingSpotRepository.existsById(spotId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Spot not found");
        }
        return reviewRepository.findBySpotIdOrderByCreatedAtDesc(spotId).stream()
                .map(ReviewResponse::fromEntity)
                .toList();
    }

    @Transactional
    public ReviewResponse createReview(UUID spotId, CreateReviewRequest request, String userId) {
        ParkingSpot spot = parkingSpotRepository.findById(spotId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Spot not found"));

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        Review review = Review.builder()
                .spot(spot)
                .user(user)
                .rating(request.rating())
                .comment(request.comment() != null ? request.comment().trim() : null)
                .build();

        return ReviewResponse.fromEntity(reviewRepository.save(review));
    }

    @Transactional(readOnly = true)
    public SpotRatingSummary getRatingSummary(UUID spotId) {
        if (!parkingSpotRepository.existsById(spotId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Spot not found");
        }
        Double avg = reviewRepository.getAverageRatingBySpotId(spotId);
        long count = reviewRepository.countBySpotId(spotId);
        return new SpotRatingSummary(spotId, avg != null ? Math.round(avg * 10.0) / 10.0 : null, count);
    }
}
