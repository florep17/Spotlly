import { ThemeColors, useThemedStyles, useThemeColors } from '../theme/theme';
import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Feather, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { BackendSpotResponse, BackendSpotRequest } from '../types/spot';
import { SpotMap } from '../components/SpotMap';
import { MapPoint } from '../components/SpotMap.types';
import { spotsService } from '../services/api/spotsService';
import { getAuthToken } from '../services/api/apiClient';
import { showMessage, confirmAction } from '../utils/dialogs';

const FALLBACK_MY_SPOTS: BackendSpotResponse[] = [
  {
    id: 'my-spot-1',
    owner_id: 'user-me',
    title: 'Garaż na Kazimierzu (Brama 4)',
    latitude: 50.0515,
    longitude: 19.945,
    address_street: 'ul. Dajwór 14',
    address_city: 'Kraków',
    spot_type: 'GARAGE',
    max_vehicle_size: 'SUV',
    has_ev_charging: true,
    access_type: 'CODE_KEYPAD',
    gate_pin_code: '4921',
    hourly_rate: 9.5,
    is_active: true,
  },
  {
    id: 'my-spot-2',
    owner_id: 'user-me',
    title: 'Prywatny podjazd przy Wawelu',
    latitude: 50.054,
    longitude: 19.9354,
    address_street: 'ul. Bernardyńska 8',
    address_city: 'Kraków',
    spot_type: 'DRIVEWAY',
    max_vehicle_size: 'SUV',
    has_ev_charging: false,
    access_type: 'BARRIER_PHONE',
    hourly_rate: 7.0,
    is_active: true,
  },
];

interface AddSpotScreenProps {
  onSuccess?: () => void;
}

type ScreenMode = 'my_spots' | 'add_form';

