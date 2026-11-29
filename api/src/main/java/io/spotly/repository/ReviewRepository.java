package io.spotly.repository;

import io.spotly.entity.Review;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface ReviewRepository extends JpaRepository<Review, UUID> {
    List<Review> findBySpotIdOrderByCreatedAtDesc(UUID spotId);

    @Query("SELECT AVG(CAST(r.rating as double)) FROM Review r WHERE r.spot.id = :spotId")
    Double getAverageRatingBySpotId(@Param("spotId") UUID spotId);

    long countBySpotId(UUID spotId);
}
