package io.spotly.health;

import io.spotly.client.CrowEngineClient;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.actuate.health.Health;
import org.springframework.boot.actuate.health.HealthIndicator;
import org.springframework.stereotype.Component;

import java.util.Map;
import java.util.Optional;

/**
 * Spring Boot Actuator HealthIndicator reporting availability of the C++ Crow search engine.
 */
@Component("searchEngine")
@RequiredArgsConstructor
public class SearchEngineHealthIndicator implements HealthIndicator {

    private final CrowEngineClient crowEngineClient;

    @Override
    public Health health() {
        Optional<Map<String, Object>> response = crowEngineClient.checkHealth();
        if (response == null || response.isEmpty()) {
            return Health.down()
                    .withDetail("url", crowEngineClient.getEngineBaseUrl())
                    .withDetail("reason", "Search engine unreachable or returned empty response")
                    .build();
        }

        Map<String, Object> details = response.get();
        Object rawStatus = details.get("status");
        String status = rawStatus != null ? rawStatus.toString().trim().toLowerCase() : "";

        Health.Builder builder = ("ok".equals(status) || "up".equals(status))
                ? Health.up()
                : Health.down();

        builder.withDetail("url", crowEngineClient.getEngineBaseUrl());
        details.forEach((key, value) -> {
            if (value != null) {
                builder.withDetail(key, value);
            }
        });
        return builder.build();
    }
}
