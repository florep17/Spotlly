package io.spotly.dto.spot;

import io.spotly.entity.SpotAvailability;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.time.LocalTime;

public record AvailabilitySlotDto(
        @NotNull(message = "Day of week is required (1=Monday to 7=Sunday)")
        @Min(value = 1, message = "Day of week must be between 1 and 7")
        @Max(value = 7, message = "Day of week must be between 1 and 7")
        Integer dayOfWeek,

        @NotNull(message = "Start time is required")
        LocalTime startTime,

        @NotNull(message = "End time is required")
        LocalTime endTime
) {
    public static AvailabilitySlotDto fromEntity(SpotAvailability entity) {
        return new AvailabilitySlotDto(entity.getDayOfWeek(), entity.getStartTime(), entity.getEndTime());
    }
}
