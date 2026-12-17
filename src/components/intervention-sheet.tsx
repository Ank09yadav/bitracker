import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { AppBottomSheet } from '@/components/ui/app-bottom-sheet';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { InterventionRule, Salutation } from '@/types/habit';
import { formatPersonalAddressing } from '@/services/notifications';
import { triggerWarningHaptic } from '@/utils/haptics';

interface InterventionSheetProps {
  visible: boolean;
  rule: InterventionRule | null;
  salutation?: Salutation;
  userName?: string;
  hapticsEnabled?: boolean;
  safeActionLabel?: string;
  overrideActionLabel?: string;
  onSelectAlternative?: (alternative: string) => void;
  onKeepSafe: () => void;
  onConfirmOverride: () => void;
}

export function InterventionSheet({
  visible,
  rule,
  salutation,
  userName,
  hapticsEnabled = true,
  safeActionLabel = 'Keep Shield On',
  overrideActionLabel = 'Continue Anyway',
  onSelectAlternative,
  onKeepSafe,
  onConfirmOverride,
}: InterventionSheetProps) {
  const theme = useTheme();
  const [secondsRemaining, setSecondsRemaining] = useState(0);

  useEffect(() => {
    if (!visible || !rule) return;
    triggerWarningHaptic(hapticsEnabled).catch(() => {});
    const wait = Math.max(0, rule.requireHoldSeconds || 0);
    const initTimer = setTimeout(() => {
      setSecondsRemaining(wait);
    }, 0);
    if (wait === 0) return () => clearTimeout(initTimer);

    const timer = setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      clearTimeout(initTimer);
      clearInterval(timer);
    };
  }, [visible, rule, hapticsEnabled]);

  if (!rule) return null;

  const who = formatPersonalAddressing(salutation, userName);
  const overrideDisabled = secondsRemaining > 0;

  return (
    <AppBottomSheet
      visible={visible}
      onClose={onKeepSafe}
      title={rule.title}
      subtitle={`Gentle reminder for ${who}`}
      dismissOnBackdrop={false}
      headerLeft={
        <View style={[styles.badgeIcon, { backgroundColor: theme.detoxSoft }]}>
          <Ionicons name="shield-checkmark" size={18} color={theme.detox} />
        </View>
      }
      footer={
        <View style={styles.footerBtns}>
          <AppButton
            label={safeActionLabel}
            onPress={onKeepSafe}
            variant="primary"
            accentColor={theme.primary}
          />
          <AppButton
            label={
              overrideDisabled
                ? `${overrideActionLabel} (${secondsRemaining}s)`
                : overrideActionLabel
            }
            onPress={onConfirmOverride}
            variant="secondary"
            disabled={overrideDisabled}
          />
        </View>
      }
    >
      <View style={styles.body}>
        <AppCard subtle style={styles.msgCard}>
          <Text style={[Typography.body, { color: theme.textPrimary, fontWeight: '600' }]}>
            Hey {who},
          </Text>
          <Text style={[Typography.body, { color: theme.textSecondary, marginTop: 6 }]}>
            {rule.message}
          </Text>
        </AppCard>

        {rule.alternatives.length > 0 && (
          <View style={styles.altsWrap}>
            <Text style={[Typography.meta, { color: theme.textPrimary }]}>
              Try one of these instead
            </Text>
            {rule.alternatives.map((alt, idx) => (
              <TouchableOpacity
                key={`${alt}-${idx}`}
                activeOpacity={0.75}
                onPress={() => {
                  onSelectAlternative?.(alt);
                  onKeepSafe();
                }}
                style={[
                  styles.altRow,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                  },
                ]}
              >
                <View style={[styles.altDot, { backgroundColor: theme.primarySoft }]}>
                  <Ionicons name="sparkles" size={14} color={theme.primary} />
                </View>
                <Text style={[Typography.body, { color: theme.textPrimary, flex: 1, fontSize: 14 }]}>
                  {alt}
                </Text>
                <Ionicons name="arrow-forward" size={16} color={theme.textSecondary} />
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>
    </AppBottomSheet>
  );
}

const styles = StyleSheet.create({
  badgeIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    gap: Spacing.base,
  },
  msgCard: {
    padding: Spacing.base,
  },
  altsWrap: {
    gap: Spacing.sm,
  },
  altRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    minHeight: 50,
  },
  altDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerBtns: {
    gap: Spacing.sm,
  },
});
