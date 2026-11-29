package io.spotly.dto.review;

import java.util.UUID;

public record SpotRatingSummary(
        UUID spotId,
        Double averageRating,
        long totalReviews
) {}
