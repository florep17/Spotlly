#include "EngineTelemetry.hpp"
#include "Search.hpp"
#include "SearchEndpoint.hpp"
#include "SpotStore.hpp"

#include <crow/http_response.h>
#include <crow/json.h>
#include <crow/query_string.h>
#include <gtest/gtest.h>

#include <barrier>
#include <set>
#include <string>
#include <thread>
#include <utility>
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
    spotly::EngineTelemetry telemetry;
    return spotly::handleSpotSearch(store, crow::query_string(std::move(query), false), telemetry);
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

TEST(SpotSearchEndpointTest, CombinesAllFiltersWithGeographicSearch) {
    spotly::SpotStore store;
    store.upsert(makeSpot("suv", 50, 19));

    auto van = makeSpot("van", 50, 19);
    van.maxVehicleSize = "VAN";
    van.hourlyRate = 8;
    store.upsert(van);

    auto expensive = makeSpot("expensive", 50, 19);
    expensive.hourlyRate = 10.01;
    store.upsert(expensive);

    auto tooSmall = makeSpot("too-small", 50, 19);
    tooSmall.maxVehicleSize = "SEDAN";
    store.upsert(tooSmall);

    auto noCharger = makeSpot("no-charger", 50, 19);
    noCharger.hasEvCharging = false;
    store.upsert(noCharger);

    auto tooLow = makeSpot("too-low", 50, 19);
    tooLow.maxHeightMeters = 2.09;
    store.upsert(tooLow);

    auto unspecifiedHeight = makeSpot("unspecified-height", 50, 19);
    unspecifiedHeight.maxHeightMeters.reset();
    store.upsert(unspecifiedHeight);

    auto inactive = makeSpot("inactive", 50, 19);
    inactive.isActive = false;
    store.upsert(inactive);
    store.upsert(makeSpot("outside", 50, 20));

    const auto response = searchResponse(store,
        "latitude=50&longitude=19&radius_km=1&max_price=10&vehicle_size=SUV"
        "&ev_charging=true&max_height=2.1");

    ASSERT_EQ(response.code, 200);
    const auto body = crow::json::load(response.body);
    ASSERT_TRUE(body);
    ASSERT_EQ(body["count"].u(), 2);
    ASSERT_EQ(body["spots"].size(), 2);
    EXPECT_EQ(std::string(body["spots"][0]["spot_id"].s()), "van");
    EXPECT_EQ(std::string(body["spots"][1]["spot_id"].s()), "suv");
    EXPECT_DOUBLE_EQ(body["spots"][1]["distance_km"].d(), 0);
}

TEST(SpotSearchEndpointTest, SupportsFilteringWithoutCoordinatesAndExplicitFalse) {
    spotly::SpotStore store;
    auto free = makeSpot("free-without-charging", 50, 19);
    free.hourlyRate = 0;
    free.hasEvCharging = false;
    store.upsert(free);
    free.spotId = "free-with-charging";
    free.hasEvCharging = true;
    store.upsert(free);
    auto paid = makeSpot("paid-without-charging", 50, 19);
    paid.hasEvCharging = false;
    store.upsert(paid);

    const auto response = searchResponse(store, "max_price=0&ev_charging=false");

    ASSERT_EQ(response.code, 200);
    const auto body = crow::json::load(response.body);
    ASSERT_TRUE(body);
    ASSERT_EQ(body["count"].u(), 1);
    EXPECT_EQ(std::string(body["spots"][0]["spot_id"].s()), "free-without-charging");
    EXPECT_FALSE(body["spots"][0].has("distance_km"));
}

