import React from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { getCardSurfaceStyle, Radius, Spacing } from '@/constants/theme';
import { useActiveColorScheme, useTheme } from '@/hooks/use-theme';

interface AppCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  onLongPress?: () => void;
  padding?: number;
  subtle?: boolean;
  accessibilityLabel?: string;
}

export function AppCard({
  children,
  style,
  onPress,
  onLongPress,
  padding = Spacing.base,
  subtle = false,
  accessibilityLabel,
}: AppCardProps) {
  const scheme = useActiveColorScheme();
  const theme = useTheme();

  const baseStyle: ViewStyle = subtle
    ? {
        backgroundColor: theme.subtle,
        borderWidth: 1,
        borderColor: theme.border,
      }
    : getCardSurfaceStyle(scheme, theme);

  if (onPress || onLongPress) {
    return (
      <Pressable
        onPress={onPress}
        onLongPress={onLongPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={({ pressed }) => [
          styles.card,
          baseStyle,
          { padding },
          pressed && styles.pressed,
          style,
        ]}
      >
        {children}
      </Pressable>
    );
  }

  return (
    <View style={[styles.card, baseStyle, { padding }, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.lg,
  },
  pressed: {
    opacity: 0.92,
    transform: [{ scale: 0.992 }],
  },
});
