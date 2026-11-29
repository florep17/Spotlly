package io.spotly.service;

import io.spotly.client.CrowEngineClient;
import io.spotly.dto.engine.SpotSyncRequest;
import io.spotly.dto.spot.AvailabilitySlotDto;
import io.spotly.dto.spot.SpotRequest;
import io.spotly.dto.spot.SpotResponse;
import io.spotly.dto.spot.PublicSpotResponse;
import io.spotly.entity.ParkingSpot;
import io.spotly.entity.SpotAvailability;
import io.spotly.entity.User;
import io.spotly.repository.ParkingSpotRepository;
import io.spotly.repository.BookingRepository;
import io.spotly.repository.SpotAvailabilityRepository;
import io.spotly.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class SpotService {

    private final ParkingSpotRepository parkingSpotRepository;
    private final BookingRepository bookingRepository;
    private final SpotAvailabilityRepository spotAvailabilityRepository;
    private final UserRepository userRepository;
    private final CrowEngineClient crowEngineClient;

    @Transactional
    public SpotResponse createSpot(SpotRequest request, String ownerId) {
        User owner = userRepository.findById(ownerId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authenticated user not found in database"));

        ParkingSpot spot = ParkingSpot.builder()
                .owner(owner)
                .title(request.getTitle())
                .spotNumber(request.getSpotNumber())
                .latitude(request.getLatitude())
                .longitude(request.getLongitude())
                .addressStreet(request.getAddressStreet())
                .addressCity(request.getAddressCity())
                .spotType(request.getSpotType())
                .maxVehicleSize(request.getMaxVehicleSize())
                .maxHeightMeters(request.getMaxHeightMeters())
                .hasEvCharging(request.getHasEvCharging() != null ? request.getHasEvCharging() : false)
                .accessType(request.getAccessType())
                .gatePinCode(request.getGatePinCode())
                .gatePhoneNumber(request.getGatePhoneNumber())
                .accessInstructions(request.getAccessInstructions())
                .hourlyRate(request.getHourlyRate())
                .isActive(request.getIsActive() != null ? request.getIsActive() : true)
                .syncStatus("PENDING")
                .build();

        // 1. Save to PostgreSQL first to generate UUID and persist
        spot = parkingSpotRepository.save(spot);

        // 2. Synchronize with C++ Crow engine R-Tree
        SpotSyncRequest syncRequest = SpotSyncRequest.builder()
                .spotId(spot.getId().toString())
                .latitude(spot.getLatitude())
                .longitude(spot.getLongitude())
                .hourlyRate(spot.getHourlyRate())
                .maxVehicleSize(spot.getMaxVehicleSize())
                .maxHeightMeters(spot.getMaxHeightMeters())
                .hasEvCharging(spot.getHasEvCharging())
                .isActive(spot.getIsActive())
                .build();

        boolean synced = crowEngineClient.syncSpot(syncRequest);
        spot.setSyncStatus(synced ? "SYNCED_TO_CPP_ENGINE" : "PENDING");
        spot = parkingSpotRepository.save(spot);

        log.info("Created and synced parking spot {} for owner {}", spot.getId(), ownerId);
        return SpotResponse.fromEntity(spot);
    }

    @Transactional
    public SpotResponse updateSpot(UUID id, SpotRequest request, String ownerId) {
        ParkingSpot spot = parkingSpotRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Parking spot with ID " + id + " not found"));

        if (!spot.getOwner().getId().equals(ownerId)) {
            log.warn("User {} attempted to modify spot {} owned by {}", ownerId, id, spot.getOwner().getId());
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not have permission to modify this parking spot");
        }

        spot.setTitle(request.getTitle());
        spot.setSpotNumber(request.getSpotNumber());
        spot.setLatitude(request.getLatitude());
        spot.setLongitude(request.getLongitude());
        spot.setAddressStreet(request.getAddressStreet());
        spot.setAddressCity(request.getAddressCity());
        spot.setSpotType(request.getSpotType());
        spot.setMaxVehicleSize(request.getMaxVehicleSize());
        spot.setMaxHeightMeters(request.getMaxHeightMeters());
        if (request.getHasEvCharging() != null) {
            spot.setHasEvCharging(request.getHasEvCharging());
        }
        spot.setAccessType(request.getAccessType());
        spot.setGatePinCode(request.getGatePinCode());
        spot.setGatePhoneNumber(request.getGatePhoneNumber());
        spot.setAccessInstructions(request.getAccessInstructions());
        spot.setHourlyRate(request.getHourlyRate());
        if (request.getIsActive() != null) {
            spot.setIsActive(request.getIsActive());
        }

        // Synchronize updated state with C++ Crow engine
        SpotSyncRequest syncRequest = SpotSyncRequest.builder()
                .spotId(spot.getId().toString())
                .latitude(spot.getLatitude())
                .longitude(spot.getLongitude())
                .hourlyRate(spot.getHourlyRate())
                .maxVehicleSize(spot.getMaxVehicleSize())
                .maxHeightMeters(spot.getMaxHeightMeters())
                .hasEvCharging(spot.getHasEvCharging())
                .isActive(spot.getIsActive())
                .build();

        boolean synced = crowEngineClient.syncSpot(syncRequest);
        spot.setSyncStatus(synced ? "SYNCED_TO_CPP_ENGINE" : "PENDING");
        spot = parkingSpotRepository.save(spot);

        log.info("Updated and synced parking spot {} for owner {}", id, ownerId);
        return SpotResponse.fromEntity(spot);
    }

    @Transactional
    public void deleteSpot(UUID id, String ownerId) {
        ParkingSpot spot = parkingSpotRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Parking spot with ID " + id + " not found"));

        if (!spot.getOwner().getId().equals(ownerId)) {
            log.warn("User {} attempted to delete spot {} owned by {}", ownerId, id, spot.getOwner().getId());
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not have permission to delete this parking spot");
        }

        // Notify C++ Crow engine to remove spot from R-Tree spatial index (isActive = false)
        SpotSyncRequest syncRequest = SpotSyncRequest.builder()
                .spotId(spot.getId().toString())
                .latitude(spot.getLatitude())
                .longitude(spot.getLongitude())
                .hourlyRate(spot.getHourlyRate())
                .maxVehicleSize(spot.getMaxVehicleSize())
                .maxHeightMeters(spot.getMaxHeightMeters())
                .hasEvCharging(spot.getHasEvCharging())
                .isActive(false)
                .build();

        crowEngineClient.syncSpot(syncRequest);

        if (bookingRepository.existsBySpotId(id)) {
            spot.setIsActive(false);
            spot.setSyncStatus("DEACTIVATED");
            parkingSpotRepository.save(spot);
        } else {
            parkingSpotRepository.delete(spot);
            parkingSpotRepository.flush();
            log.info("Permanently deleted parking spot {}", id);
        }
    }

    @Transactional(readOnly = true)
    public PublicSpotResponse getSpotById(UUID id) {
        ParkingSpot spot = parkingSpotRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Parking spot with ID " + id + " not found"));
        if (!Boolean.TRUE.equals(spot.getIsActive())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Parking spot not found");
        }
        return PublicSpotResponse.fromEntity(spot);
    }

    @Transactional(readOnly = true)
    public List<SpotResponse> getMySpots(String ownerId) {
        return parkingSpotRepository.findByOwnerId(ownerId).stream()
                .filter(s -> Boolean.TRUE.equals(s.getIsActive()))
                .map(SpotResponse::fromEntity)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<PublicSpotResponse> getAllActiveSpots(String spotType, String maxVehicleSize,
                                                      Boolean hasEvCharging, java.math.BigDecimal maxRate) {
        return parkingSpotRepository.findAll().stream()
                .filter(s -> Boolean.TRUE.equals(s.getIsActive()))
                .filter(s -> spotType == null || spotType.equalsIgnoreCase(s.getSpotType()))
                .filter(s -> maxVehicleSize == null || maxVehicleSize.equalsIgnoreCase(s.getMaxVehicleSize()))
                .filter(s -> hasEvCharging == null || hasEvCharging.equals(s.getHasEvCharging()))
                .filter(s -> maxRate == null || s.getHourlyRate().compareTo(maxRate) <= 0)
                .map(PublicSpotResponse::fromEntity)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<AvailabilitySlotDto> getSpotAvailabilities(UUID spotId) {
        if (!parkingSpotRepository.existsById(spotId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Spot not found");
        }
        return spotAvailabilityRepository.findBySpotId(spotId).stream()
                .map(AvailabilitySlotDto::fromEntity)
                .toList();
    }

    @Transactional
    public List<AvailabilitySlotDto> setSpotAvailabilities(UUID spotId, List<AvailabilitySlotDto> slots, String ownerId) {
        ParkingSpot spot = parkingSpotRepository.findById(spotId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Spot not found"));
        if (!spot.getOwner().getId().equals(ownerId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not own this spot");
        }
        List<SpotAvailability> existing = spotAvailabilityRepository.findBySpotId(spotId);
        spotAvailabilityRepository.deleteAll(existing);

        if (slots != null && !slots.isEmpty()) {
            List<SpotAvailability> toSave = slots.stream()
                    .map(slot -> SpotAvailability.builder()
                            .spot(spot)
                            .dayOfWeek(slot.dayOfWeek())
                            .startTime(slot.startTime())
                            .endTime(slot.endTime())
                            .build())
                    .toList();
            return spotAvailabilityRepository.saveAll(toSave).stream()
                    .map(AvailabilitySlotDto::fromEntity)
                    .toList();
        }
        return List.of();
    }
}

