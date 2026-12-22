#include "SearchEndpoint.hpp"
#include "EngineTelemetry.hpp"
#include "Search.hpp"

#include <crow/http_response.h>
#include <crow/json.h>
#include <crow/query_string.h>

#include <charconv>
#include <cmath>
#include <optional>
#include <string_view>
#include <utility>
#include <vector>

namespace spotly {
namespace {

std::optional<double> parseNumber(std::string_view value) {
    double number = 0;
    const auto end = value.data() + value.size();
    const auto result = std::from_chars(value.data(), end, number);
    if (result.ec != std::errc{} || result.ptr != end || !std::isfinite(number)) {
        return std::nullopt;
    }
    return number;
}

crow::response searchResponse(const SpotStore& store, const crow::query_string& query) {
    const auto* latitude = query.get("latitude");
    const auto* longitude = query.get("longitude");
    const auto* radius = query.get("radius_km");

    std::optional<SearchArea> area;
    if (latitude || longitude || radius) {
        if (!latitude || !longitude || !radius) {
            return crow::response(400, "latitude, longitude and radius_km are required together");
        }
        const auto lat = parseNumber(latitude);
        const auto lon = parseNumber(longitude);
        const auto radiusKm = parseNumber(radius);
        if (!lat || *lat < -90 || *lat > 90 || !lon || *lon < -180 || *lon > 180) {
            return crow::response(400, "Invalid latitude or longitude");
        }
        if (!radiusKm || *radiusKm <= 0) {
            return crow::response(400, "radius_km must be a positive number");
        }
        area = SearchArea{*lat, *lon, *radiusKm};
    }

    SpotFilters filters;
    if (const auto* value = query.get("max_price")) {
        filters.maxPrice = parseNumber(value);
        if (!filters.maxPrice || *filters.maxPrice < 0) {
            return crow::response(400, "max_price must be a nonnegative number");
        }
    }
    if (const auto* value = query.get("vehicle_size")) {
        filters.vehicleSize = parseVehicleSize(value);
        if (!filters.vehicleSize) {
            return crow::response(400, "vehicle_size must be COMPACT, SEDAN, SUV or VAN");
        }
    }
    if (const auto* value = query.get("ev_charging")) {
        const std::string_view charging = value;
        if (charging != "true" && charging != "false") {
            return crow::response(400, "ev_charging must be true or false");
        }
        filters.evCharging = charging == "true";
    }
    if (const auto* value = query.get("max_height")) {
        filters.vehicleHeightMeters = parseNumber(value);
        if (!filters.vehicleHeightMeters || *filters.vehicleHeightMeters <= 0) {
            return crow::response(400, "max_height must be a positive number");
        }
    }

    const auto hits = searchSpots(store, area, filters);
    std::vector<crow::json::wvalue> results;
    results.reserve(hits.size());
    for (const auto& hit : hits) {
        crow::json::wvalue item;
        item["spot_id"] = hit.spot.spotId;
        item["latitude"] = hit.spot.latitude;
        item["longitude"] = hit.spot.longitude;
        item["hourly_rate"] = hit.spot.hourlyRate;
        if (hit.distanceKm) {
            item["distance_km"] = *hit.distanceKm;
        }
        results.push_back(std::move(item));
    }

    crow::json::wvalue response;
    response["count"] = results.size();
    response["spots"] = std::move(results);
    return crow::response(std::move(response));
}

}  // namespace

crow::response handleSpotSearch(const SpotStore& store, const crow::query_string& query,
                                EngineTelemetry& telemetry) {
    return telemetry.observe(EngineRoute::Search, [&] { return searchResponse(store, query); });
}

}  // namespace spotly
