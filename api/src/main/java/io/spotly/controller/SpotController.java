package io.spotly.controller;

import io.spotly.dto.spot.SpotRequest;
import io.spotly.dto.spot.SpotResponse;
import io.spotly.dto.spot.PublicSpotResponse;
import io.spotly.service.SpotService;
import io.spotly.service.SpotEngineSync;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/spots")
@RequiredArgsConstructor
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "Host Spots", description = "Endpoints for managing host parking spots (creation, modification, deletion, and C++ R-Tree synchronization)")
public class SpotController {

    private final SpotService spotService;
    private final SpotEngineSync spotEngineSync;

    @PostMapping
    @Operation(
            summary = "Create a new parking spot",
            description = "Creates a parking spot for the authenticated host, persists to PostgreSQL, and syncs coordinates/metadata to C++ Crow R-Tree engine."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "201", description = "Parking spot committed. Engine synchronization can be pending."),
            @ApiResponse(responseCode = "400", description = "Invalid request payload or validation failure"),
            @ApiResponse(responseCode = "401", description = "Missing or invalid Bearer JWT token")
    })
    public ResponseEntity<SpotResponse> createSpot(
            @Valid @RequestBody SpotRequest request,
            @AuthenticationPrincipal Jwt jwt) {
        String ownerId = jwt.getSubject();
        SpotResponse response = spotService.createSpot(request, ownerId);
        return ResponseEntity.status(HttpStatus.CREATED).body(spotEngineSync.sync(response));
    }

    @PutMapping("/{id}")
    @Operation(
            summary = "Update an existing parking spot",
            description = "Updates parking spot attributes in PostgreSQL and synchronizes new coordinates/rate/constraints with C++ Crow engine."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Parking spot updated. Engine synchronization can be pending."),
            @ApiResponse(responseCode = "400", description = "Invalid request payload or validation failure"),
            @ApiResponse(responseCode = "401", description = "Missing or invalid Bearer JWT token"),
            @ApiResponse(responseCode = "403", description = "Forbidden: Logged-in user is not the owner of this spot"),
            @ApiResponse(responseCode = "404", description = "Parking spot not found")
    })
    public ResponseEntity<SpotResponse> updateSpot(
            @PathVariable UUID id,
            @Valid @RequestBody SpotRequest request,
            @AuthenticationPrincipal Jwt jwt) {
        String ownerId = jwt.getSubject();
        SpotResponse response = spotService.updateSpot(id, request, ownerId);
        return ResponseEntity.ok(spotEngineSync.sync(response));
    }

    @DeleteMapping("/{id}")
    @Operation(
            summary = "Deactivate a parking spot",
            description = "Deactivates the PostgreSQL listing and queues its removal from the C++ R-tree if the engine is unavailable."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "204", description = "Parking spot deactivated"),
            @ApiResponse(responseCode = "401", description = "Missing or invalid Bearer JWT token"),
            @ApiResponse(responseCode = "403", description = "Forbidden: Logged-in user is not the owner of this spot"),
            @ApiResponse(responseCode = "404", description = "Parking spot not found")
    })
    public ResponseEntity<Void> deleteSpot(
            @PathVariable UUID id,
            @AuthenticationPrincipal Jwt jwt) {
        String ownerId = jwt.getSubject();
        spotService.deactivateSpot(id, ownerId);
        spotEngineSync.sync(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/all")
    @Operation(
            summary = "Get all active parking spots",
            description = "Returns all active parking spots, optionally filtered by spot_type, max_vehicle_size, has_ev_charging, max_rate."
    )
    @ApiResponse(responseCode = "200", description = "List of active spots")
    public ResponseEntity<List<PublicSpotResponse>> getAllSpots(
            @RequestParam(required = false) String spot_type,
            @RequestParam(required = false) String max_vehicle_size,
            @RequestParam(required = false) Boolean has_ev_charging,
            @RequestParam(required = false) java.math.BigDecimal max_rate) {
        return ResponseEntity.ok(spotService.getAllActiveSpots(spot_type, max_vehicle_size, has_ev_charging, max_rate));
    }

    @GetMapping
    @Operation(
            summary = "Get my parking spots (Host Dashboard)",
            description = "Returns all parking spots owned by the currently authenticated host."
    )
    @ApiResponse(responseCode = "200", description = "List of spots owned by authenticated user")
    public ResponseEntity<List<SpotResponse>> getMySpots(@AuthenticationPrincipal Jwt jwt) {
        String ownerId = jwt.getSubject();
        return ResponseEntity.ok(spotService.getMySpots(ownerId));
    }

    @GetMapping("/{id:[a-fA-F0-9\\-]{36}}")
    @Operation(
            summary = "Get parking spot by ID",
            description = "Returns spot details."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Spot found"),
            @ApiResponse(responseCode = "404", description = "Spot not found")
    })
    public ResponseEntity<PublicSpotResponse> getSpotById(@PathVariable UUID id) {
        return ResponseEntity.ok(spotService.getSpotById(id));
    }

    @GetMapping("/{id:[a-fA-F0-9\\-]{36}}/availabilities")
    @Operation(
            summary = "Get spot availability schedule",
            description = "Returns active weekly schedule slots for this spot."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "List of availability slots"),
            @ApiResponse(responseCode = "404", description = "Spot not found")
    })
    public ResponseEntity<List<io.spotly.dto.spot.AvailabilitySlotDto>> getAvailabilities(@PathVariable UUID id) {
        return ResponseEntity.ok(spotService.getSpotAvailabilities(id));
    }

    @PutMapping("/{id:[a-fA-F0-9\\-]{36}}/availabilities")
    @Operation(
            summary = "Set spot availability schedule",
            description = "Replaces weekly schedule slots for this spot. Host only."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Updated availability slots"),
            @ApiResponse(responseCode = "401", description = "Unauthorized"),
            @ApiResponse(responseCode = "403", description = "Forbidden: Not the owner"),
            @ApiResponse(responseCode = "404", description = "Spot not found")
    })
    public ResponseEntity<List<io.spotly.dto.spot.AvailabilitySlotDto>> setAvailabilities(
            @PathVariable UUID id,
            @Valid @RequestBody List<io.spotly.dto.spot.AvailabilitySlotDto> slots,
            @AuthenticationPrincipal Jwt jwt) {
        return ResponseEntity.ok(spotService.setSpotAvailabilities(id, slots, jwt.getSubject()));
    }
}

