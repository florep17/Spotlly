#include "EngineTelemetry.hpp"

#include <crow/http_response.h>

#include <chrono>
#include <iostream>
#include <locale>
#include <sstream>
#include <string_view>

namespace spotly {
namespace {

constexpr std::array<std::string_view, 2> routeNames{"search", "sync"};

}  // namespace

crow::response EngineTelemetry::observe(EngineRoute route,
                                       const std::function<crow::response()>& handler) {
    const auto start = std::chrono::steady_clock::now();
    crow::response response;
    bool caughtException = false;
    try {
        response = handler();
    } catch (...) {
        caughtException = true;
        response = crow::response(500, "Internal server error");
    }
    const auto duration = std::chrono::duration<double>(std::chrono::steady_clock::now() - start).count();
    const auto routeIndex = static_cast<std::size_t>(route);
    {
        std::lock_guard lock(mutex_);
        auto& stats = routes_[routeIndex];
        ++stats.totals.requests;
        stats.totals.clientErrors += response.code >= 400 && response.code < 500;
        stats.totals.serverErrors += response.code >= 500;
        stats.durationSum += duration;
        for (std::size_t i = 0; i < bucketBounds.size(); ++i) {
            stats.buckets[i] += duration <= bucketBounds[i];
        }
    }

    const char* level = response.code >= 500 ? "error" : response.code >= 400 ? "warning" : "info";
    const char* event = caughtException ? "handler_exception" :
        response.code == 400 ? "validation_error" : "request_completed";
    std::ostringstream log;
    log.imbue(std::locale::classic());
    log << "level=" << level << " event=" << event << " route=" << routeNames[routeIndex]
        << " status=" << response.code << " duration_ms=" << duration * 1000 << '\n';
    static std::mutex logMutex;
    std::lock_guard logLock(logMutex);
    std::clog << log.str();
    return response;
}

EngineTelemetry::Totals EngineTelemetry::totals() const {
    std::lock_guard lock(mutex_);
    Totals totals;
    for (const auto& stats : routes_) {
        totals.requests += stats.totals.requests;
        totals.clientErrors += stats.totals.clientErrors;
        totals.serverErrors += stats.totals.serverErrors;
    }
    return totals;
}

std::string EngineTelemetry::prometheus(std::size_t indexedSpots) const {
    const auto snapshot = [&] {
        std::lock_guard lock(mutex_);
        return routes_;
    }();

    std::ostringstream out;
    out.imbue(std::locale::classic());
    out << "# HELP spotly_engine_rtree_node_count Active spots in the R-tree.\n"
        << "# TYPE spotly_engine_rtree_node_count gauge\n"
        << "spotly_engine_rtree_node_count " << indexedSpots << '\n'
        << "# HELP spotly_engine_http_requests_total Completed business requests.\n"
        << "# TYPE spotly_engine_http_requests_total counter\n";
    for (std::size_t i = 0; i < routeNames.size(); ++i) {
        out << "spotly_engine_http_requests_total{route=\"" << routeNames[i] << "\"} "
            << snapshot[i].totals.requests << '\n';
    }

    out << "# HELP spotly_engine_http_errors_total Business requests with an HTTP error.\n"
        << "# TYPE spotly_engine_http_errors_total counter\n";
    for (std::size_t i = 0; i < routeNames.size(); ++i) {
        out << "spotly_engine_http_errors_total{route=\"" << routeNames[i] << "\",status_class=\"4xx\"} "
            << snapshot[i].totals.clientErrors << '\n'
            << "spotly_engine_http_errors_total{route=\"" << routeNames[i] << "\",status_class=\"5xx\"} "
            << snapshot[i].totals.serverErrors << '\n';
    }

    out << "# HELP spotly_engine_http_request_duration_seconds Business request duration in seconds.\n"
        << "# TYPE spotly_engine_http_request_duration_seconds histogram\n";
    for (std::size_t i = 0; i < routeNames.size(); ++i) {
        const auto& stats = snapshot[i];
        const std::string labels = "{route=\"" + std::string(routeNames[i]) + '"';
        for (std::size_t bucket = 0; bucket < bucketBounds.size(); ++bucket) {
            out << "spotly_engine_http_request_duration_seconds_bucket" << labels
                << ",le=\"" << bucketBounds[bucket] << "\"} " << stats.buckets[bucket] << '\n';
        }
        out << "spotly_engine_http_request_duration_seconds_bucket" << labels
            << ",le=\"+Inf\"} " << stats.totals.requests << '\n'
            << "spotly_engine_http_request_duration_seconds_sum" << labels << "} "
            << stats.durationSum << '\n'
            << "spotly_engine_http_request_duration_seconds_count" << labels << "} "
            << stats.totals.requests << '\n';
    }
    return out.str();
}

}  // namespace spotly
