#pragma once

#include "Spot.hpp"

#include <boost/geometry.hpp>
#include <boost/geometry/index/rtree.hpp>

#include <mutex>
#include <optional>
#include <shared_mutex>
#include <string>
#include <unordered_map>
#include <utility>
#include <vector>

namespace spotly {

namespace bg = boost::geometry;
namespace bgi = boost::geometry::index;

class SpotStore {
public:
    struct SyncResult {
        bool applied;
        std::size_t indexSize;
    };

    SyncResult upsert(const Spot& spot) {
        std::unique_lock lock(mutex_);
        auto existing = spots_.find(spot.spotId);
        if (existing != spots_.end()) {
            if (spot.revision < existing->second.revision) {
                return {false, index_.size()};
            }
            if (spot.revision > 0 && spot.revision == existing->second.revision) {
                return {true, index_.size()};
            }
            if (existing->second.isActive) {
                index_.remove(indexValue(existing->second));
            }
        }

        // Keep the inactive revision to reject delayed updates that would restore the spot.
        spots_.insert_or_assign(spot.spotId, spot);
        if (spot.isActive) {
            index_.insert(indexValue(spot));
        }
        return {true, index_.size()};
    }

    std::optional<Spot> findById(const std::string& spotId) const {
        std::shared_lock lock(mutex_);
        const auto it = spots_.find(spotId);
        if (it == spots_.end()) {
            return std::nullopt;
        }
        return it->second;
    }

    std::size_t size() const {
        std::shared_lock lock(mutex_);
        return spots_.size();
    }

    std::size_t indexSize() const {
        std::shared_lock lock(mutex_);
        return index_.size();
    }

    std::vector<Spot> findActiveSpots() const {
        std::shared_lock lock(mutex_);
        std::vector<Spot> results;
        results.reserve(index_.size());
        for (const auto& entry : index_) {
            results.push_back(spots_.at(entry.second));
        }
        return results;
    }

    std::vector<Spot> findActiveSpotsInBounds(double south, double west,
                                              double north, double east) const {
        std::shared_lock lock(mutex_);
        std::vector<Spot> results;
        const auto collect = [&](double minLongitude, double maxLongitude) {
            const bg::model::box<Point> box{{minLongitude, south}, {maxLongitude, north}};
            for (auto entry = index_.qbegin(bgi::intersects(box)); entry != index_.qend(); ++entry) {
                results.push_back(spots_.at(entry->second));
            }
        };

        if (west <= east) {
            collect(west, east);
        } else {
            // A box that crosses the antimeridian is two rectangles in the Cartesian index.
            collect(west, 180.0);
            collect(-180.0, east);
        }
        return results;
    }

private:
    using Point = bg::model::point<double, 2, bg::cs::cartesian>;
    using IndexValue = std::pair<Point, std::string>;

    static IndexValue indexValue(const Spot& spot) {
        return {Point{spot.longitude, spot.latitude}, spot.spotId};
    }

    mutable std::shared_mutex mutex_;
    std::unordered_map<std::string, Spot> spots_;
    bgi::rtree<IndexValue, bgi::quadratic<16>> index_;
};

}  // namespace spotly
