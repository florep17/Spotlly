import React, { Component, ErrorInfo, ReactNode } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { logger } from '../utils/logger';

interface ErrorBoundaryProps {
  children: ReactNode;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

/**
 * Globalny Error Boundary dla aplikacji Spotly.
 * Przechwytuje nieobsłużone wyjątki renderowania i udostępnia mechanizm odtwarzania po awarii.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: null,
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Wystąpił nieoczekiwany błąd aplikacji.',
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    logger.error('RECOVERY', 'Przechwycono nieobsłużony błąd UI w ErrorBoundary', {
      message: error.message,
      componentStack: errorInfo.componentStack,
    });
  }

  handleRecover = () => {
    logger.info('RECOVERY', 'Użytkownik uruchomił odtwarzanie po błędzie UI');
    this.setState({ hasError: false, errorMessage: null });
    this.props.onReset?.();
  };

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.container}>
          <View style={styles.card}>
            <View style={styles.iconCircle}>
              <Feather name="alert-triangle" size={32} color="#dc2626" />
            </View>
            <Text style={styles.title}>Coś poszło nie tak</Text>
            <Text style={styles.description}>
              Aplikacja napotkała nieoczekiwany problem. Możesz bezpiecznie przywrócić poprzedni stan.
            </Text>
            {this.state.errorMessage && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText} numberOfLines={3}>
                  {this.state.errorMessage}
                </Text>
              </View>
            )}
            <TouchableOpacity style={styles.button} onPress={this.handleRecover} activeOpacity={0.8}>
              <Feather name="refresh-cw" size={16} color="#ffffff" style={{ marginRight: 8 }} />
              <Text style={styles.buttonText}>Odtwórz aplikację</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f3f4f6',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 6,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#fee2e2',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 8,
    textAlign: 'center',
  },
  description: {
    fontSize: 14,
    color: '#4b5563',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 16,
  },
  errorBox: {
    width: '100%',
    backgroundColor: '#fef2f2',
    borderRadius: 12,
    padding: 12,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  errorText: {
    fontSize: 12,
    color: '#991b1b',
    fontWeight: '500',
  },
  button: {
    width: '100%',
    backgroundColor: '#1b5e3a',
    borderRadius: 14,
    height: 48,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
});
