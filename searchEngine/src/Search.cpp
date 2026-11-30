#include "Search.hpp"
#include "SpotStore.hpp"

#include <algorithm>
#include <cmath>
#include <limits>
#include <numbers>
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

}  // namespace

std::vector<SearchHit> searchSpots(const SpotStore& store, std::optional<SearchArea> area) {
    auto candidates = area ? spatialCandidates(store, *area) : store.findActiveSpots();
    std::vector<SearchHit> hits;
    hits.reserve(candidates.size());
    for (auto& spot : candidates) {
        std::optional<double> distance;
        if (area) {
            distance = distanceKm(*area, spot);
            if (*distance > area->radiusKm) {
                continue;
            }
        }
        hits.push_back({std::move(spot), distance});
    }
    return hits;
}

}  // namespace spotly
