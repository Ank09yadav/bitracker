import React, { useEffect, useRef, useState } from 'react';
import { Modal, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Habit } from '@/types/habit';

interface FocusTimerModalProps {
  visible: boolean;
  habit: Habit | null;
  onClose: () => void;
  onCompleteMinutes: (minutesLogged: number, durationSeconds: number) => Promise<void>;
}

const PRESET_MINUTES = [15, 25, 45, 60];

export function FocusTimerModal({
  visible,
  habit,
  onClose,
  onCompleteMinutes,
}: FocusTimerModalProps) {
  const theme = useTheme();
  const [selectedMinutes, setSelectedMinutes] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [isRunning, setIsRunning] = useState(false);
  const elapsedRef = useRef(0);

  useEffect(() => {
    if (!visible || !habit) return;
    const defaultMin =
      habit.habitType === 'timer' && habit.progressTarget > 0
        ? Math.min(90, habit.progressTarget)
        : 25;
    setSelectedMinutes(defaultMin);
    setSecondsLeft(defaultMin * 60);
    setIsRunning(false);
    elapsedRef.current = 0;
  }, [visible, habit]);

  useEffect(() => {
    if (!isRunning || !visible) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setIsRunning(false);
          return 0;
        }
        elapsedRef.current += 1;
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isRunning, visible]);

  if (!habit) return null;

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const formattedClock = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const handleSelectPreset = (minutes: number) => {
    setIsRunning(false);
    setSelectedMinutes(minutes);
    setSecondsLeft(minutes * 60);
    elapsedRef.current = 0;
  };

  const handleFinishAndLog = async () => {
    setIsRunning(false);
    const totalElapsed = secondsLeft === 0 ? selectedMinutes * 60 : elapsedRef.current;
    const minutesLogged = Math.max(1, Math.round(totalElapsed / 60));
    await onCompleteMinutes(minutesLogged, totalElapsed);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <ThemedView type="background" style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <ThemedText style={{ fontSize: 22 }}>{habit.icon}</ThemedText>
              <ThemedText style={styles.title} numberOfLines={1}>
                {habit.name}
              </ThemedText>
            </View>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close-circle" size={26} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>

          <ThemedText themeColor="textSecondary" style={styles.subtitle}>
            Offline Pomodoro & Deep Work Timer
          </ThemedText>

          <View style={[styles.clockBox, { borderColor: habit.color + '44' }]}>
            <ThemedText style={[styles.clockText, { color: habit.color }]}>
              {formattedClock}
            </ThemedText>
            <ThemedText themeColor="textSecondary" style={styles.clockSub}>
              {secondsLeft === 0
                ? 'Session complete! Ready to log.'
                : isRunning
                  ? 'Stay focused — zero distractions'
                  : 'Tap Start when ready'}
            </ThemedText>
          </View>

          <View style={styles.presetsRow}>
            {PRESET_MINUTES.map((m) => {
              const active = selectedMinutes === m;
              return (
                <TouchableOpacity
                  key={m}
                  onPress={() => handleSelectPreset(m)}
                  style={[
                    styles.presetChip,
                    { backgroundColor: active ? habit.color : theme.backgroundElement },
                  ]}
                >
                  <ThemedText
                    style={[styles.presetText, active && { color: '#ffffff' }]}
                  >
                    {m}m
                  </ThemedText>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.actionsRow}>
            <TouchableOpacity
              onPress={() => setIsRunning((r) => !r)}
              style={[styles.primaryBtn, { backgroundColor: habit.color }]}
            >
              <Ionicons name={isRunning ? 'pause' : 'play'} size={18} color="#ffffff" />
              <ThemedText style={styles.primaryBtnText}>
                {isRunning ? 'Pause' : secondsLeft < selectedMinutes * 60 ? 'Resume' : 'Start Focus'}
              </ThemedText>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleFinishAndLog}
              style={[styles.logBtn, { backgroundColor: theme.backgroundElement }]}
            >
              <Ionicons name="checkmark-done" size={18} color="#10b981" />
              <ThemedText style={styles.logBtnText}>
                Log {Math.max(1, Math.round((secondsLeft === 0 ? selectedMinutes * 60 : elapsedRef.current) / 60))}m
              </ThemedText>
            </TouchableOpacity>
          </View>
        </ThemedView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    padding: Spacing.four,
    paddingBottom: Spacing.five,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flex: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    flex: 1,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: Spacing.half,
    marginBottom: Spacing.four,
  },
  clockBox: {
    borderWidth: 2,
    borderRadius: 24,
    paddingVertical: Spacing.five,
    alignItems: 'center',
    marginBottom: Spacing.four,
  },
  clockText: {
    fontSize: 52,
    fontWeight: '800',
    letterSpacing: 1,
  },
  clockSub: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: Spacing.one,
  },
  presetsRow: {
    flexDirection: 'row',
    gap: Spacing.two,
    marginBottom: Spacing.four,
  },
  presetChip: {
    flex: 1,
    paddingVertical: Spacing.two,
    borderRadius: 12,
    alignItems: 'center',
  },
  presetText: {
    fontSize: 13,
    fontWeight: '700',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  primaryBtn: {
    flex: 1.4,
    height: 50,
    borderRadius: 16,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.two,
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
  logBtn: {
    flex: 1,
    height: 50,
    borderRadius: 16,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.one + 2,
  },
  logBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
