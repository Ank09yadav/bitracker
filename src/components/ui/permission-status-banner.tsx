import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { StatusPill } from '@/components/ui/status-pill';
import { Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

interface PermissionStatusBannerProps {
  title: string;
  description: string;
  status: 'granted' | 'missing' | 'unavailable';
  statusLabel: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondaryAction?: () => void;
  iconName: keyof typeof Ionicons.glyphMap;
}

export function PermissionStatusBanner({
  title,
  description,
  status,
  statusLabel,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondaryAction,
  iconName,
}: PermissionStatusBannerProps) {
  const theme = useTheme();

  const tone =
    status === 'granted' ? 'success' : status === 'missing' ? 'warning' : 'neutral';
  const iconColor =
    status === 'granted'
      ? theme.success
      : status === 'missing'
        ? theme.warning
        : theme.textSecondary;
  const iconBg =
    status === 'granted'
      ? theme.successSoft
      : status === 'missing'
        ? theme.warningSoft
        : theme.subtle;

  return (
    <AppCard style={styles.card}>
      <View style={styles.topRow}>
        <View style={[styles.iconBox, { backgroundColor: iconBg }]}>
          <Ionicons name={iconName} size={18} color={iconColor} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[Typography.cardTitle, { color: theme.textPrimary }]}>{title}</Text>
        </View>
        <StatusPill label={statusLabel} tone={tone} />
      </View>

      <Text style={[Typography.body, styles.desc, { color: theme.textSecondary }]}>
        {description}
      </Text>

      {(actionLabel && onAction) || (secondaryLabel && onSecondaryAction) ? (
        <View style={styles.actions}>
          {actionLabel && onAction ? (
            <AppButton
              label={actionLabel}
              onPress={onAction}
              variant={status === 'missing' ? 'primary' : 'secondary'}
              accentColor={status === 'missing' ? theme.warning : undefined}
              compact
              style={{ flex: 1 }}
            />
          ) : null}
          {secondaryLabel && onSecondaryAction ? (
            <AppButton
              label={secondaryLabel}
              onPress={onSecondaryAction}
              variant="secondary"
              compact
              style={{ flex: 1 }}
            />
          ) : null}
        </View>
      ) : null}
    </AppCard>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.sm,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  desc: {
    fontSize: 13,
    lineHeight: 19,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
});
