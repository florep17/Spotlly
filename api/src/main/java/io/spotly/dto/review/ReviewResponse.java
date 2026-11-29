package io.spotly.dto.review;

import io.spotly.entity.Review;

import java.time.Instant;
import java.util.UUID;

public record ReviewResponse(
        UUID id,
        UUID spotId,
        String userId,
        String authorNickname,
        int rating,
        String comment,
        Instant createdAt
) {
    public static ReviewResponse fromEntity(Review review) {
        String nickname = review.getUser().getNickname() != null
                ? review.getUser().getNickname()
                : (review.getUser().getFirstName() != null ? review.getUser().getFirstName() : "Kierowca");
        return new ReviewResponse(
                review.getId(),
                review.getSpot().getId(),
                review.getUser().getId(),
                nickname,
                review.getRating(),
                review.getComment(),
                review.getCreatedAt()
        );
    }
}
