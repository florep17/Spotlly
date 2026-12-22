import { ThemeColors, useThemedStyles, useThemeColors } from '../theme/theme';
import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { Feather, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { SpotMap } from '../components/SpotMap';
import { BackendSpotResponse } from '../types/spot';
import { spotsService } from '../services/api/spotsService';

const FALLBACK_SPOTS: BackendSpotResponse[] = [
  {
    id: 'spot-1',
    owner_id: 'user-1',
    title: 'Garaż podziemny - Rynek Główny',
    latitude: 50.0619,
    longitude: 19.9367,
    address_street: 'ul. Szewska 14',
    address_city: 'Kraków',
    spot_type: 'UNDERGROUND',
    max_vehicle_size: 'SUV',
    has_ev_charging: true,
    access_type: 'CODE_KEYPAD',
    gate_pin_code: '4589',
    hourly_rate: 15.0,
    is_active: true,
  },
  {
    id: 'spot-2',
    owner_id: 'user-2',
    title: 'Prywatny podjazd przy Wawelu',
    latitude: 50.054,
    longitude: 19.9354,
    address_street: 'ul. Bernardyńska 8',
    address_city: 'Kraków',
    spot_type: 'DRIVEWAY',
    max_vehicle_size: 'COMPACT',
    has_ev_charging: false,
    access_type: 'BARRIER_PHONE',
    hourly_rate: 8.0,
    is_active: true,
  },
  {
    id: 'spot-3',
    owner_id: 'user-3',
    title: 'Garaż indywidualny Kazimierz',
    latitude: 50.0515,
    longitude: 19.945,
    address_street: 'ul. Dajwór 12',
    address_city: 'Kraków',
    spot_type: 'GARAGE',
    max_vehicle_size: 'SUV',
    has_ev_charging: true,
    access_type: 'CODE_KEYPAD',
    gate_pin_code: '2137',
    hourly_rate: 12.0,
    is_active: true,
  },
  {
    id: 'spot-4',
    owner_id: 'user-4',
    title: 'Miejsce naziemne Grzegórzki',
    latitude: 50.058,
    longitude: 19.958,
    address_street: 'ul. Grzegórzecka 20',
    address_city: 'Kraków',
    spot_type: 'SURFACE',
    max_vehicle_size: 'SEDAN',
    has_ev_charging: false,
    access_type: 'OPEN',
    hourly_rate: 6.0,
    is_active: true,
  },
];

interface SearchScreenProps {
  onSelectSpot?: (spot: BackendSpotResponse) => void;
}

export const SearchScreen: React.FC<SearchScreenProps> = ({ onSelectSpot }) => {
  const styles = useThemedStyles(createStyles);
  const colors = useThemeColors();
  const [spots, setSpots] = useState<BackendSpotResponse[]>([]);
  const [selectedSpot, setSelectedSpot] = useState<BackendSpotResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [recenterKey, setRecenterKey] = useState(0);
  const [query, setQuery] = useState('');
  const [showList, setShowList] = useState(false);

  // Filters state
  const [filterEv, setFilterEv] = useState(false);
  const [filterSuv, setFilterSuv] = useState(false);
  const [filterGarage, setFilterGarage] = useState(false);
  const [filterUnderground, setFilterUnderground] = useState(false);
  const [maxPrice, setMaxPrice] = useState<number | null>(null);

  const hasActiveFilters =
    filterEv || filterSuv || filterGarage || filterUnderground || maxPrice !== null;

  const clearFilters = () => {
    setFilterEv(false);
    setFilterSuv(false);
    setFilterGarage(false);
    setFilterUnderground(false);
    setMaxPrice(null);
  };

  const visibleSpots = spots.filter((spot) => {
    const matchesQuery =
      !query.trim() ||
      `${spot.title} ${spot.address_street} ${spot.address_city}`
        .toLocaleLowerCase('pl-PL')
        .includes(query.trim().toLocaleLowerCase('pl-PL'));

    const matchesEv = !filterEv || Boolean(spot.has_ev_charging);
    const matchesSuv =
      !filterSuv || spot.max_vehicle_size === 'SUV' || spot.max_vehicle_size === 'VAN';
    const matchesGarage = !filterGarage || spot.spot_type === 'GARAGE';
    const matchesUnderground = !filterUnderground || spot.spot_type === 'UNDERGROUND';
    const matchesPrice = maxPrice === null || Number(spot.hourly_rate) <= maxPrice;

    return matchesQuery && matchesEv && matchesSuv && matchesGarage && matchesUnderground && matchesPrice;
  });

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const data = await spotsService.getAllSpots();
        if (mounted) {
          if (data && data.length > 0) {
            setSpots(data);
            setSelectedSpot(data[0]);
          } else {
            setSpots(FALLBACK_SPOTS);
            setSelectedSpot(FALLBACK_SPOTS[0]);
          }
        }
      } catch {
        if (mounted) {
          setSpots(FALLBACK_SPOTS);
          setSelectedSpot(FALLBACK_SPOTS[0]);
        }
      } finally {
        if (mounted) setIsLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const handleMarkerPress = (spot: BackendSpotResponse) => {
    setSelectedSpot(spot);
  };

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        <View style={styles.logoRow}>
          <View style={styles.brandContainer}>
            <View style={styles.brandIcon}>
              <Text style={styles.brandIconText}>S</Text>
            </View>
            <Text style={styles.brandTitle}>Spotlly</Text>
          </View>
        </View>

        <Text style={styles.tagline}>Miejsce na Twój dzień.</Text>

        {/* Search Bar */}
        <View style={styles.searchBar}>
          <Feather name="search" size={18} color={colors.secondary} style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Szukaj miejsca..."
            placeholderTextColor={colors.placeholder}
            value={query}
            onChangeText={(value) => {
              setQuery(value);
              setSelectedSpot(null);
            }}
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery('')} style={{ padding: 4 }}>
              <Feather name="x" size={16} color={colors.muted} />
            </TouchableOpacity>
          )}
        </View>

        {/* Interactive Filter Chips Strip */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterStrip}
        >
          {hasActiveFilters && (
            <TouchableOpacity
              style={[styles.filterChip, styles.clearFilterChip]}
              onPress={clearFilters}
              activeOpacity={0.7}
            >
              <Feather name="x" size={13} color={colors.danger} style={{ marginRight: 4 }} />
              <Text style={styles.clearFilterText}>Wyczyść</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={[styles.filterChip, filterEv && styles.filterChipActive]}
            onPress={() => setFilterEv(!filterEv)}
            activeOpacity={0.7}
          >
            <Text style={[styles.filterChipText, filterEv && styles.filterChipTextActive]}>
              ⚡ EV
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.filterChip, filterSuv && styles.filterChipActive]}
            onPress={() => setFilterSuv(!filterSuv)}
            activeOpacity={0.7}
          >
            <Text style={[styles.filterChipText, filterSuv && styles.filterChipTextActive]}>
              🚗 SUV
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.filterChip, filterGarage && styles.filterChipActive]}
            onPress={() => {
              setFilterGarage(!filterGarage);
              if (!filterGarage) setFilterUnderground(false);
            }}
            activeOpacity={0.7}
          >
            <Text style={[styles.filterChipText, filterGarage && styles.filterChipTextActive]}>
              🏠 Garaż
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.filterChip, filterUnderground && styles.filterChipActive]}
            onPress={() => {
              setFilterUnderground(!filterUnderground);
              if (!filterUnderground) setFilterGarage(false);
            }}
            activeOpacity={0.7}
          >
            <Text
              style={[styles.filterChipText, filterUnderground && styles.filterChipTextActive]}
            >
              🅿️ Podziemny
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.filterChip, maxPrice === 10 && styles.filterChipActive]}
            onPress={() => setMaxPrice(maxPrice === 10 ? null : 10)}
            activeOpacity={0.7}
          >
            <Text style={[styles.filterChipText, maxPrice === 10 && styles.filterChipTextActive]}>
              ≤ 10 zł/h
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.filterChip, maxPrice === 20 && styles.filterChipActive]}
            onPress={() => setMaxPrice(maxPrice === 20 ? null : 20)}
            activeOpacity={0.7}
          >
            <Text style={[styles.filterChipText, maxPrice === 20 && styles.filterChipTextActive]}>
              ≤ 20 zł/h
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* Map View Container */}
      <View style={styles.mapContainer}>
        {isLoading ? (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator size="large" color={colors.accent} />
            <Text style={styles.loadingText}>Ładowanie mapy...</Text>
          </View>
        ) : error ? (
          <View style={styles.loadingOverlay}>
            <Feather name="wifi-off" size={32} color={colors.placeholder} />
            <Text style={styles.errorText}>{error}</Text>
            <Text style={styles.errorSub}>Sprawdź połączenie z serwerem API</Text>
          </View>
        ) : (
          <SpotMap
            spots={visibleSpots}
            selectedSpot={selectedSpot}
            onSelectSpot={handleMarkerPress}
            recenterKey={recenterKey}
          />
        )}

        {/* Overlay badges */}
        {!isLoading && !error && (
          <>
            <View style={styles.nearbyPill}>
              <Text style={styles.nearbyPillText}>
                {visibleSpots.length} {visibleSpots.length === 1 ? 'miejsce' : 'miejsc'}
                {hasActiveFilters && ' (filtrowane)'}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.toggleListPill}
              activeOpacity={0.8}
              onPress={() => setShowList((value) => !value)}
            >
              <Feather name="list" size={14} color={colors.text} style={{ marginRight: 6 }} />
              <Text style={styles.toggleListText}>{showList ? 'Mapa' : 'Lista'}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.recenterButton}
              activeOpacity={0.85}
              onPress={() => setRecenterKey((key) => key + 1)}
            >
              <MaterialCommunityIcons name="crosshairs-gps" size={24} color={colors.mapControl} />
            </TouchableOpacity>
          </>
        )}

        {/* Selected Spot Bottom Card Preview */}
        {!isLoading && !error && selectedSpot && !showList && (
          <View style={styles.previewCard}>
            <View style={styles.previewCardContent}>
              <View style={styles.spotThumbPlaceholder}>
                <Feather name="map-pin" size={24} color={colors.accent} />
              </View>

              <View style={styles.spotInfo}>
                <View style={styles.ratingRow}>
                  <Ionicons name="star" size={13} color="#f59e0b" style={{ marginRight: 3 }} />
                  <Text style={styles.starText}>4.9</Text>
                  <Text style={styles.walkingDot}> · </Text>
                  <Text style={styles.walkingText}>
                    {selectedSpot.spot_type === 'GARAGE'
                      ? 'Garaż'
                      : selectedSpot.spot_type === 'UNDERGROUND'
                      ? 'Podziemny'
                      : 'Naziemny'}
                  </Text>
                  {selectedSpot.has_ev_charging && (
                    <Text style={styles.walkingText}> · ⚡ EV</Text>
                  )}
                </View>

                <Text style={styles.spotTitle} numberOfLines={1}>
                  {selectedSpot.title}
                </Text>
                <Text style={styles.spotAddress} numberOfLines={1}>
                  📍 {selectedSpot.address_street}, {selectedSpot.address_city}
                </Text>

                <View style={styles.priceActionRow}>
                  <View style={styles.priceRow}>
                    <Text style={styles.priceMain}>
                      {Number(selectedSpot.hourly_rate).toFixed(2)} zł
                    </Text>
                    <Text style={styles.priceUnit}> / godz.</Text>
                  </View>

                  <TouchableOpacity
                    style={styles.detailsButton}
                    onPress={() => onSelectSpot && onSelectSpot(selectedSpot)}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.detailsButtonText}>Rezerwuj</Text>
                    <Feather name="arrow-right" size={14} color={colors.accent} />
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </View>
        )}

        {/* List View Mode Overlay */}
        {showList && !isLoading && !error && (
          <View style={styles.listOverlay}>
            <ScrollView contentContainerStyle={styles.listContent}>
              {visibleSpots.map((spot) => (
                <TouchableOpacity
                  key={spot.id}
                  style={styles.listCard}
                  activeOpacity={0.7}
                  onPress={() => {
                    setSelectedSpot(spot);
                    setShowList(false);
                  }}
                >
                  <View style={styles.listCardHeader}>
                    <Text style={styles.listCardTitle}>{spot.title}</Text>
                    <Text style={styles.listCardPrice}>
                      {Number(spot.hourly_rate).toFixed(2)} zł/h
                    </Text>
                  </View>
                  <Text style={styles.listCardAddress}>
                    📍 {spot.address_street}, {spot.address_city}
                  </Text>
                  <View style={styles.listCardTags}>
                    <View style={styles.listTag}>
                      <Text style={styles.listTagText}>
                        {spot.spot_type === 'GARAGE'
                          ? 'Garaż'
                          : spot.spot_type === 'UNDERGROUND'
                          ? 'Podziemny'
                          : 'Naziemny'}
                      </Text>
                    </View>
                    {spot.has_ev_charging && (
                      <View style={[styles.listTag, { backgroundColor: colors.successSurface }]}>
                        <Text style={[styles.listTagText, { color: colors.accentText }]}>
                          ⚡ Ładowarka EV
                        </Text>
                      </View>
                    )}
                    <View style={styles.listTag}>
                      <Text style={styles.listTagText}>{spot.max_vehicle_size}</Text>
                    </View>
                  </View>
                </TouchableOpacity>
              ))}

              {visibleSpots.length === 0 && (
                <View style={styles.emptyList}>
                  <Text style={styles.emptyListTitle}>Brak wyników</Text>
                  <Text style={styles.emptyListSub}>
                    Dla wybranych filtrów nie znaleziono żadnych miejsc parkingowych.
                  </Text>
                </View>
              )}
            </ScrollView>
          </View>
        )}
      </View>
    </View>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.surface,
    },
    header: {
      paddingTop: 48,
      paddingHorizontal: 16,
      paddingBottom: 10,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.subtleBorder,
    },
    logoRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 4,
    },
    brandContainer: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    brandIcon: {
      width: 28,
      height: 28,
      borderRadius: 7,
      backgroundColor: colors.brand,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 8,
    },
    brandIconText: {
      color: '#ffffff',
      fontSize: 16,
      fontWeight: '800',
    },
    brandTitle: {
      fontSize: 20,
      fontWeight: '800',
      color: colors.text,
      letterSpacing: -0.5,
    },
    tagline: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.muted,
      marginBottom: 10,
    },
    searchBar: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.background,
      borderRadius: 12,
      borderWidth: 1.5,
      borderColor: colors.border,
      paddingHorizontal: 12,
      height: 44,
      marginBottom: 8,
    },
    searchIcon: {
      marginRight: 8,
    },
    searchInput: {
      flex: 1,
      fontSize: 14,
      color: colors.text,
      height: '100%',
    },
    filterStrip: {
      flexDirection: 'row',
      gap: 8,
      paddingVertical: 2,
    },
    filterChip: {
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 16,
      justifyContent: 'center',
      alignItems: 'center',
    },
    filterChipActive: {
      backgroundColor: colors.brand,
      borderColor: colors.brand,
    },
    filterChipText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.label,
    },
    filterChipTextActive: {
      color: '#ffffff',
      fontWeight: '700',
    },
    clearFilterChip: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.dangerSurface,
      borderColor: colors.dangerTint,
    },
    clearFilterText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.danger,
    },
    mapContainer: {
      flex: 1,
      backgroundColor: colors.mapBackground,
      position: 'relative',
      overflow: 'hidden',
    },
    loadingOverlay: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      gap: 12,
    },
    loadingText: {
      fontSize: 14,
      color: colors.muted,
      fontWeight: '500',
    },
    errorText: {
      fontSize: 14,
      color: colors.dangerText,
      fontWeight: '600',
      textAlign: 'center',
      paddingHorizontal: 24,
    },
    errorSub: {
      fontSize: 12,
      color: colors.placeholder,
      textAlign: 'center',
    },
    nearbyPill: {
      position: 'absolute',
      top: 14,
      left: 14,
      backgroundColor: colors.surface,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 18,
      elevation: 3,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
      zIndex: 1000,
    },
    nearbyPillText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.label,
    },
    toggleListPill: {
      position: 'absolute',
      top: 14,
      right: 14,
      backgroundColor: colors.surface,
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: 18,
      flexDirection: 'row',
      alignItems: 'center',
      elevation: 3,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
      zIndex: 1000,
    },
    toggleListText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
    },
    recenterButton: {
      position: 'absolute',
      bottom: 168,
      right: 16,
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: colors.surface,
      justifyContent: 'center',
      alignItems: 'center',
      elevation: 5,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.18,
      shadowRadius: 6,
      zIndex: 1000,
    },
    previewCard: {
      position: 'absolute',
      bottom: 10,
      left: 12,
      right: 12,
      backgroundColor: colors.surface,
      borderRadius: 22,
      padding: 14,
      elevation: 8,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.16,
      shadowRadius: 10,
      zIndex: 1000,
    },
    previewCardContent: {
      flexDirection: 'row',
    },
    spotThumbPlaceholder: {
      width: 72,
      height: 72,
      borderRadius: 14,
      marginRight: 14,
      backgroundColor: colors.accentSurface,
      justifyContent: 'center',
      alignItems: 'center',
    },
    spotInfo: {
      flex: 1,
      justifyContent: 'center',
    },
    ratingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 4,
    },
    starText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
    },
    walkingDot: {
      color: colors.placeholder,
    },
    walkingText: {
      fontSize: 12,
      color: colors.secondary,
    },
    spotTitle: {
      fontSize: 17,
      fontWeight: '800',
      color: colors.text,
      marginBottom: 2,
      letterSpacing: -0.3,
    },
    spotAddress: {
      fontSize: 12,
      color: colors.muted,
      marginBottom: 6,
    },
    priceActionRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    priceRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
    },
    priceMain: {
      fontSize: 18,
      fontWeight: '800',
      color: colors.text,
    },
    priceUnit: {
      fontSize: 13,
      color: colors.secondary,
    },
    detailsButton: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.brand,
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 10,
      gap: 4,
    },
    detailsButtonText: {
      fontSize: 13,
      fontWeight: '700',
      color: '#ffffff',
    },
    listOverlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: colors.background,
    },
    listContent: {
      padding: 16,
      gap: 12,
    },
    listCard: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
    },
    listCardHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 4,
    },
    listCardTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
      flex: 1,
    },
    listCardPrice: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.brand,
    },
    listCardAddress: {
      fontSize: 12,
      color: colors.muted,
      marginBottom: 8,
    },
    listCardTags: {
      flexDirection: 'row',
      gap: 6,
    },
    listTag: {
      backgroundColor: colors.mutedSurface,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
    },
    listTagText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.label,
    },
    emptyList: {
      alignItems: 'center',
      paddingVertical: 40,
    },
    emptyListTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 4,
    },
    emptyListSub: {
      fontSize: 13,
      color: colors.muted,
      textAlign: 'center',
    },
  });
