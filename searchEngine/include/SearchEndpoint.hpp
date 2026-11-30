#pragma once

namespace crow {
struct response;
class query_string;
}

namespace spotly {

class SpotStore;

crow::response handleSpotSearch(const SpotStore& store, const crow::query_string& query);

}  // namespace spotly
