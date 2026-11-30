#include "Search.hpp"
#include "Ranking.hpp"
#include "SpotStore.hpp"

#include <algorithm>
#include <array>
#include <cmath>
#include <limits>
#include <numbers>
#include <tuple>
#include <utility>

namespace spotly {
namespace {

constexpr double earthRadiusKm = 6371.0088;
constexpr double radiansPerDegree = std::numbers::pi / 180.0;

double distanceKm(const SearchArea& area, const Spot& spot) {
    const double deltaLatitude = (spot.latitude - area.latitude) * radiansPerDegree;
    const double deltaLongitude = std::remainder(spot.longitude - area.longitude, 360.0)
        * radiansPerDegree;
    const double sinLatitude = std::sin(deltaLatitude / 2);
    const double sinLongitude = std::sin(deltaLongitude / 2);
    const double haversine = sinLatitude * sinLatitude
        + std::cos(area.latitude * radiansPerDegree) * std::cos(spot.latitude * radiansPerDegree)
        * sinLongitude * sinLongitude;
    return 2 * earthRadiusKm * std::asin(std::sqrt(std::clamp(haversine, 0.0, 1.0)));
}

std::vector<Spot> spatialCandidates(const SpotStore& store, const SearchArea& area) {
    // Expand the box slightly so rounding at its edges cannot exclude a radius match.
    constexpr double padding = 8 * std::numeric_limits<double>::epsilon();
    const double angularRadius = area.radiusKm / earthRadiusKm + padding;
    const double latitude = area.latitude * radiansPerDegree;
    const double latitudeDelta = angularRadius / radiansPerDegree;
    const double south = std::max(-90.0, area.latitude - latitudeDelta);
    const double north = std::min(90.0, area.latitude + latitudeDelta);

    if (south == -90.0 || north == 90.0) {
        return store.findActiveSpotsInBounds(south, -180.0, north, 180.0);
    }

    const double longitudeDelta = std::asin(
        std::min(1.0, std::sin(angularRadius) / std::cos(latitude))) / radiansPerDegree;
    double west = area.longitude - longitudeDelta;
    double east = area.longitude + longitudeDelta;
    if (west <= -180.0) {
        west += 360.0;
    }
    if (east >= 180.0) {
        east -= 360.0;
    }
    return store.findActiveSpotsInBounds(south, west, north, east);
}

bool matchesFilters(const Spot& spot, const SpotFilters& filters) {
    if (filters.maxPrice && spot.hourlyRate > *filters.maxPrice) {
        return false;
    }
    if (filters.evCharging && spot.hasEvCharging != *filters.evCharging) {
        return false;
    }
    if (filters.vehicleHeightMeters &&
        (!spot.maxHeightMeters || *spot.maxHeightMeters < *filters.vehicleHeightMeters)) {
        return false;
    }
    if (filters.vehicleSize) {
        const auto capacity = parseVehicleSize(spot.maxVehicleSize);
        return capacity && *capacity >= *filters.vehicleSize;
    }
    return true;
}

bool ranksBefore(const SearchHit& a, const SearchHit& b) {
    const double aScore = calculateScore(a.distanceKm.value_or(0), a.spot.hourlyRate);
    const double bScore = calculateScore(b.distanceKm.value_or(0), b.spot.hourlyRate);
    if (aScore != bScore) {
        return aScore > bScore;
    }
    return std::tie(a.distanceKm, a.spot.hourlyRate, a.spot.spotId)
        < std::tie(b.distanceKm, b.spot.hourlyRate, b.spot.spotId);
}

}  // namespace

std::optional<VehicleSize> parseVehicleSize(std::string_view size) {
    constexpr std::array<std::pair<std::string_view, VehicleSize>, 4> sizes{{
        {"COMPACT", VehicleSize::Compact},
        {"SEDAN", VehicleSize::Sedan},
        {"SUV", VehicleSize::Suv},
        {"VAN", VehicleSize::Van},
    }};
    const auto match = std::ranges::find_if(sizes, [size](const auto& entry) {
        return entry.first == size;
    });
    if (match == sizes.end()) {
        return std::nullopt;
    }
    return match->second;
}

std::vector<SearchHit> searchSpots(const SpotStore& store, std::optional<SearchArea> area,
                                   const SpotFilters& filters) {
    auto candidates = area ? spatialCandidates(store, *area) : store.findActiveSpots();
    std::vector<SearchHit> hits;
    hits.reserve(candidates.size());
    for (auto& spot : candidates) {
        if (!matchesFilters(spot, filters)) {
            continue;
        }
        std::optional<double> distance;
        if (area) {
            distance = distanceKm(*area, spot);
            if (*distance > area->radiusKm) {
                continue;
            }
        }
        hits.push_back({std::move(spot), distance});
    }
    if (area || filters.maxPrice || filters.vehicleSize ||
        filters.evCharging || filters.vehicleHeightMeters) {
        std::sort(hits.begin(), hits.end(), ranksBefore);
    }
    return hits;
}

}  // namespace spotly
