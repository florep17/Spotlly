#pragma once

#include "Spot.hpp"

#include <optional>
#include <vector>

namespace spotly {

class SpotStore;

struct SearchArea {
    double latitude;
    double longitude;
    double radiusKm;
};

struct SearchHit {
    Spot spot;
    std::optional<double> distanceKm;
};

std::vector<SearchHit> searchSpots(const SpotStore& store, std::optional<SearchArea> area);

}  // namespace spotly
