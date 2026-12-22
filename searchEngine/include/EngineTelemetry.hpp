#pragma once

#include <array>
#include <cstddef>
#include <cstdint>
#include <functional>
#include <mutex>
#include <string>

namespace crow {
struct response;
}

namespace spotly {

enum class EngineRoute { Search, Sync };

class EngineTelemetry {
public:
    struct Totals {
        std::uint64_t requests = 0;
        std::uint64_t clientErrors = 0;
        std::uint64_t serverErrors = 0;
    };

    crow::response observe(EngineRoute route, const std::function<crow::response()>& handler);
    Totals totals() const;
    std::string prometheus(std::size_t indexedSpots) const;

private:
    static constexpr std::array bucketBounds{0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0};

    struct Statistics {
        Totals totals;
        std::array<std::uint64_t, bucketBounds.size()> buckets{};
        double durationSum = 0;
    };

    mutable std::mutex mutex_;
    std::array<Statistics, 2> routes_{};
};

}  // namespace spotly
