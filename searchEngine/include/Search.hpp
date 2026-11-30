#pragma once

#include "Spot.hpp"

#include <optional>
#include <string_view>
#include <vector>

namespace spotly {

class SpotStore;

struct SearchArea {
    double latitude;
    double longitude;
    double radiusKm;
};

enum class VehicleSize { Compact, Sedan, Suv, Van };

struct SpotFilters {
    std::optional<double> maxPrice;
    std::optional<VehicleSize> vehicleSize;
    std::optional<bool> evCharging;
    std::optional<double> vehicleHeightMeters;
};

struct SearchHit {
    Spot spot;
    std::optional<double> distanceKm;
};

std::optional<VehicleSize> parseVehicleSize(std::string_view size);

std::vector<SearchHit> searchSpots(const SpotStore& store, std::optional<SearchArea> area,
                                   const SpotFilters& filters = {});

}  // namespace spotly