TEST(SpotSearchTest, RanksByDistanceAndPriceWithStableTieBreak) {
    spotly::SpotStore store;
    auto expensive = makeSpot("expensive-center", 0, 0);
    expensive.hourlyRate = 30;
    store.upsert(expensive);
    store.upsert(makeSpot("slightly-farther", 0, 0.02));
    auto cheap = makeSpot("cheap-b", 0, 0.01);
    cheap.hourlyRate = 1;
    store.upsert(cheap);
    cheap.spotId = "cheap-a";
    store.upsert(cheap);

    const auto hits = spotly::searchSpots(store, spotly::SearchArea{0, 0, 3});

    ASSERT_EQ(hits.size(), 4);
    EXPECT_EQ(hits[0].spot.spotId, "cheap-a");
    EXPECT_EQ(hits[1].spot.spotId, "cheap-b");
    EXPECT_EQ(hits[2].spot.spotId, "slightly-farther");
    EXPECT_EQ(hits[3].spot.spotId, "expensive-center");
}

TEST(SpotSearchEndpointTest, RejectsInvalidFilterParameters) {
    spotly::SpotStore store;

    for (const auto* query : {
             "max_price=-1", "max_price=NaN", "max_price=10PLN",
             "vehicle_size=TRUCK", "vehicle_size=",
             "ev_charging=yes", "ev_charging=",
             "max_height=-1", "max_height=0", "max_height=inf", "max_height=1e309",
         }) {
        SCOPED_TRACE(query);
        EXPECT_EQ(searchResponse(store, query).code, 400);
    }
}

TEST(SpotSearchTest, ReflectsMovesAndDeactivationDespiteDuplicateOrLateSync) {
    spotly::SpotStore store;
    const spotly::SearchArea originalArea{50, 19, 1};
    const spotly::SearchArea newArea{50, 20, 1};
    auto spot = makeSpot("moving", 50, 19);
    store.upsert(spot);
    EXPECT_EQ(spotly::searchSpots(store, originalArea).size(), 1);

    spot.longitude = 20;
    spot.revision = 2;
    store.upsert(spot);
    auto duplicate = spot;
    duplicate.longitude = 19;
    EXPECT_TRUE(store.upsert(duplicate).applied);
    EXPECT_TRUE(spotly::searchSpots(store, originalArea).empty());
    ASSERT_EQ(spotly::searchSpots(store, newArea).size(), 1);

    auto inactive = spot;
    inactive.revision = 3;
    inactive.isActive = false;
    store.upsert(inactive);
    EXPECT_FALSE(store.upsert(spot).applied);
    EXPECT_TRUE(spotly::searchSpots(store, originalArea).empty());
    EXPECT_TRUE(spotly::searchSpots(store, newArea).empty());
}

TEST(SpotSearchTest, KeepsReadSnapshotsConsistentWithConcurrentUpdates) {
    spotly::SpotStore store;
    auto spot = makeSpot("concurrent", 50, 19);
    store.upsert(spot);
    const spotly::SearchArea area{50, 19, 1};
    constexpr int iterations = 100;
    std::barrier phase(3);

    const auto searchWhileUpdating = [&] {
        for (int i = 0; i < iterations; ++i) {
            phase.arrive_and_wait();
            const auto snapshot = spotly::searchSpots(store, area);
            EXPECT_LE(snapshot.size(), 1);
            if (!snapshot.empty()) {
                EXPECT_TRUE(snapshot.front().spot.isActive);
                EXPECT_EQ(snapshot.front().spot.spotId, "concurrent");
            }

            phase.arrive_and_wait();
            const auto afterUpdate = spotly::searchSpots(store, area);
            EXPECT_EQ(afterUpdate.size(), i % 2 == 0 ? 0 : 1);
            phase.arrive_and_wait();
        }
    };
    std::jthread firstReader(searchWhileUpdating);
    std::jthread secondReader(searchWhileUpdating);

    for (int i = 0; i < iterations; ++i) {
        phase.arrive_and_wait();
        spot.isActive = i % 2 != 0;
        ++spot.revision;
        store.upsert(spot);
        phase.arrive_and_wait();
        phase.arrive_and_wait();
    }
}

}  // namespace
