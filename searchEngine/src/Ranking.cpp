
#include "Ranking.hpp"

#include <algorithm>
#include <vector>

namespace spotly {

double calculateScore(double distanceKm, double pricePerHour) {
    return 100.0 - distanceKm * 15.0 - pricePerHour * 3.0;
}

double calculateScore(const ParkingSpot& spot) {
    double score = calculateScore(spot.distanceKm, spot.pricePerHour);

    // Additional amenities improve the ranking.
    if (spot.covered) {
        score += 10.0;
    }

    if (spot.secured) {
        score += 10.0;
    }

    return score;
}

std::vector<RankedSpot> rankParkingSpots(const std::vector<ParkingSpot>& spots) {
    std::vector<RankedSpot> rankedSpots;
    rankedSpots.reserve(spots.size());

    for (const auto& spot : spots) {
        rankedSpots.push_back({spot, calculateScore(spot)});
    }

    std::sort(rankedSpots.begin(), rankedSpots.end(),
              [](const RankedSpot& a, const RankedSpot& b) { return a.score > b.score; });

    return rankedSpots;
}

}  // namespace spotly
