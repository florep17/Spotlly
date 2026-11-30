#include "Search.hpp"
#include "SearchEndpoint.hpp"
#include "SpotStore.hpp"

#include <crow/http_response.h>
#include <crow/json.h>
#include <crow/query_string.h>
#include <gtest/gtest.h>

#include <set>
#include <string>
#include <vector>

namespace {

spotly::Spot makeSpot(std::string id, double latitude, double longitude) {
    return {std::move(id), latitude, longitude, 10, "SUV", 2.1, true, true, 1};
}

std::set<std::string> spotIds(const std::vector<spotly::SearchHit>& hits) {
    std::set<std::string> ids;
    for (const auto& hit : hits) {
        ids.insert(hit.spot.spotId);
    }
    return ids;
}

crow::response searchResponse(const spotly::SpotStore& store, std::string query = {}) {
    return spotly::handleSpotSearch(store, crow::query_string(std::move(query), false));
}

TEST(SpotSearchTest, FiltersTheBoundingBoxByActualDistance) {
    spotly::SpotStore store;
    store.upsert(makeSpot("center", 0, 0));
    store.upsert(makeSpot("inside", 0.005, 0.005));
    store.upsert(makeSpot("box-corner", 0.008, 0.008));
    store.upsert(makeSpot("outside", 0, 0.03));

    const auto hits = spotly::searchSpots(store, spotly::SearchArea{0, 0, 1});

    ASSERT_EQ(hits.size(), 2);
    EXPECT_EQ(spotIds(hits), (std::set<std::string>{"center", "inside"}));
}

TEST(SpotSearchTest, UsesGreatCircleDistanceInKilometers) {
    spotly::SpotStore store;
    store.upsert(makeSpot("east", 0, 1));

    const auto hits = spotly::searchSpots(store, spotly::SearchArea{0, 0, 112});

    ASSERT_EQ(hits.size(), 1);
    ASSERT_TRUE(hits.front().distanceKm.has_value());
    EXPECT_NEAR(*hits.front().distanceKm, 111.195080, 0.000001);
}

TEST(SpotSearchTest, FindsPointsAcrossTheAntimeridianWithoutDuplicates) {
    spotly::SpotStore store;
    store.upsert(makeSpot("west", 0, -179.98));
    store.upsert(makeSpot("east", 0, 179.99));
    store.upsert(makeSpot("far", 0, 0));

    const auto hits = spotly::searchSpots(store, spotly::SearchArea{0, 179.99, 5});

    ASSERT_EQ(hits.size(), 2);
    EXPECT_EQ(spotIds(hits), (std::set<std::string>{"west", "east"}));
}

TEST(SpotSearchTest, SearchesAllLongitudesWhenTheRadiusReachesAPole) {
    spotly::SpotStore store;
    store.upsert(makeSpot("across-pole", 89.97, -175));
    store.upsert(makeSpot("too-far", 80, 0));

    const auto hits = spotly::searchSpots(store, spotly::SearchArea{89.98, 5, 6});

    ASSERT_EQ(hits.size(), 1);
    EXPECT_EQ(hits.front().spot.spotId, "across-pole");
}

TEST(SpotSearchEndpointTest, ReturnsCoordinatesPriceAndDistanceForAQuery) {
    spotly::SpotStore store;
    store.upsert(makeSpot("spot", 0, 1));

    const auto response = searchResponse(store, "latitude=0&longitude=0&radius_km=112");
    ASSERT_EQ(response.code, 200);
    const auto body = crow::json::load(response.body);
    ASSERT_TRUE(body);
    ASSERT_EQ(body["count"].u(), 1);
    ASSERT_EQ(body["spots"].size(), 1);
    const auto& spot = body["spots"][0];
    EXPECT_EQ(std::string(spot["spot_id"].s()), "spot");
    EXPECT_DOUBLE_EQ(spot["latitude"].d(), 0);
    EXPECT_DOUBLE_EQ(spot["longitude"].d(), 1);
    EXPECT_DOUBLE_EQ(spot["hourly_rate"].d(), 10);
    EXPECT_NEAR(spot["distance_km"].d(), 111.195080, 0.000001);
}

TEST(SpotSearchEndpointTest, PreservesTheLegacyResponseWithoutQueryParameters) {
    spotly::SpotStore store;
    store.upsert(makeSpot("active", 50, 19));
    auto inactive = makeSpot("inactive", 50, 19);
    inactive.isActive = false;
    store.upsert(inactive);

    const auto response = searchResponse(store);
    ASSERT_EQ(response.code, 200);
    const auto body = crow::json::load(response.body);
    ASSERT_TRUE(body);
    ASSERT_EQ(body["count"].u(), 1);
    ASSERT_EQ(body["spots"].size(), 1);
    const auto& spot = body["spots"][0];
    EXPECT_EQ(std::string(spot["spot_id"].s()), "active");
    EXPECT_EQ(spot.size(), 4);
    EXPECT_FALSE(spot.has("distance_km"));
}

TEST(SpotSearchEndpointTest, ReturnsAnEmptyArrayForAnEmptyArea) {
    spotly::SpotStore store;
    store.upsert(makeSpot("far", 50, 19));

    const auto response = searchResponse(store, "latitude=0&longitude=0&radius_km=1");
    ASSERT_EQ(response.code, 200);
    const auto body = crow::json::load(response.body);
    ASSERT_TRUE(body);
    EXPECT_EQ(body["count"].u(), 0);
    EXPECT_EQ(body["spots"].t(), crow::json::type::List);
    EXPECT_EQ(body["spots"].size(), 0);
}

TEST(SpotSearchEndpointTest, RejectsInvalidOrIncompleteGeographicParameters) {
    spotly::SpotStore store;

    for (const auto* query : {
             "latitude=0&longitude=0",
             "radius_km=1",
             "latitude=90.1&longitude=0&radius_km=1",
             "latitude=0&longitude=-180.1&radius_km=1",
             "latitude=NaN&longitude=0&radius_km=1",
             "latitude=0&longitude=&radius_km=1",
             "latitude=0&longitude=0&radius_km=0",
             "latitude=0&longitude=0&radius_km=-1",
             "latitude=0&longitude=0&radius_km=inf",
             "latitude=0&longitude=0&radius_km=1e309",
             "latitude=0&longitude=0&radius_km=1km",
         }) {
        SCOPED_TRACE(query);
        EXPECT_EQ(searchResponse(store, query).code, 400);
    }
}

}  // namespace
