import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type AppButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'destructive';

interface AppButtonProps {
  label: string;
  onPress: () => void;
  variant?: AppButtonVariant;
  accentColor?: string;
  icon?: React.ReactNode;
  disabled?: boolean;
  loading?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
}

export function AppButton({
  label,
  onPress,
  variant = 'primary',
  accentColor,
  icon,
  disabled = false,
  loading = false,
  compact = false,
  style,
  textStyle,
  accessibilityLabel,
}: AppButtonProps) {
  const theme = useTheme();
  const isDisabled = disabled || loading;

  const primaryBg = accentColor || theme.primary;
  let containerStyle: ViewStyle;
  let labelColor: string;

  switch (variant) {
    case 'primary':
      containerStyle = {
        backgroundColor: primaryBg,
      };
      labelColor = '#FFFFFF';
      break;
    case 'secondary':
      containerStyle = {
        backgroundColor: theme.subtle,
        borderWidth: 1,
        borderColor: theme.border,
      };
      labelColor = theme.textPrimary;
      break;
    case 'tertiary':
      containerStyle = {
        backgroundColor: 'transparent',
      };
      labelColor = accentColor || theme.textSecondary;
      break;
    case 'destructive':
      containerStyle = {
        backgroundColor: theme.dangerSoft,
        borderWidth: 1,
        borderColor: theme.danger + '33',
      };
      labelColor = theme.danger;
      break;
  }

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        compact ? styles.compact : styles.standard,
        containerStyle,
        isDisabled && styles.disabled,
        pressed && !isDisabled && styles.pressed,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={labelColor} />
      ) : (
        <>
          {icon}
          <Text
            numberOfLines={1}
            style={[
              styles.label,
              compact && styles.labelCompact,
              { color: labelColor },
              textStyle,
            ]}
          >
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: Radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.base,
  },
  standard: {
    minHeight: 48,
  },
  compact: {
    minHeight: 40,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.sm,
  },
  disabled: {
    opacity: 0.48,
  },
  pressed: {
    opacity: 0.84,
    transform: [{ scale: 0.985 }],
  },
  label: {
    fontSize: 15,
    fontWeight: '700',
  },
  labelCompact: {
    fontSize: 13,
  },
});