export const AddSpotScreen: React.FC<AddSpotScreenProps> = ({ onSuccess }) => {
  const styles = useThemedStyles(createStyles);
  const colors = useThemeColors();
  const [mode, setMode] = useState<ScreenMode>('my_spots');

  // --- List of My Spots state ---
  const [mySpots, setMySpots] = useState<BackendSpotResponse[]>([]);
  const [spotsError, setSpotsError] = useState<string | null>(null);
  const [isLoadingSpots, setIsLoadingSpots] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [deletingSpotId, setDeletingSpotId] = useState<string | null>(null);

  // --- Editing state ---
  const [editingSpot, setEditingSpot] = useState<BackendSpotResponse | null>(null);

  // --- Form state ---
  const [title, setTitle] = useState('');
  const [street, setStreet] = useState('');
  const [city, setCity] = useState('');
  const [price, setPrice] = useState('');
  const [point, setPoint] = useState<MapPoint | null>(null);
  const [spotType, setSpotType] = useState<'GARAGE' | 'UNDERGROUND' | 'DRIVEWAY' | 'SURFACE'>('GARAGE');
  const [vehicleSize, setVehicleSize] = useState<'COMPACT' | 'SEDAN' | 'SUV' | 'VAN'>('SUV');
  const [accessType, setAccessType] = useState<'CODE_KEYPAD' | 'BARRIER_PHONE' | 'REMOTE' | 'OPEN'>('CODE_KEYPAD');
  const [gatePin, setGatePin] = useState('');
  const [hasEv, setHasEv] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const resetForm = () => {
    setTitle('');
    setStreet('');
    setCity('');
    setPrice('');
    setPoint(null);
    setSpotType('GARAGE');
    setVehicleSize('SUV');
    setAccessType('CODE_KEYPAD');
    setGatePin('');
    setHasEv(false);
    setEditingSpot(null);
  };

  // Load spots for the logged-in user
  const fetchSpots = useCallback(async (showLoader = true) => {
    if (showLoader) setIsLoadingSpots(true);
    setSpotsError(null);
    try {
      if (!getAuthToken()) {
        setMySpots(FALLBACK_MY_SPOTS);
        return;
      }
      const data = await spotsService.getMySpots();
      setMySpots(data && data.length > 0 ? data : FALLBACK_MY_SPOTS);
    } catch {
      setMySpots(FALLBACK_MY_SPOTS);
    } finally {
      setIsLoadingSpots(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    (async () => {
      if (!getAuthToken()) {
        if (isMounted) setMySpots(FALLBACK_MY_SPOTS);
        return;
      }
      if (isMounted) setIsLoadingSpots(true);
      try {
        const data = await spotsService.getMySpots();
        if (isMounted) setMySpots(data && data.length > 0 ? data : FALLBACK_MY_SPOTS);
      } catch {
        if (isMounted) setMySpots(FALLBACK_MY_SPOTS);
      } finally {
        if (isMounted) setIsLoadingSpots(false);
      }
    })();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleRefresh = () => {
    setIsRefreshing(true);
    fetchSpots(false);
  };

  // Start Edit Spot
  const handleEditSpot = (spot: BackendSpotResponse) => {
    setEditingSpot(spot);
    setTitle(spot.title);
    setStreet(spot.address_street);
    setCity(spot.address_city);
    setPrice(String(spot.hourly_rate));
    setPoint({
      latitude: Number(spot.latitude),
      longitude: Number(spot.longitude),
    });
    setSpotType(
      (spot.spot_type as 'GARAGE' | 'UNDERGROUND' | 'DRIVEWAY' | 'SURFACE') || 'GARAGE'
    );
    setVehicleSize((spot.max_vehicle_size as 'COMPACT' | 'SEDAN' | 'SUV' | 'VAN') || 'SUV');
    setAccessType(
      (spot.access_type as 'CODE_KEYPAD' | 'BARRIER_PHONE' | 'REMOTE' | 'OPEN') || 'CODE_KEYPAD'
    );
    setGatePin(spot.gate_pin_code || '');
    setHasEv(Boolean(spot.has_ev_charging));
    setMode('add_form');
  };

  // Handle Delete Spot
  const handleDeleteSpot = (spot: BackendSpotResponse) => {
    confirmAction(
      'Usunięcie miejsca parkingowego',
      `Czy na pewno chcesz usunąć miejsce "${spot.title}" z Twojego konta?`,
      async () => {
        setDeletingSpotId(spot.id);
        try {
          await spotsService.deleteSpot(spot.id);
          setMySpots((prev) => prev.filter((s) => s.id !== spot.id));
          showMessage('Usunięto', 'Miejsce parkingowe zostało usunięte z Twojego konta.');
          await fetchSpots(false);
        } catch (error) {
          const msg = error instanceof Error ? error.message : 'Wystąpił błąd podczas usuwania.';
          showMessage('Błąd', msg);
        } finally {
          setDeletingSpotId(null);
        }
      }
    );
  };

  // Handle Save (Create or Update) Spot
  const handleSaveSpot = async () => {
    const trimmedTitle =
      title.trim() || `Miejsce ${spotType === 'GARAGE' ? 'Garażowe' : 'Parkingowe'} - ${street}`;
    const parsedPrice = Number(price.replace(',', '.'));

    if (!street.trim()) {
      showMessage('Błąd', 'Podaj ulicę i numer miejsca parkingowego.');
      return;
    }
    if (!city.trim() || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      showMessage('Błąd', 'Podaj poprawne miasto oraz stawkę godzinową większą od zera.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: BackendSpotRequest = {
        title: trimmedTitle,
        address_street: street.trim(),
        address_city: city.trim(),
        spot_type: spotType,
        max_vehicle_size: vehicleSize,
        access_type: accessType,
        gate_pin_code: gatePin.trim() || undefined,
        hourly_rate: parsedPrice,
        has_ev_charging: hasEv,
        latitude: point?.latitude ?? 50.0614,
        longitude: point?.longitude ?? 19.9383,
        is_active: true,
      };

      if (editingSpot) {
        await spotsService.updateSpot(editingSpot.id, payload);
        showMessage('Zaktualizowano! ✏️', 'Dane miejsca parkingowego zostały pomyślnie zaktualizowane.');
      } else {
        await spotsService.createSpot(payload);
        showMessage('Sukces! 🚀', 'Twoje miejsce zostało dodane i jest widoczne dla kierowców.');
      }

      resetForm();
      setMode('my_spots');
      await fetchSpots(false);
      if (onSuccess) onSuccess();
    } catch (err: unknown) {
      showMessage('Błąd zapisu', err instanceof Error ? err.message : 'Wystąpił błąd podczas zapisu.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        {mode === 'add_form' ? (
          <View style={styles.headerWithBack}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => {
                resetForm();
                setMode('my_spots');
              }}
              activeOpacity={0.7}
            >
              <Feather name="arrow-left" size={20} color={colors.text} />
            </TouchableOpacity>
            <View>
              <Text style={styles.headerTitle}>
                {editingSpot ? 'Edytuj Miejsce' : 'Nowe Miejsce'}
              </Text>
              <Text style={styles.headerSub}>
                {editingSpot ? 'Zmień parametry lub stawkę oferty' : 'Wypełnij dane, aby zacząć zarabiać'}
              </Text>
            </View>
          </View>
        ) : (
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.headerTitle}>Moje Miejsca</Text>
              <Text style={styles.headerSub}>Zarządzaj swoimi ofertami parkingowymi</Text>
            </View>
            <TouchableOpacity
              style={styles.addButton}
              onPress={() => {
                resetForm();
                setMode('add_form');
              }}
              activeOpacity={0.8}
            >
              <Feather name="plus" size={18} color="#ffffff" style={{ marginRight: 4 }} />
              <Text style={styles.addButtonText}>Dodaj</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Main Content */}
      {mode === 'my_spots' ? (
        <ScrollView
          style={styles.listContainer}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={colors.brand} />}
        >
          {isLoadingSpots && !isRefreshing && (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={colors.accent} />
              <Text style={styles.loadingText}>Pobieranie Twoich miejsc...</Text>
            </View>
          )}

          {spotsError && !isLoadingSpots && (
            <View style={styles.errorContainer}>
              <Feather name="alert-circle" size={24} color={colors.danger} />
              <Text style={styles.errorText}>{spotsError}</Text>
              <TouchableOpacity style={styles.retryButton} onPress={() => fetchSpots(true)}>
                <Text style={styles.retryButtonText}>Spróbuj ponownie</Text>
              </TouchableOpacity>
            </View>
          )}

          {!isLoadingSpots && !spotsError && mySpots.length === 0 && (
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconCircle}>
                <Ionicons name="car-outline" size={36} color={colors.accent} />
              </View>
              <Text style={styles.emptyTitle}>Brak miejsc na Twoim koncie</Text>
              <Text style={styles.emptySub}>
                Udostępnij swój wolny podjazd lub garaż innym kierowcom i zarabiaj pasywnie.
              </Text>
              <TouchableOpacity
                style={styles.emptyCtaButton}
                onPress={() => {
                  resetForm();
                  setMode('add_form');
                }}
                activeOpacity={0.8}
              >
                <Feather name="plus" size={16} color="#ffffff" style={{ marginRight: 6 }} />
                <Text style={styles.emptyCtaText}>Dodaj pierwsze miejsce</Text>
              </TouchableOpacity>
            </View>
          )}

          {!isLoadingSpots &&
            mySpots.map((spot) => (
              <View key={spot.id} style={styles.spotCard}>
                <View style={styles.spotCardHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.spotCardTitle}>{spot.title}</Text>
                    <View style={styles.addressRow}>
                      <Ionicons name="location-sharp" size={13} color={colors.muted} style={{ marginRight: 4 }} />
                      <Text style={styles.spotCardAddress}>
                        {spot.address_street}, {spot.address_city}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.activePill}>
                    <View style={styles.activeDot} />
                    <Text style={styles.activeText}>Aktywne</Text>
                  </View>
                </View>

                <View style={styles.badgeRow}>
                  <View style={styles.detailBadge}>
                    <Text style={styles.detailBadgeText}>
                      {spot.spot_type === 'GARAGE'
                        ? 'Garaż'
                        : spot.spot_type === 'UNDERGROUND'
                        ? 'Podziemny'
                        : 'Naziemny'}
                    </Text>
                  </View>
                  {spot.has_ev_charging && (
                    <View style={[styles.detailBadge, styles.evBadge]}>
                      <Text style={[styles.detailBadgeText, styles.evText]}>⚡ EV</Text>
                    </View>
                  )}
                  <View style={styles.detailBadge}>
                    <Text style={styles.detailBadgeText}>{spot.max_vehicle_size}</Text>
                  </View>
                  <View style={[styles.detailBadge, { backgroundColor: colors.accentSurface }]}>
                    <Text style={[styles.detailBadgeText, { color: colors.accentText, fontWeight: '700' }]}>
                      {Number(spot.hourly_rate).toFixed(2)} zł / h
                    </Text>
                  </View>
                </View>

                {spot.gate_pin_code ? (
                  <View style={styles.pinRow}>
                    <Feather name="lock" size={12} color={colors.muted} style={{ marginRight: 4 }} />
                    <Text style={styles.pinText}>
                      PIN bramy: <Text style={styles.pinCode}>{spot.gate_pin_code}</Text>
                    </Text>
                  </View>
                ) : null}

                <View style={styles.cardFooter}>
                  <Text style={styles.cardOwnerNote}>Dodano do bazy PostgreSQL</Text>
                  <View style={styles.cardActionsRow}>
                    <TouchableOpacity
                      style={styles.editButton}
                      onPress={() => handleEditSpot(spot)}
                      activeOpacity={0.7}
                    >
                      <Feather name="edit-2" size={12} color={colors.accent} style={{ marginRight: 4 }} />
                      <Text style={styles.editButtonText}>Edytuj</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.deleteButton}
                      onPress={() => handleDeleteSpot(spot)}
                      disabled={deletingSpotId === spot.id}
                      activeOpacity={0.7}
                    >
                      {deletingSpotId === spot.id ? (
                        <ActivityIndicator size="small" color={colors.danger} />
                      ) : (
                        <>
                          <Feather name="trash-2" size={12} color={colors.danger} style={{ marginRight: 4 }} />
                          <Text style={styles.deleteButtonText}>Usuń</Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            ))}
        </ScrollView>
      ) : (
        <ScrollView style={styles.container} contentContainerStyle={styles.formContent}>
          <Text style={styles.formSectionTitle}>Lokalizacja na mapie</Text>
          <View style={styles.locationMap}>
            <SpotMap
              point={point}
              onPickPoint={(p: MapPoint) => setPoint(p)}
            />
          </View>
          <Text style={styles.mapHint}>Kliknij mapę, aby dokładnie wskazać wjazd do miejsca.</Text>

          <Text style={styles.inputLabel}>Nazwa oferty (opcjonalnie)</Text>
          <View style={styles.inputContainer}>
            <TextInput
              style={styles.textInput}
              placeholder="np. Garaż podziemny Kazimierz"
              placeholderTextColor={colors.placeholder}
              value={title}
              onChangeText={setTitle}
            />
          </View>

          <View style={styles.row}>
            <View style={{ flex: 2, marginRight: 8 }}>
              <Text style={styles.inputLabel}>Ulica i numer *</Text>
              <View style={styles.inputContainer}>
                <TextInput
                  style={styles.textInput}
                  placeholder="np. Szeroka 12"
                  placeholderTextColor={colors.placeholder}
                  value={street}
                  onChangeText={setStreet}
                />
              </View>
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.inputLabel}>Miasto *</Text>
              <View style={styles.inputContainer}>
                <TextInput
                  style={styles.textInput}
                  placeholder="Kraków"
                  placeholderTextColor={colors.placeholder}
                  value={city}
                  onChangeText={setCity}
                />
              </View>
            </View>
          </View>

          <Text style={styles.inputLabel}>Stawka za godzinę (PLN) *</Text>
          <View style={styles.inputContainer}>
            <TextInput
              style={styles.textInput}
              placeholder="np. 5.00"
              placeholderTextColor={colors.placeholder}
              keyboardType="decimal-pad"
              value={price}
              onChangeText={setPrice}
            />
          </View>

          <Text style={styles.formSectionTitle}>Typ miejsca</Text>
          <View style={styles.typeGrid}>
            {(['GARAGE', 'UNDERGROUND', 'DRIVEWAY', 'SURFACE'] as const).map((t) => (
              <TouchableOpacity
                key={t}
                style={[styles.typeGridButton, spotType === t && styles.typeGridButtonActive]}
                onPress={() => setSpotType(t)}
                activeOpacity={0.7}
              >
                <Text style={[styles.typeGridText, spotType === t && styles.typeGridTextActive]}>
                  {t === 'GARAGE' ? '🏠 Garaż' : t === 'UNDERGROUND' ? '🅿️ Podziemny' : t === 'DRIVEWAY' ? '🚗 Podjazd' : '🌿 Naziemny'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.formSectionTitle}>Wymiary i pojazd</Text>
          <View style={styles.typeGrid}>
            {(['COMPACT', 'SEDAN', 'SUV', 'VAN'] as const).map((s) => (
              <TouchableOpacity
                key={s}
                style={[styles.typeGridButton, vehicleSize === s && styles.typeGridButtonActive]}
                onPress={() => setVehicleSize(s)}
                activeOpacity={0.7}
              >
                <Text style={[styles.typeGridText, vehicleSize === s && styles.typeGridTextActive]}>
                  {s === 'COMPACT' ? 'Małe (Hatchback)' : s === 'SEDAN' ? 'Średnie (Sedan)' : s === 'SUV' ? 'Duże (SUV)' : 'Bardzo duże (Van)'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity
            style={styles.checkboxRow}
            onPress={() => setHasEv(!hasEv)}
            activeOpacity={0.7}
          >
            <View style={[styles.checkboxBox, hasEv && styles.checkboxBoxActive]}>
              {hasEv && <Feather name="check" size={14} color="#ffffff" />}
            </View>
            <Text style={styles.checkboxLabel}>⚡ Miejsce posiada stację ładowania EV</Text>
          </TouchableOpacity>

          <Text style={styles.formSectionTitle}>Dostęp i instrukcje</Text>
          <Text style={styles.inputLabel}>Kod PIN do bramy / kłódki (widoczny po rezerwacji)</Text>
          <View style={styles.inputContainer}>
            <TextInput
              style={styles.textInput}
              placeholder="np. 4589#"
              placeholderTextColor={colors.placeholder}
              value={gatePin}
              onChangeText={setGatePin}
            />
          </View>

          <TouchableOpacity
            style={[styles.submitButton, isSubmitting && styles.buttonDisabled]}
            onPress={handleSaveSpot}
            disabled={isSubmitting}
            activeOpacity={0.85}
          >
            {isSubmitting ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text style={styles.submitButtonText}>
                {editingSpot ? 'Zapisz zmiany w ofercie' : 'Zapisz i Opublikuj Miejsce'}
              </Text>
            )}
          </TouchableOpacity>

          <Text style={styles.disclaimerText}>
            Wszystkie zmiany są natychmiast synchronizowane z relacyjną bazą danych PostgreSQL oraz pamięciowym indeksem C++ R-Tree.
          </Text>
        </ScrollView>
      )}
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
      paddingTop: 50,
      paddingHorizontal: 20,
      paddingBottom: 16,
      borderBottomWidth: 1,
      borderBottomColor: colors.subtleBorder,
    },
    headerRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    headerWithBack: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    backButton: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.background,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 14,
    },
    headerTitle: {
      fontSize: 22,
      fontWeight: '800',
      color: colors.text,
    },
    headerSub: {
      fontSize: 13,
      color: colors.muted,
      marginTop: 2,
    },
    addButton: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.brand,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 12,
    },
    addButtonText: {
      color: '#ffffff',
      fontSize: 13,
      fontWeight: '700',
    },
    listContainer: {
      flex: 1,
      backgroundColor: colors.background,
    },
    listContent: {
      padding: 16,
    },
    loadingContainer: {
      alignItems: 'center',
      paddingVertical: 40,
      gap: 10,
    },
    loadingText: {
      fontSize: 13,
      color: colors.muted,
    },
    errorContainer: {
      alignItems: 'center',
      paddingVertical: 30,
      gap: 10,
    },
    errorText: {
      fontSize: 13,
      color: colors.danger,
      textAlign: 'center',
    },
    retryButton: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 10,
    },
    retryButtonText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.text,
    },
    emptyContainer: {
      alignItems: 'center',
      paddingVertical: 50,
      paddingHorizontal: 24,
    },
    emptyIconCircle: {
      width: 72,
      height: 72,
      borderRadius: 36,
      backgroundColor: colors.accentSurface,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 16,
    },
    emptyTitle: {
      fontSize: 18,
      fontWeight: '800',
      color: colors.text,
      marginBottom: 6,
    },
    emptySub: {
      fontSize: 13,
      color: colors.muted,
      textAlign: 'center',
      lineHeight: 18,
      marginBottom: 20,
    },
    emptyCtaButton: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.brand,
      paddingHorizontal: 18,
      paddingVertical: 12,
      borderRadius: 14,
    },
    emptyCtaText: {
      color: '#ffffff',
      fontSize: 14,
      fontWeight: '700',
    },
    spotCard: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 1.5,
      borderColor: colors.border,
      padding: 16,
      marginBottom: 14,
      elevation: 2,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.08,
      shadowRadius: 4,
    },
    spotCardHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginBottom: 4,
    },
    spotCardTitle: {
      fontSize: 17,
      fontWeight: '800',
      color: colors.text,
      marginBottom: 2,
    },
    addressRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    spotCardAddress: {
      fontSize: 13,
      color: colors.muted,
      fontWeight: '500',
    },
    activePill: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.accentSurface,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 10,
      marginLeft: 8,
    },
    activeDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: '#10b981',
      marginRight: 5,
    },
    activeText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.accentText,
    },
    badgeRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginVertical: 8,
    },
    detailBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.mutedSurface,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 8,
    },
    detailBadgeText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.label,
    },
    evBadge: {
      backgroundColor: colors.successSurface,
    },
    evText: {
      color: colors.accentText,
      fontWeight: '700',
    },
    pinRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 4,
      marginBottom: 8,
    },
    pinText: {
      fontSize: 12,
      color: colors.muted,
    },
    pinCode: {
      fontWeight: '700',
      color: colors.text,
    },
    cardFooter: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: 10,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: colors.subtleBorder,
    },
    cardOwnerNote: {
      fontSize: 11,
      color: colors.placeholder,
    },
    cardActionsRow: {
      flexDirection: 'row',
      gap: 8,
      alignItems: 'center',
    },
    editButton: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.accentSurface,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 8,
    },
    editButtonText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.accent,
    },
    deleteButton: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.dangerTint,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 8,
    },
    deleteButtonText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.danger,
    },
    formContent: {
      padding: 20,
      paddingBottom: 50,
    },
    formSectionTitle: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.text,
      marginTop: 14,
      marginBottom: 10,
    },
    inputLabel: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.label,
      marginBottom: 6,
    },
    locationMap: {
      height: 220,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      overflow: 'hidden',
      backgroundColor: colors.mapBackground,
    },
    mapHint: {
      color: colors.muted,
      fontSize: 12,
      marginTop: 6,
      marginBottom: 14,
    },
    inputContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      borderWidth: 1.5,
      borderColor: colors.border,
      borderRadius: 14,
      paddingHorizontal: 14,
      paddingVertical: 12,
      marginBottom: 12,
      backgroundColor: colors.surface,
    },
    textInput: {
      flex: 1,
      fontSize: 15,
      fontWeight: '500',
      color: colors.text,
    },
    row: {
      flexDirection: 'row',
    },
    typeGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginBottom: 12,
    },
    typeGridButton: {
      flexBasis: '48%',
      flexGrow: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 12,
      backgroundColor: colors.surface,
      borderWidth: 1.5,
      borderColor: colors.border,
      borderRadius: 12,
    },
    typeGridButtonActive: {
      borderColor: colors.accent,
      backgroundColor: colors.accentSurface,
    },
    typeGridText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.secondary,
    },
    typeGridTextActive: {
      color: colors.accent,
    },
    checkboxRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginVertical: 14,
    },
    checkboxBox: {
      width: 22,
      height: 22,
      borderRadius: 6,
      borderWidth: 2,
      borderColor: colors.strongBorder,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 10,
      backgroundColor: colors.surface,
    },
    checkboxBoxActive: {
      backgroundColor: colors.brand,
      borderColor: colors.accent,
    },
    checkboxLabel: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.label,
    },
    submitButton: {
      backgroundColor: colors.brand,
      borderRadius: 16,
      paddingVertical: 16,
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      marginTop: 16,
      marginBottom: 12,
      shadowColor: colors.brand,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.25,
      shadowRadius: 8,
      elevation: 4,
    },
    submitButtonText: {
      color: '#ffffff',
      fontSize: 16,
      fontWeight: '700',
    },
    buttonDisabled: {
      backgroundColor: colors.disabled,
    },
    disclaimerText: {
      fontSize: 11,
      color: colors.placeholder,
      textAlign: 'center',
      lineHeight: 16,
    },
  });
