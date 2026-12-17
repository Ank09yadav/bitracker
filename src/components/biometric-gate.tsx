import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { AppButton } from '@/components/ui/app-button';
import { Spacing, Typography } from '@/constants/theme';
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
    if (!enabled || Platform.OS === 'web') return;
    const timer = setTimeout(() => {
      setUnlocked(false);
      authenticate();
    }, 0);
    return () => clearTimeout(timer);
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

  if (!enabled || Platform.OS === 'web' || unlocked) {
    return <>{children}</>;
  }

  return (
    <View style={[styles.lockContainer, { backgroundColor: theme.canvas }]}>
      <View style={[styles.lockIconBox, { backgroundColor: theme.primarySoft }]}>
        <Ionicons name="lock-closed" size={34} color={theme.primary} />
      </View>
      <Text style={[Typography.screenTitle, { color: theme.textPrimary, fontSize: 22 }]}>
        Bitracker Locked
      </Text>
      <Text
        style={[
          Typography.body,
          { color: theme.textSecondary, textAlign: 'center', maxWidth: 270, marginTop: 6 },
        ]}
      >
        Your habits stay 100% private on this device. Unlock to continue.
      </Text>
      <View style={{ width: 200, marginTop: Spacing.lg }}>
        <AppButton label="Unlock App" onPress={authenticate} variant="primary" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  lockContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.lg,
  },
  lockIconBox: {
    width: 78,
    height: 78,
    borderRadius: 26,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.base,
  },
});
