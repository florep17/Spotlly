package io.spotly.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class GoogleOAuthRequest {

    @NotBlank(message = "id_token is required")
    @JsonProperty("id_token")
    @JsonAlias("idToken")
    @Schema(description = "Google OAuth2 ID token (JWT)", requiredMode = Schema.RequiredMode.REQUIRED)
    private String idToken;
}
