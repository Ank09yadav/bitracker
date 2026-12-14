import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

interface BiometricGateProps {
  enabled: boolean;
  children: React.ReactNode;
}

export function BiometricGate({ enabled, children }: BiometricGateProps) {
  const theme = useTheme();
  const [unlocked, setUnlocked] = useState(!enabled || Platform.OS === 'web');

  const authenticate = useCallback(async () => {
    if (!enabled || Platform.OS === 'web') {
      setUnlocked(true);
      return;
    }

    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const LocalAuth = require('expo-local-authentication');
      const hasHardware = await LocalAuth.hasHardwareAsync();
      const enrolled = await LocalAuth.isEnrolledAsync();
      if (!hasHardware || !enrolled) {
        setUnlocked(true);
        return;
      }
      const res = await LocalAuth.authenticateAsync({
        promptMessage: 'Unlock Bitracker',
        fallbackLabel: 'Use Device Passcode',
      });
      if (res.success) {
        setUnlocked(true);
      }
    } catch {
      // If expo-local-authentication isn't available in runtime, don't trap the user
      setUnlocked(true);
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setUnlocked(true);
      return;
    }
    setUnlocked(false);
    authenticate();
  }, [enabled, authenticate]);

  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background') {
        setUnlocked(false);
      } else if (nextState === 'active' && !unlocked) {
        authenticate();
      }
    });
    return () => sub.remove();
  }, [enabled, unlocked, authenticate]);

  if (!enabled || unlocked) {
    return <>{children}</>;
  }

  return (
    <ThemedView style={styles.lockContainer}>
      <View style={[styles.lockIconBox, { backgroundColor: theme.backgroundElement }]}>
        <Ionicons name="lock-closed" size={36} color="#10b981" />
      </View>
      <ThemedText type="subtitle" style={styles.lockTitle}>
        Bitracker Locked
      </ThemedText>
      <ThemedText themeColor="textSecondary" style={styles.lockSubtitle}>
        Your habits stay 100% private on this device. Unlock to continue.
      </ThemedText>
      <TouchableOpacity
        onPress={authenticate}
        style={[styles.unlockBtn, { backgroundColor: theme.text }]}
      >
        <ThemedText style={[styles.unlockBtnText, { color: theme.background }]}>
          Unlock App
        </ThemedText>
      </TouchableOpacity>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  lockContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.four,
  },
  lockIconBox: {
    width: 80,
    height: 80,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.three,
  },
  lockTitle: {
    fontWeight: '800',
    fontSize: 22,
    marginBottom: Spacing.one,
  },
  lockSubtitle: {
    textAlign: 'center',
    fontSize: 14,
    maxWidth: 260,
    marginBottom: Spacing.four,
  },
  unlockBtn: {
    paddingHorizontal: Spacing.five,
    paddingVertical: Spacing.three,
    borderRadius: 16,
  },
  unlockBtnText: {
    fontWeight: '700',
    fontSize: 15,
  },
});
