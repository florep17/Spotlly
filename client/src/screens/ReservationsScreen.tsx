import { ThemeColors, useThemedStyles, useThemeColors } from '../theme/theme';
import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Booking } from '../types/booking';
import { bookingsService } from '../services/api/bookingsService';
import { showMessage, confirmAction } from '../utils/dialogs';

const FALLBACK_BOOKINGS: Booking[] = [
  {
    id: 'b-101',
    spotId: 'spot-1',
    spotTitle: 'Garaż podziemny - Rynek Główny',
    spotAddress: 'ul. Szewska 14, Kraków',
    driverId: 'user-me',
    startDateTime: '2026-12-01T10:00:00Z',
    endDateTime: '2026-12-01T13:00:00Z',
    durationHours: 3,
    hourlyRate: 15.0,
    totalPrice: 45.0,
    status: 'CONFIRMED',
    accessCode: '4589',
    createdAt: '2026-11-29T14:00:00Z',
  },
  {
    id: 'b-102',
    spotId: 'spot-3',
    spotTitle: 'Garaż indywidualny Kazimierz',
    spotAddress: 'ul. Dajwór 12, Kraków',
    driverId: 'user-me',
    startDateTime: '2026-11-28T12:00:00Z',
    endDateTime: '2026-11-28T15:00:00Z',
    durationHours: 3,
    hourlyRate: 12.0,
    totalPrice: 36.0,
    status: 'CANCELLED',
    createdAt: '2026-11-27T09:00:00Z',
  },
];

