import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { Radius, Spacing, Typography } from '@/constants/theme';
import { useActiveColorScheme, useTheme } from '@/hooks/use-theme';

export type ToastTone = 'info' | 'success' | 'warning' | 'danger';

export interface ToastOptions {
  message: string;
  tone?: ToastTone;
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
}

interface ToastContextValue {
  showToast: (options: ToastOptions | string) => void;
  hideToast: () => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  const scheme = useActiveColorScheme();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<ToastOptions | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hideToast = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback(
    (input: ToastOptions | string) => {
      const opts: ToastOptions = typeof input === 'string' ? { message: input } : input;
      if (timerRef.current) clearTimeout(timerRef.current);
      setToast(opts);
      const duration = opts.durationMs ?? (opts.actionLabel ? 4200 : 2600);
      timerRef.current = setTimeout(() => {
        setToast(null);
      }, duration);
    },
    []
  );

  const iconName =
    toast?.tone === 'success'
      ? 'checkmark-circle'
      : toast?.tone === 'warning'
        ? 'alert-circle'
        : toast?.tone === 'danger'
          ? 'close-circle'
          : 'information-circle';

  const iconColor =
    toast?.tone === 'success'
      ? theme.success
      : toast?.tone === 'warning'
        ? theme.warning
        : toast?.tone === 'danger'
          ? theme.danger
          : theme.focus;

  return (
    <ToastContext.Provider value={{ showToast, hideToast }}>
      {children}
      {toast ? (
        <View
          pointerEvents="box-none"
          style={[
            styles.overlay,
            { bottom: Math.max(insets.bottom, 12) + (Platform.OS === 'web' ? 76 : 74) },
          ]}
        >
          <View
            style={[
              styles.banner,
              {
                backgroundColor: scheme === 'dark' ? '#1E222A' : '#0F172A',
                borderColor: scheme === 'dark' ? theme.border : 'transparent',
              },
            ]}
          >
            <Ionicons name={iconName} size={18} color={iconColor} />
            <Text style={[Typography.meta, styles.msg]} numberOfLines={2}>
              {toast.message}
            </Text>
            {toast.actionLabel && toast.onAction ? (
              <TouchableOpacity
                onPress={() => {
                  const fn = toast.onAction;
                  hideToast();
                  fn?.();
                }}
                hitSlop={8}
                style={styles.actionBtn}
              >
                <Text style={[Typography.meta, { color: theme.primary, fontWeight: '800' }]}>
                  {toast.actionLabel}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      showToast: () => {},
      hideToast: () => {},
    };
  }
  return ctx;
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: Spacing.base,
    right: Spacing.base,
    alignItems: 'center',
    zIndex: 999,
  },
  banner: {
    width: '100%',
    maxWidth: 520,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.base,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 6,
  },
  msg: {
    flex: 1,
    color: '#F8FAFC',
  },
  actionBtn: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
});
