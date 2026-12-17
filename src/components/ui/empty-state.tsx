import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

interface EmptyStateProps {
  icon: React.ReactNode;
  iconBgColor?: string;
  title: string;
  description: string;
  primaryActionLabel?: string;
  onPrimaryAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function EmptyState({
  icon,
  iconBgColor,
  title,
  description,
  primaryActionLabel,
  onPrimaryAction,
  secondaryActionLabel,
  onSecondaryAction,
  style,
}: EmptyStateProps) {
  const theme = useTheme();

  return (
    <AppCard style={[styles.card, style]}>
      <View
        style={[
          styles.iconCircle,
          { backgroundColor: iconBgColor || theme.primarySoft },
        ]}
      >
        {icon}
      </View>

      <Text style={[Typography.sectionTitle, styles.title, { color: theme.textPrimary }]}>
        {title}
      </Text>
      <Text style={[Typography.body, styles.description, { color: theme.textSecondary }]}>
        {description}
      </Text>

      {(primaryActionLabel && onPrimaryAction) ||
      (secondaryActionLabel && onSecondaryAction) ? (
        <View style={styles.actions}>
          {primaryActionLabel && onPrimaryAction ? (
            <AppButton
              label={primaryActionLabel}
              onPress={onPrimaryAction}
              variant="primary"
              style={styles.btn}
            />
          ) : null}
          {secondaryActionLabel && onSecondaryAction ? (
            <AppButton
              label={secondaryActionLabel}
              onPress={onSecondaryAction}
              variant="secondary"
              style={styles.btn}
            />
          ) : null}
        </View>
      ) : null}
    </AppCard>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.lg,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.base,
  },
  title: {
    textAlign: 'center',
    marginBottom: Spacing.xs,
  },
  description: {
    textAlign: 'center',
    maxWidth: 320,
    marginBottom: Spacing.lg,
  },
  actions: {
    width: '100%',
    gap: Spacing.sm,
  },
  btn: {
    width: '100%',
  },
});
