#include "EngineTelemetry.hpp"
#include "SearchEndpoint.hpp"
#include "SpotStore.hpp"

#include <crow/http_response.h>
#include <crow/query_string.h>
#include <gtest/gtest.h>

#include <stdexcept>
#include <string>

TEST(EngineTelemetryTest, CountsSearchValidationAndHidesInternalExceptions) {
    spotly::EngineTelemetry telemetry;
    spotly::SpotStore store;

    const auto invalidSearch = spotly::handleSpotSearch(
        store, crow::query_string("latitude=bad&longitude=19&radius_km=2", false), telemetry);
    EXPECT_EQ(invalidSearch.code, 400);

    const auto failedSync = telemetry.observe(spotly::EngineRoute::Sync, []() -> crow::response {
        throw std::runtime_error("Internal test details");
    });
    EXPECT_EQ(failedSync.code, 500);
    EXPECT_EQ(failedSync.body, "Internal server error");

    const auto goodSearch = spotly::handleSpotSearch(store, crow::query_string{}, telemetry);
    EXPECT_EQ(goodSearch.code, 200);

    const auto totals = telemetry.totals();
    EXPECT_EQ(totals.requests, 3);
    EXPECT_EQ(totals.clientErrors, 1);
    EXPECT_EQ(totals.serverErrors, 1);

    const std::string metrics = telemetry.prometheus(0);
    EXPECT_NE(metrics.find("spotly_engine_rtree_node_count 0\n"), std::string::npos);
    EXPECT_NE(metrics.find("spotly_engine_http_requests_total{route=\"search\"} 2\n"),
              std::string::npos);
    EXPECT_NE(metrics.find("spotly_engine_http_errors_total{route=\"sync\",status_class=\"5xx\"} 1\n"),
              std::string::npos);
    EXPECT_NE(metrics.find("spotly_engine_http_request_duration_seconds_bucket{route=\"search\",le=\"+Inf\"} 2\n"),
              std::string::npos);
}

TEST(EngineTelemetryTest, CountsOnlyActiveSpotsInTheIndex) {
    spotly::SpotStore store;
    spotly::Spot spot{"spot", 50, 19, 10, "SUV", 2.1, false, true, 1};
    store.upsert(spot);
    EXPECT_EQ(store.indexSize(), 1);
    spot.isActive = false;
    ++spot.revision;
    store.upsert(spot);
    EXPECT_EQ(store.indexSize(), 0);
    EXPECT_EQ(store.size(), 1);
}
