#pragma once

namespace crow {
struct response;
class query_string;
}

namespace spotly {

class EngineTelemetry;
class SpotStore;

crow::response handleSpotSearch(const SpotStore& store, const crow::query_string& query,
                                EngineTelemetry& telemetry);

}  // namespace spotly
