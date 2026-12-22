package io.spotly.controller;

import io.spotly.client.CrowEngineClient;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.actuate.observability.AutoConfigureObservability;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@AutoConfigureObservability
class ObservabilityAndExceptionTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private CrowEngineClient crowEngineClient;

    @TestConfiguration
    static class TestErrorControllerConfig {
        @RestController
        static class TestErrorController {
            @GetMapping("/api/v1/test/boom")
            public String boom() {
                throw new IllegalStateException("internal-db-password-must-not-leak");
            }
        }
    }

    @Test
    void returnsSafe500JsonWithoutStacktraceOrInternalMessage() throws Exception {
        mockMvc.perform(get("/api/v1/test/boom")
                        .header("X-Request-Id", "req-test-500"))
                .andExpect(status().isInternalServerError())
                .andExpect(header().string("X-Request-Id", "req-test-500"))
                .andExpect(jsonPath("$.status").value(500))
                .andExpect(jsonPath("$.error").value("Internal Server Error"))
                .andExpect(jsonPath("$.message").value("An unexpected error occurred"))
                .andExpect(jsonPath("$.path").value("/api/v1/test/boom"))
                .andExpect(content().string(not(containsString("internal-db-password-must-not-leak"))))
                .andExpect(content().string(not(containsString("IllegalStateException"))));

        assertThat(MDC.get("requestId")).isNull();
        assertThat(MDC.get("traceId")).isNull();
    }

    @Test
    void returns400OnMalformedJsonAndGeneratesCorrelationIdWhenAbsent() throws Exception {
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{invalid-json"))
                .andExpect(status().isBadRequest())
                .andExpect(header().exists("X-Request-Id"))
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.error").value("Bad Request"));
    }

    @Test
    void exposesPrometheusMetricsEndpoint() throws Exception {
        when(crowEngineClient.checkHealth()).thenReturn(Optional.of(Map.of("status", "ok")));

        mockMvc.perform(get("/actuator/prometheus"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("jvm_")));
    }

    @Test
    void actuatorHealthReportsSearchEngineUpAndDown() throws Exception {
        when(crowEngineClient.getEngineBaseUrl()).thenReturn("http://localhost:8080");
        when(crowEngineClient.checkHealth()).thenReturn(Optional.of(Map.of(
                "status", "ok",
                "service", "spotly-search-engine"
        )));

        mockMvc.perform(get("/actuator/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"))
                .andExpect(jsonPath("$.components.searchEngine.status").value("UP"))
                .andExpect(jsonPath("$.components.searchEngine.details.service").value("spotly-search-engine"));

        when(crowEngineClient.checkHealth()).thenReturn(Optional.empty());

        mockMvc.perform(get("/actuator/health"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.status").value("DOWN"))
                .andExpect(jsonPath("$.components.searchEngine.status").value("DOWN"));
    }
}