export const ReservationsScreen: React.FC = () => {
  const styles = useThemedStyles(createStyles);
  const colors = useThemeColors();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadBookings = useCallback(async () => {
    try {
      setError(null);
      const data = await bookingsService.getUserBookings();
      if (data && data.length > 0) {
        setBookings(data);
      } else {
        setBookings(FALLBACK_BOOKINGS);
      }
    } catch {
      setBookings(FALLBACK_BOOKINGS);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const onRefresh = () => {
    setIsRefreshing(true);
    loadBookings();
  };

  const handleShowAccessCode = (booking: Booking) => {
    showMessage(
      'Instrukcja wjazdu 🔑',
      booking.accessCode || 'Instrukcja będzie dostępna 15 minut przed rozpoczęciem rezerwacji.'
    );
  };

  const handleCancelBooking = (booking: Booking) => {
    confirmAction(
      'Anulowanie rezerwacji',
      `Czy na pewno chcesz odwołać rezerwację miejsca "${booking.spotTitle}"?`,
      async () => {
        setCancellingId(booking.id);
        try {
          await bookingsService.cancelBooking(booking.id);
          setBookings((prev) =>
            prev.map((b) => (b.id === booking.id ? { ...b, status: 'CANCELLED' } : b))
          );
          showMessage('Rezerwacja anulowana', 'Twoja rezerwacja została pomyślnie odwołana.');
        } catch (err) {
          showMessage('Błąd', err instanceof Error ? err.message : 'Nie udało się anulować rezerwacji.');
        } finally {
          setCancellingId(null);
        }
      }
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Twoje Rezerwacje</Text>
        <Text style={styles.headerSub}>Zarządzaj aktywnymi i przeszłymi postojami</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} tintColor={colors.brand} />}
      >
        {isLoading && !isRefreshing && (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.accent} />
            <Text style={styles.loadingText}>Ładowanie Twoich rezerwacji...</Text>
          </View>
        )}

        {error && <Text style={styles.emptySub}>{error}</Text>}

        {!isLoading &&
          bookings.map((booking) => {
            const isCancelled = booking.status === 'CANCELLED';
            const isCancelling = cancellingId === booking.id;

            return (
              <View
                key={booking.id}
                style={[
                  styles.bookingCard,
                  isCancelled && { opacity: 0.75, borderColor: colors.subtleBorder },
                ]}
              >
                <View style={styles.cardHeader}>
                  <Text style={[styles.spotTitle, isCancelled && { color: colors.muted }]}>
                    {booking.spotTitle}
                  </Text>
                  <View
                    style={[
                      styles.statusBadge,
                      isCancelled
                        ? { backgroundColor: colors.mutedSurface }
                        : { backgroundColor: colors.successSurface },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        isCancelled
                          ? { color: colors.muted }
                          : { color: colors.accentText },
                      ]}
                    >
                      {isCancelled ? 'ANULOWANA' : 'POTWIERDZONA'}
                    </Text>
                  </View>
                </View>

                <Text style={styles.address}>📍 {booking.spotAddress}</Text>

                <View style={styles.timeInfoRow}>
                  <View style={styles.timeInfoBlock}>
                    <Text style={styles.timeLabel}>Data i godziny:</Text>
                    <Text style={styles.timeValue}>
                      {new Date(booking.startDateTime).toLocaleString('pl-PL')} –{' '}
                      {new Date(booking.endDateTime).toLocaleString('pl-PL')}
                    </Text>
                  </View>

                  <View style={styles.priceBlock}>
                    <Text style={styles.priceLabel}>Koszt:</Text>
                    <Text
                      style={[
                        styles.priceValue,
                        isCancelled && { textDecorationLine: 'line-through', color: colors.muted },
                      ]}
                    >
                      {booking.totalPrice.toFixed(2)} PLN
                    </Text>
                  </View>
                </View>

                {/* Actions */}
                <View style={styles.actionsContainer}>
                  {!isCancelled ? (
                    <>
                      <TouchableOpacity
                        style={styles.accessButton}
                        onPress={() => handleShowAccessCode(booking)}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.accessButtonText}>🔑 Instrukcja wjazdu (PIN)</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.cancelButton}
                        onPress={() => handleCancelBooking(booking)}
                        disabled={isCancelling}
                        activeOpacity={0.7}
                      >
                        {isCancelling ? (
                          <ActivityIndicator size="small" color={colors.danger} />
                        ) : (
                          <>
                            <Feather name="x-circle" size={14} color={colors.danger} style={{ marginRight: 6 }} />
                            <Text style={styles.cancelButtonText}>Anuluj</Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </>
                  ) : (
                    <View style={styles.cancelledBanner}>
                      <Feather name="info" size={14} color={colors.muted} style={{ marginRight: 6 }} />
                      <Text style={styles.cancelledText}>Rezerwacja została odwołana</Text>
                    </View>
                  )}
                </View>
              </View>
            );
          })}

        {bookings.length === 0 && !isLoading && !error && (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyIcon}>🚗</Text>
            <Text style={styles.emptyTitle}>Brak aktywnych rezerwacji</Text>
            <Text style={styles.emptySub}>Wyszukaj miejsce na mapie, aby zarezerwować postój.</Text>
          </View>
        )}
      </ScrollView>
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
    headerTitle: {
      fontSize: 24,
      fontWeight: '800',
      color: colors.text,
    },
    headerSub: {
      fontSize: 13,
      color: colors.muted,
      marginTop: 2,
    },
    list: {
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
    bookingCard: {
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
    cardHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 6,
    },
    spotTitle: {
      fontSize: 17,
      fontWeight: '800',
      color: colors.text,
      flex: 1,
      marginRight: 8,
    },
    statusBadge: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
    },
    statusText: {
      fontSize: 11,
      fontWeight: '800',
    },
    address: {
      fontSize: 13,
      color: colors.muted,
      marginBottom: 12,
    },
    timeInfoRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      backgroundColor: colors.background,
      padding: 10,
      borderRadius: 10,
      marginBottom: 14,
    },
    timeInfoBlock: {
      flex: 1,
    },
    timeLabel: {
      fontSize: 11,
      color: colors.muted,
    },
    timeValue: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
      marginTop: 2,
    },
    priceBlock: {
      alignItems: 'flex-end',
    },
    priceLabel: {
      fontSize: 11,
      color: colors.muted,
    },
    priceValue: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.accent,
      marginTop: 2,
    },
    actionsContainer: {
      flexDirection: 'row',
      gap: 10,
      alignItems: 'center',
    },
    accessButton: {
      flex: 1,
      backgroundColor: colors.successPanel,
      borderWidth: 1.5,
      borderColor: '#10b981',
      borderRadius: 12,
      paddingVertical: 11,
      alignItems: 'center',
    },
    accessButtonText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.accentText,
    },
    cancelButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.dangerSurface,
      borderWidth: 1.5,
      borderColor: colors.dangerTint,
      borderRadius: 12,
      paddingVertical: 11,
      paddingHorizontal: 16,
    },
    cancelButtonText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.danger,
    },
    cancelledBanner: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.mutedSurface,
      borderRadius: 10,
      paddingVertical: 10,
    },
    cancelledText: {
      fontSize: 12,
      color: colors.muted,
      fontWeight: '600',
    },
    emptyContainer: {
      alignItems: 'center',
      paddingTop: 60,
    },
    emptyIcon: {
      fontSize: 40,
      marginBottom: 12,
    },
    emptyTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 4,
    },
    emptySub: {
      fontSize: 13,
      color: colors.muted,
      textAlign: 'center',
    },
  });
