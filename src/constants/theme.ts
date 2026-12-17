/**
 * Centralized Bitracker design tokens (aligned with design.md).
 * Consumed by all screens and shared UI components across light and dark modes.
 */

import '@/global.css';

import { Platform, type TextStyle, type ViewStyle } from 'react-native';

export const Colors = {
  light: {
    // Legacy aliases preserved for backward compatibility
    text: '#0F172A',
    background: '#F7F8FA',
    backgroundElement: '#EEF1F5',
    backgroundSelected: '#E4E8EE',
    textSecondary: '#64748B',

    // Semantic design.md tokens
    canvas: '#F7F8FA',
    surface: '#FFFFFF',
    subtle: '#EEF1F5',
    border: '#E4E8EE',
    textPrimary: '#0F172A',

    primary: '#10B981',
    primarySoft: 'rgba(16, 185, 129, 0.12)',
    focus: '#6366F1',
    focusSoft: 'rgba(99, 102, 241, 0.12)',
    detox: '#F43F5E',
    detoxSoft: 'rgba(244, 63, 94, 0.12)',
    reward: '#F59E0B',
    rewardSoft: 'rgba(245, 158, 11, 0.14)',

    success: '#059669',
    successSoft: 'rgba(5, 150, 105, 0.12)',
    warning: '#D97706',
    warningSoft: 'rgba(217, 119, 6, 0.12)',
    danger: '#DC2626',
    dangerSoft: 'rgba(220, 38, 38, 0.12)',
    onAccent: '#FFFFFF',
  },
  dark: {
    // Legacy aliases preserved for backward compatibility
    text: '#F8FAFC',
    background: '#0B0D10',
    backgroundElement: '#1E222A',
    backgroundSelected: '#262B35',
    textSecondary: '#94A3B8',

    // Semantic design.md tokens
    canvas: '#0B0D10',
    surface: '#15181E',
    subtle: '#1E222A',
    border: '#262B35',
    textPrimary: '#F8FAFC',

    primary: '#34D399',
    primarySoft: 'rgba(52, 211, 153, 0.15)',
    focus: '#818CF8',
    focusSoft: 'rgba(129, 140, 248, 0.16)',
    detox: '#FB7185',
    detoxSoft: 'rgba(251, 113, 133, 0.15)',
    reward: '#FBBF24',
    rewardSoft: 'rgba(251, 191, 36, 0.16)',

    success: '#34D399',
    successSoft: 'rgba(52, 211, 153, 0.15)',
    warning: '#FBBF24',
    warningSoft: 'rgba(251, 191, 36, 0.15)',
    danger: '#F87171',
    dangerSoft: 'rgba(248, 113, 113, 0.15)',
    onAccent: '#0B0D10',
  },
} as const;

export type ThemeTokens = typeof Colors.light | typeof Colors.dark;
export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  // 4dp design.md scale
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 20,
  xl: 24,
  xxl: 32,

  // Legacy aliases preserved
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const Radius = {
  sm: 10,
  md: 14,
  lg: 20,
  sheet: 28,
  pill: 999,
} as const;

export const Typography = {
  heroMetric: {
    fontSize: 36,
    lineHeight: 42,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  } as TextStyle,
  screenTitle: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '800',
    letterSpacing: -0.4,
  } as TextStyle,
  sectionTitle: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '700',
    letterSpacing: -0.2,
  } as TextStyle,
  cardTitle: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
  } as TextStyle,
  body: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '400',
  } as TextStyle,
  meta: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  } as TextStyle,
  micro: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
  } as TextStyle,
  tabular: {
    fontVariant: ['tabular-nums'],
  } as TextStyle,
} as const;

export function getCardSurfaceStyle(
  scheme: 'light' | 'dark',
  tokens: ThemeTokens
): ViewStyle {
  if (scheme === 'dark') {
    return {
      backgroundColor: tokens.surface,
      borderWidth: 1,
      borderColor: tokens.border,
    };
  }
  return {
    backgroundColor: tokens.surface,
    borderWidth: 1,
    borderColor: tokens.border,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  };
}

export const BottomTabInset = Platform.select({ ios: 86, android: 88 }) ?? 80;
export const MaxContentWidth = 800;
