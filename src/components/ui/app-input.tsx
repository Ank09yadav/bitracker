import React from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';

import { Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

interface AppInputProps extends TextInputProps {
  label?: string;
  helperText?: string;
  error?: string;
  leftIcon?: React.ReactNode;
  rightSlot?: React.ReactNode;
  containerStyle?: ViewStyle;
}

export function AppInput({
  label,
  helperText,
  error,
  leftIcon,
  rightSlot,
  containerStyle,
  style,
  ...rest
}: AppInputProps) {
  const theme = useTheme();

  return (
    <View style={[styles.wrap, containerStyle]}>
      {label ? (
        <Text style={[Typography.meta, styles.label, { color: theme.textPrimary }]}>
          {label}
        </Text>
      ) : null}

      <View
        style={[
          styles.inputBox,
          {
            backgroundColor: theme.subtle,
            borderColor: error ? theme.danger : theme.border,
          },
        ]}
      >
        {leftIcon ? <View style={styles.leftIcon}>{leftIcon}</View> : null}
        <TextInput
          placeholderTextColor={theme.textSecondary}
          style={[
            styles.input,
            { color: theme.textPrimary },
            style,
          ]}
          {...rest}
        />
        {rightSlot ? <View style={styles.rightSlot}>{rightSlot}</View> : null}
      </View>

      {error ? (
        <Text style={[Typography.micro, styles.helper, { color: theme.danger }]}>
          {error}
        </Text>
      ) : helperText ? (
        <Text style={[Typography.micro, styles.helper, { color: theme.textSecondary }]}>
          {helperText}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: Spacing.xs,
  },
  label: {
    marginBottom: 2,
  },
  inputBox: {
    minHeight: 52,
    borderRadius: Radius.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.base,
  },
  leftIcon: {
    marginRight: Spacing.sm,
  },
  rightSlot: {
    marginLeft: Spacing.sm,
  },
  input: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    paddingVertical: Spacing.sm,
  },
  helper: {
    marginTop: 2,
  },
});
