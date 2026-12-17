import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type StatusTone = 'primary' | 'focus' | 'detox' | 'reward' | 'success' | 'warning' | 'danger' | 'neutral';

interface StatusPillProps {
  label: string;
  tone?: StatusTone;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function StatusPill({
  label,
  tone = 'neutral',
  icon,
  style,
}: StatusPillProps) {
  const theme = useTheme();

  let bg: string = theme.subtle;
  let fg: string = theme.textSecondary;

  switch (tone) {
    case 'primary':
      bg = theme.primarySoft;
      fg = theme.primary;
      break;
    case 'focus':
      bg = theme.focusSoft;
      fg = theme.focus;
      break;
    case 'detox':
      bg = theme.detoxSoft;
      fg = theme.detox;
      break;
    case 'reward':
      bg = theme.rewardSoft;
      fg = theme.reward;
      break;
    case 'success':
      bg = theme.successSoft;
      fg = theme.success;
      break;
    case 'warning':
      bg = theme.warningSoft;
      fg = theme.warning;
      break;
    case 'danger':
      bg = theme.dangerSoft;
      fg = theme.danger;
      break;
  }

  return (
    <View style={[styles.pill, { backgroundColor: bg }, style]}>
      {icon}
      <Text numberOfLines={1} style={[Typography.micro, styles.label, { color: fg }]}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 5,
    borderRadius: Radius.pill,
  },
  label: {
    fontWeight: '700',
  },
});
