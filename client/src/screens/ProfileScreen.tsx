import { ThemeColors, useThemedStyles, useThemeColors } from '../theme/theme';
import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Modal,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { authService } from '../services/api/authService';
import { showMessage } from '../utils/dialogs';

interface ProfileScreenProps {
  userEmail?: string;
  userNickname?: string;
  onLogout?: () => void;
  onOpenSettings: () => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  userEmail,
  userNickname,
  onLogout,
  onOpenSettings,
}) => {
  const styles = useThemedStyles(createStyles);
  const colors = useThemeColors();

  const displayNick = userNickname || (userEmail ? userEmail.split('@')[0] : 'Użytkownik');
  const displayEmail = userEmail || '';
  const initial = (displayNick || displayEmail || 'U').charAt(0).toUpperCase();

  // Change password modal state
  const [modalVisible, setModalVisible] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const handleChangePassword = async () => {
    if (!currentPassword.trim() || !newPassword.trim()) {
      showMessage('Błąd', 'Podaj aktualne i nowe hasło.');
      return;
    }
    if (newPassword.length < 6) {
      showMessage('Błąd', 'Nowe hasło musi zawierać minimum 6 znaków.');
      return;
    }
    if (newPassword !== confirmPassword) {
      showMessage('Błąd', 'Nowe hasło i jego powtórzenie nie są identyczne.');
      return;
    }

    setIsChangingPassword(true);
    try {
      await authService.changePassword(currentPassword, newPassword);
      setModalVisible(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showMessage('Hasło zmienione 🎉', 'Twoje hasło do konta zostało pomyślnie zaktualizowane.');
    } catch (err) {
      showMessage('Błąd', err instanceof Error ? err.message : 'Nie udało się zmienić hasła.');
    } finally {
      setIsChangingPassword(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initial}</Text>
        </View>
        <Text style={styles.userNickname}>{displayNick}</Text>
        <Text style={styles.userEmail}>{displayEmail}</Text>
        <View style={styles.roleBadge}>
          <Text style={styles.roleText}>Kierowca & Gospodarz</Text>
        </View>
      </View>

      <View style={styles.menuSection}>
        <Text style={styles.sectionTitle}>Konto i bezpieczeństwo</Text>

        <TouchableOpacity
          accessibilityRole="button"
          style={styles.menuItem}
          onPress={() => setModalVisible(true)}
          activeOpacity={0.7}
        >
          <Feather name="lock" size={19} color={colors.accent} style={styles.menuIcon} />
          <View style={styles.menuTextContainer}>
            <Text style={styles.menuTitle}>Zmień hasło</Text>
            <Text style={styles.menuSub}>Zabezpiecz dostęp do Twojego konta</Text>
          </View>
          <Feather name="chevron-right" size={18} color={colors.muted} />
        </TouchableOpacity>

        <TouchableOpacity
          accessibilityRole="button"
          style={styles.menuItem}
          onPress={onOpenSettings}
          activeOpacity={0.7}
        >
          <Feather name="settings" size={19} color={colors.accent} style={styles.menuIcon} />
          <View style={styles.menuTextContainer}>
            <Text style={styles.menuTitle}>Ustawienia i wygląd</Text>
            <Text style={styles.menuSub}>Tryb ciemny i preferencje</Text>
          </View>
          <Feather name="chevron-right" size={18} color={colors.muted} />
        </TouchableOpacity>

        {onLogout && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Wyloguj się"
            style={[styles.menuItem, styles.logoutItem]}
            onPress={onLogout}
            activeOpacity={0.7}
          >
            <Feather name="log-out" size={19} color={colors.danger} style={styles.menuIcon} />
            <View style={styles.menuTextContainer}>
              <Text style={[styles.menuTitle, styles.logoutText]}>Wyloguj się</Text>
              <Text style={styles.menuSub}>Zakończ bieżącą sesję</Text>
            </View>
            <Feather name="chevron-right" size={18} color={colors.danger} />
          </TouchableOpacity>
        )}
      </View>

      {/* Change Password Modal */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Zmień hasło</Text>
              <TouchableOpacity
                onPress={() => setModalVisible(false)}
                style={{ padding: 4 }}
              >
                <Feather name="x" size={20} color={colors.muted} />
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Aktualne hasło *</Text>
            <View style={styles.modalInputBox}>
              <TextInput
                style={styles.modalTextInput}
                placeholder="Aktualne hasło"
                placeholderTextColor={colors.placeholder}
                secureTextEntry
                value={currentPassword}
                onChangeText={setCurrentPassword}
              />
            </View>

            <Text style={styles.inputLabel}>Nowe hasło (min. 6 znaków) *</Text>
            <View style={styles.modalInputBox}>
              <TextInput
                style={styles.modalTextInput}
                placeholder="Nowe hasło"
                placeholderTextColor={colors.placeholder}
                secureTextEntry
                value={newPassword}
                onChangeText={setNewPassword}
              />
            </View>

            <Text style={styles.inputLabel}>Powtórz nowe hasło *</Text>
            <View style={styles.modalInputBox}>
              <TextInput
                style={styles.modalTextInput}
                placeholder="Powtórz nowe hasło"
                placeholderTextColor={colors.placeholder}
                secureTextEntry
                value={confirmPassword}
                onChangeText={setConfirmPassword}
              />
            </View>

            <TouchableOpacity
              style={[styles.savePasswordBtn, isChangingPassword && styles.buttonDisabled]}
              onPress={handleChangePassword}
              disabled={isChangingPassword}
              activeOpacity={0.85}
            >
              {isChangingPassword ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.savePasswordBtnText}>Zapisz nowe hasło</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      paddingTop: 60,
      paddingBottom: 24,
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.subtleBorder,
    },
    avatar: {
      width: 68,
      height: 68,
      borderRadius: 34,
      backgroundColor: colors.brand,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 10,
      shadowColor: colors.brand,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.25,
      shadowRadius: 8,
      elevation: 4,
    },
    avatarText: {
      color: '#ffffff',
      fontSize: 26,
      fontWeight: '800',
    },
    userNickname: {
      fontSize: 20,
      fontWeight: '800',
      color: colors.text,
      marginBottom: 2,
    },
    userEmail: {
      fontSize: 13,
      color: colors.muted,
      marginBottom: 6,
    },
    roleBadge: {
      backgroundColor: colors.accentSurface,
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: 10,
      marginTop: 4,
    },
    roleText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.accentText,
    },
    menuSection: {
      marginTop: 22,
      paddingHorizontal: 16,
    },
    sectionTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.muted,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      marginBottom: 10,
      marginLeft: 4,
    },
    menuItem: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      padding: 14,
      borderRadius: 14,
      marginBottom: 10,
      borderWidth: 1,
      borderColor: colors.border,
    },
    logoutItem: {
      marginTop: 14,
      borderColor: colors.dangerTint,
      backgroundColor: colors.dangerSurface,
    },
    logoutText: {
      color: colors.danger,
    },
    menuIcon: {
      marginRight: 12,
      width: 22,
      textAlign: 'center',
    },
    menuTextContainer: {
      flex: 1,
    },
    menuTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.text,
    },
    menuSub: {
      fontSize: 12,
      color: colors.muted,
      marginTop: 2,
    },
    modalBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.5)',
      justifyContent: 'center',
      alignItems: 'center',
      padding: 20,
    },
    modalCard: {
      width: '100%',
      maxWidth: 400,
      backgroundColor: colors.surface,
      borderRadius: 20,
      padding: 20,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.25,
      shadowRadius: 16,
      elevation: 10,
    },
    modalHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 18,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: '800',
      color: colors.text,
    },
    inputLabel: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.label,
      marginBottom: 6,
    },
    modalInputBox: {
      backgroundColor: colors.background,
      borderWidth: 1.5,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
      marginBottom: 14,
    },
    modalTextInput: {
      fontSize: 14,
      color: colors.text,
    },
    savePasswordBtn: {
      backgroundColor: colors.brand,
      borderRadius: 14,
      paddingVertical: 14,
      alignItems: 'center',
      marginTop: 8,
    },
    savePasswordBtnText: {
      color: '#ffffff',
      fontSize: 15,
      fontWeight: '700',
    },
    buttonDisabled: {
      backgroundColor: colors.disabled,
    },
  });
