package io.spotly.dto.user;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UpdateProfileRequest {

    @NotBlank(message = "Nickname cannot be blank")
    @Size(max = 100, message = "Nickname cannot exceed 100 characters")
    private String nickname;

    @Size(max = 100, message = "First name cannot exceed 100 characters")
    private String firstName;
}
