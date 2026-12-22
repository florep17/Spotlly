
cmake_minimum_required(VERSION 3.20)

project(SpotlySearchEngine LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

include(FetchContent)
find_package(Boost REQUIRED CONFIG)

# Crow HTTP framework
set(CROW_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
set(CROW_BUILD_TESTS OFF CACHE BOOL "" FORCE)

FetchContent_Declare(
    Crow
    GIT_REPOSITORY https://github.com/CrowCpp/Crow.git
    GIT_TAG v1.3.4
)

FetchContent_MakeAvailable(Crow)

add_library(spotly_search STATIC
    src/EngineTelemetry.cpp
    src/Ranking.cpp
    src/Search.cpp
    src/SearchEndpoint.cpp
)
target_include_directories(spotly_search PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/include)
target_link_libraries(spotly_search PUBLIC Crow::Crow Boost::headers)

add_executable(spotly_search_engine src/main.cpp)
target_link_libraries(spotly_search_engine PRIVATE spotly_search)

# Unit testing with GoogleTest
option(SPOTLY_BUILD_TESTS "Build unit tests" ON)

if(SPOTLY_BUILD_TESTS)
    enable_testing()

    FetchContent_Declare(
        googletest
        GIT_REPOSITORY https://github.com/google/googletest.git
        GIT_TAG v1.16.0
    )

    FetchContent_MakeAvailable(googletest)

    add_executable(spotly_tests
        tests/EngineTelemetryTest.cpp
        tests/SearchEngineTest.cpp
        tests/SpotSearchTest.cpp
    )
    target_link_libraries(spotly_tests PRIVATE GTest::gtest_main spotly_search)

    include(GoogleTest)
    gtest_discover_tests(spotly_tests)
endif()


# Fuzz testing with libFuzzer
option(SPOTLY_BUILD_FUZZ "Build fuzz tests" OFF)

if(SPOTLY_BUILD_FUZZ)
    add_executable(spotly_ranking_fuzz
        ../tests/cpp_fuzz/RankingFuzz.cpp
        src/Ranking.cpp
    )

    target_include_directories(spotly_ranking_fuzz
        PRIVATE ${CMAKE_CURRENT_SOURCE_DIR}/include
    )

    target_compile_options(spotly_ranking_fuzz
        PRIVATE -fsanitize=fuzzer,address
    )

    target_link_options(spotly_ranking_fuzz
        PRIVATE -fsanitize=fuzzer,address
    )
endif()
