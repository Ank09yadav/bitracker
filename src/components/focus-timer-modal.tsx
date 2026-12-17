import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { InterventionSheet } from '@/components/intervention-sheet';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { ProgressRing } from '@/components/ui/progress-ring';
import { StatusPill } from '@/components/ui/status-pill';
import { Radius, Spacing, Typography } from '@/constants/theme';
import { useHabits, type Habit, type InterventionRule } from '@/context/habits-context';
import { useTheme } from '@/hooks/use-theme';
import {
  enableFocusDnd,
  getFocusDndStatus,
  isFocusDndNativeSupported,
  openFocusDndSettings,
  restoreFocusDnd,
} from '@/services/focus-dnd';
import { isNoShortsNativeSupported, syncNoShortsEnabled } from '@/services/no-shorts';
import { triggerLightHaptic, triggerSuccessHaptic } from '@/utils/haptics';

interface FocusTimerModalProps {
  visible: boolean;
  habit: Habit | null;
  initialMinutes?: number;
  initialEnableDnd?: boolean;
  initialEnableNoShorts?: boolean;
  autoStart?: boolean;
  onClose: () => void;
  onCompleteMinutes?: (
    minutesLogged: number,
    durationSeconds: number,
    linkedHabit: Habit | null
  ) => Promise<void>;
}

const PRESET_MINUTES = [15, 25, 45, 60];

type SessionPhase = 'setup' | 'active' | 'completed';

export function FocusTimerModal({
  visible,
  habit,
  initialMinutes,
  initialEnableDnd,
  initialEnableNoShorts,
  autoStart = false,
  onClose,
  onCompleteMinutes,
}: FocusTimerModalProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const {
    activeHabits,
    settings,
    addFocusSession,
    getActiveRuleForTrigger,
    recordInterventionTrigger,
    updateSettings,
  } = useHabits();

  const [phase, setPhase] = useState<SessionPhase>('setup');
  const [selectedHabitId, setSelectedHabitId] = useState<string | null>(habit?.id ?? null);
  const [selectedMinutes, setSelectedMinutes] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [isRunning, setIsRunning] = useState(false);

  const [enableDnd, setEnableDnd] = useState(settings.focusDefaults.enableDnd);
  const [enableNoShorts, setEnableNoShorts] = useState(settings.focusDefaults.enableNoShorts);
  const [dndGranted, setDndGranted] = useState(false);
  const [dndApplied, setDndApplied] = useState(false);
  const [tempLockedNoShorts, setTempLockedNoShorts] = useState(false);

  const [endEarlyRule, setEndEarlyRule] = useState<InterventionRule | null>(null);
  const [completedSummary, setCompletedSummary] = useState<{
    minutes: number;
    seconds: number;
    dndRestored: boolean;
  } | null>(null);

  const wasVisibleRef = useRef(false);
  const hasFinishedRef = useRef(false);
  const elapsedRef = useRef(0);
  const startedAtRef = useRef<string>(new Date().toISOString());
  const dndAppliedRef = useRef(false);
  const tempLockedRef = useRef(false);

  // Keep latest values in refs so callbacks don't cause effect re-triggers
  const settingsRef = useRef(settings);
  const updateSettingsRef = useRef(updateSettings);
  useEffect(() => {
    settingsRef.current = settings;
    updateSettingsRef.current = updateSettings;
  }, [settings, updateSettings]);

  const linkedHabit = activeHabits.find((h) => h.id === selectedHabitId) ?? habit ?? null;

  const cleanupNativeSessionStates = useCallback(async (): Promise<boolean> => {
    let dndRestored = false;
    if (dndAppliedRef.current) {
      dndRestored = await restoreFocusDnd();
      dndAppliedRef.current = false;
      setDndApplied(false);
    }
    if (tempLockedRef.current) {
      await syncNoShortsEnabled(settingsRef.current.noShortsEnabled);
      tempLockedRef.current = false;
      setTempLockedNoShorts(false);
    }
    return dndRestored;
  }, []);

  const startSession = useCallback(
    async (mins: number, useDnd: boolean, lockShorts: boolean) => {
      hasFinishedRef.current = false;
      startedAtRef.current = new Date().toISOString();
      elapsedRef.current = 0;
      setSelectedMinutes(mins);
      setSecondsLeft(mins * 60);
      setCompletedSummary(null);
      setPhase('active');
      setIsRunning(true);

      updateSettingsRef
        .current({
          focusDefaults: {
            durationMinutes: mins,
            enableDnd: useDnd,
            enableNoShorts: lockShorts,
          },
        })
        .catch(() => {});

      if (useDnd && isFocusDndNativeSupported()) {
        const res = await enableFocusDnd();
        dndAppliedRef.current = res.applied;
        setDndApplied(res.applied);
      } else {
        dndAppliedRef.current = false;
        setDndApplied(false);
      }

      if (lockShorts && !settingsRef.current.noShortsEnabled && isNoShortsNativeSupported()) {
        await syncNoShortsEnabled(true);
        tempLockedRef.current = true;
        setTempLockedNoShorts(true);
      } else {
        tempLockedRef.current = false;
        setTempLockedNoShorts(false);
      }

      await triggerLightHaptic(settingsRef.current.hapticsEnabled);
    },
    []
  );

  // Initialize ONLY on rising edge of `visible` so settings updates don't reset active session
  useEffect(() => {
    if (!visible) {
      wasVisibleRef.current = false;
      return;
    }
    if (wasVisibleRef.current) return;
    wasVisibleRef.current = true;

    getFocusDndStatus().then((st) => setDndGranted(st.granted)).catch(() => {});

    const curSettings = settingsRef.current;
    const defaultMin =
      initialMinutes ??
      (habit && habit.habitType === 'timer' && habit.progressTarget > 0
        ? Math.min(120, habit.progressTarget)
        : curSettings.focusDefaults.durationMinutes || 25);

    const useDnd = initialEnableDnd ?? curSettings.focusDefaults.enableDnd;
    const lockShorts = initialEnableNoShorts ?? curSettings.focusDefaults.enableNoShorts;

    const timer = setTimeout(() => {
      hasFinishedRef.current = false;
      setSelectedHabitId(habit?.id ?? null);
      setSelectedMinutes(defaultMin);
      setSecondsLeft(defaultMin * 60);
      setEnableDnd(useDnd);
      setEnableNoShorts(lockShorts);
      setEndEarlyRule(null);
      setCompletedSummary(null);
      elapsedRef.current = 0;

      if (autoStart) {
        startSession(defaultMin, useDnd, lockShorts).catch(() => {});
      } else {
        setPhase('setup');
        setIsRunning(false);
      }
    }, 0);

    return () => clearTimeout(timer);
  }, [visible, habit, initialMinutes, initialEnableDnd, initialEnableNoShorts, autoStart, startSession]);

  const finishAndPersistSession = useCallback(
    async (completedFully: boolean) => {
      if (hasFinishedRef.current) return;
      hasFinishedRef.current = true;
      setIsRunning(false);

      const totalElapsed = completedFully
        ? selectedMinutes * 60
        : Math.max(0, elapsedRef.current);
      const minutesLogged = totalElapsed >= 30 ? Math.max(1, Math.round(totalElapsed / 60)) : 0;

      const dndRestored = await cleanupNativeSessionStates();

      if (minutesLogged > 0 || completedFully) {
        const finalMins = Math.max(1, minutesLogged || selectedMinutes);
        await addFocusSession({
          habitId: linkedHabit?.id,
          habitName: linkedHabit?.name,
          durationMinutes: finalMins,
          durationSeconds: totalElapsed,
          dndEnabled: enableDnd && dndGranted,
          noShortsLocked: enableNoShorts && isNoShortsNativeSupported(),
          completed: completedFully,
          startedAt: startedAtRef.current,
          endedAt: new Date().toISOString(),
        });

        if (onCompleteMinutes) {
          await onCompleteMinutes(finalMins, totalElapsed, linkedHabit);
        }
        await triggerSuccessHaptic(settingsRef.current.hapticsEnabled);
        setCompletedSummary({
          minutes: finalMins,
          seconds: totalElapsed,
          dndRestored,
        });
        setPhase('completed');
      } else {
        onClose();
      }
    },
    [
      selectedMinutes,
      cleanupNativeSessionStates,
      addFocusSession,
      linkedHabit,
      enableDnd,
      dndGranted,
      enableNoShorts,
      onCompleteMinutes,
      onClose,
    ]
  );

  // Countdown tick — pure state updater only
  useEffect(() => {
    if (!isRunning || !visible || phase !== 'active') return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          elapsedRef.current = selectedMinutes * 60;
          return 0;
        }
        elapsedRef.current += 1;
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isRunning, visible, phase, selectedMinutes]);

  // Trigger completion side-effects cleanly outside state updater when timer hits 0
  useEffect(() => {
    if (visible && phase === 'active' && secondsLeft === 0 && !hasFinishedRef.current) {
      const timer = setTimeout(() => {
        finishAndPersistSession(true).catch(() => {});
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [visible, phase, secondsLeft, finishAndPersistSession]);

  const handleCloseSafely = async () => {
    setIsRunning(false);
    await cleanupNativeSessionStates();
    onClose();
  };

  const handleRequestEndEarly = () => {
    const minsLeft = Math.max(1, Math.ceil(secondsLeft / 60));
    const configured = getActiveRuleForTrigger('focus_end_early');
    const rule: InterventionRule = configured ?? {
      id: 'fallback-focus-early',
      trigger: 'focus_end_early',
      enabled: true,
      title: 'Stay with your focus block',
      message: `You have ${minsLeft} minute${minsLeft === 1 ? '' : 's'} left. Would you like to keep focusing?`,
      alternatives: ['Keep focusing until the bell', 'Pause for a quick stretch'],
      cooldownMinutes: 0,
      requireHoldSeconds: 0,
    };
    setEndEarlyRule({
      ...rule,
      message: configured ? `${configured.message} (${minsLeft}m left)` : rule.message,
    });
  };

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const formattedClock = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const ringPct =
    selectedMinutes > 0
      ? Math.round(((selectedMinutes * 60 - secondsLeft) / (selectedMinutes * 60)) * 100)
      : 0;

  return (
    <Modal
      visible={visible}
      transparent={phase === 'setup'}
      animationType={phase === 'setup' ? 'slide' : 'fade'}
      statusBarTranslucent
      onRequestClose={() => {
        if (phase === 'active') {
          handleRequestEndEarly();
        } else {
          handleCloseSafely();
        }
      }}
    >
      {phase === 'setup' ? (
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.sheetRoot}
        >
          <Pressable style={styles.sheetBackdrop} onPress={handleCloseSafely} />

          <View
            style={[
              styles.sheetCard,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
                paddingBottom: Math.max(insets.bottom, Spacing.base),
              },
            ]}
          >
            <View style={styles.handleRow}>
              <View style={[styles.handle, { backgroundColor: theme.border }]} />
            </View>

            <View style={[styles.sheetHeader, { borderBottomColor: theme.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={[Typography.sectionTitle, { color: theme.textPrimary }]}>
                  Focus Mode Setup
                </Text>
                <Text style={[Typography.meta, { color: theme.textSecondary, marginTop: 2 }]}>
                  {linkedHabit
                    ? `Linked to ${linkedHabit.icon} ${linkedHabit.name}`
                    : 'Distraction-free session'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={handleCloseSafely}
                style={[styles.closeBtn, { backgroundColor: theme.subtle }]}
                accessibilityLabel="Close Focus Mode Setup"
              >
                <Ionicons name="close" size={18} color={theme.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.setupScroll}
            >
              <Text style={[Typography.meta, { color: theme.textPrimary }]}>Duration</Text>
              <View style={styles.presetsRow}>
                {PRESET_MINUTES.map((m) => {
                  const active = selectedMinutes === m;
                  return (
                    <TouchableOpacity
                      key={m}
                      onPress={() => {
                        setSelectedMinutes(m);
                        setSecondsLeft(m * 60);
                      }}
                      style={[
                        styles.presetChip,
                        {
                          backgroundColor: active ? theme.focus : theme.subtle,
                          borderColor: active ? theme.focus : theme.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          Typography.meta,
                          Typography.tabular,
                          { color: active ? '#FFFFFF' : theme.textPrimary },
                        ]}
                      >
                        {m}m
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={[styles.stepperCard, { backgroundColor: theme.subtle }]}>
                <TouchableOpacity
                  onPress={() => {
                    const next = Math.max(1, selectedMinutes - 5);
                    setSelectedMinutes(next);
                    setSecondsLeft(next * 60);
                  }}
                  style={[styles.stepBtn, { backgroundColor: theme.surface }]}
                  accessibilityLabel="Decrease duration by 5 minutes"
                >
                  <Ionicons name="remove" size={18} color={theme.textPrimary} />
                </TouchableOpacity>
                <View style={{ alignItems: 'center' }}>
                  <Text
                    style={[Typography.sectionTitle, Typography.tabular, { color: theme.textPrimary }]}
                  >
                    {selectedMinutes} min
                  </Text>
                  <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                    Custom duration
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => {
                    const next = Math.min(180, selectedMinutes + 5);
                    setSelectedMinutes(next);
                    setSecondsLeft(next * 60);
                  }}
                  style={[styles.stepBtn, { backgroundColor: theme.surface }]}
                  accessibilityLabel="Increase duration by 5 minutes"
                >
                  <Ionicons name="add" size={18} color={theme.textPrimary} />
                </TouchableOpacity>
              </View>

              {!habit && activeHabits.length > 0 && (
                <View style={{ gap: Spacing.xs }}>
                  <Text style={[Typography.meta, { color: theme.textPrimary }]}>
                    Link to a Habit (optional)
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8 }}
                  >
                    <TouchableOpacity
                      onPress={() => setSelectedHabitId(null)}
                      style={[
                        styles.habitPill,
                        {
                          backgroundColor:
                            selectedHabitId === null ? theme.textPrimary : theme.subtle,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          Typography.micro,
                          {
                            color: selectedHabitId === null ? theme.canvas : theme.textSecondary,
                          },
                        ]}
                      >
                        Unlinked
                      </Text>
                    </TouchableOpacity>
                    {activeHabits
                      .filter((h) => h.habitType !== 'quit')
                      .map((h) => {
                        const active = selectedHabitId === h.id;
                        return (
                          <TouchableOpacity
                            key={h.id}
                            onPress={() => setSelectedHabitId(h.id)}
                            style={[
                              styles.habitPill,
                              { backgroundColor: active ? theme.focus : theme.subtle },
                            ]}
                          >
                            <Text
                              style={[
                                Typography.micro,
                                { color: active ? '#FFFFFF' : theme.textPrimary },
                              ]}
                            >
                              {h.icon} {h.name}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                  </ScrollView>
                </View>
              )}

              <AppCard subtle style={styles.toggleCard}>
                <View style={styles.toggleRow}>
                  <Ionicons name="notifications-off-outline" size={20} color={theme.focus} />
                  <View style={{ flex: 1 }}>
                    <Text style={[Typography.cardTitle, { fontSize: 15, color: theme.textPrimary }]}>
                      Silence & Do Not Disturb
                    </Text>
                    <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                      {Platform.OS !== 'android' || !isFocusDndNativeSupported()
                        ? 'Android build required for system DND (timer still works)'
                        : dndGranted
                          ? 'Silences notifications during session & restores afterward'
                          : 'Permission needed — timer works even without DND access'}
                    </Text>
                  </View>
                  <Switch
                    value={enableDnd}
                    onValueChange={setEnableDnd}
                    trackColor={{ false: theme.border, true: theme.focus }}
                  />
                </View>
                {Platform.OS === 'android' &&
                  isFocusDndNativeSupported() &&
                  !dndGranted &&
                  enableDnd && (
                    <AppButton
                      label="Allow DND Policy Access"
                      variant="secondary"
                      compact
                      onPress={() => openFocusDndSettings()}
                    />
                  )}
              </AppCard>

              <AppCard subtle style={styles.toggleCard}>
                <View style={styles.toggleRow}>
                  <Ionicons name="shield-checkmark-outline" size={20} color={theme.detox} />
                  <View style={{ flex: 1 }}>
                    <Text style={[Typography.cardTitle, { fontSize: 15, color: theme.textPrimary }]}>
                      Lock No Shorts & Reels
                    </Text>
                    <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                      {Platform.OS !== 'android' || !isNoShortsNativeSupported()
                        ? 'Available on Android dev/release builds'
                        : 'Keep short-form video feeds blocked until timer completes'}
                    </Text>
                  </View>
                  <Switch
                    value={enableNoShorts}
                    onValueChange={setEnableNoShorts}
                    trackColor={{ false: theme.border, true: theme.detox }}
                  />
                </View>
              </AppCard>
            </ScrollView>

            <View style={[styles.sheetFooter, { borderTopColor: theme.border }]}>
              <AppButton
                label={`Start ${selectedMinutes}m Focus`}
                variant="primary"
                accentColor={theme.focus}
                icon={<Ionicons name="play" size={18} color="#FFFFFF" />}
                onPress={() => startSession(selectedMinutes, enableDnd, enableNoShorts)}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      ) : (
        <View style={styles.focusCanvas}>
          <SafeAreaView style={styles.focusSafe}>
            <View style={styles.focusTop}>
              <StatusPill
                label={phase === 'completed' ? 'Session Complete' : 'Deep Focus'}
                tone="focus"
                icon={<Ionicons name="sparkles" size={12} color="#818CF8" />}
              />
              {phase === 'active' && (
                <TouchableOpacity
                  onPress={handleRequestEndEarly}
                  style={styles.endTopBtn}
                  accessibilityRole="button"
                  accessibilityLabel="End focus session early"
                >
                  <Text style={[Typography.meta, { color: '#94A3B8' }]}>End Early</Text>
                </TouchableOpacity>
              )}
            </View>

            {phase === 'completed' && completedSummary ? (
              <View style={styles.completedCenter}>
                <View style={styles.completedCheck}>
                  <Ionicons name="checkmark" size={40} color="#FFFFFF" />
                </View>
                <Text style={[Typography.screenTitle, { color: '#F8FAFC', textAlign: 'center' }]}>
                  Session Complete
                </Text>
                <Text
                  style={[
                    Typography.body,
                    { color: '#94A3B8', textAlign: 'center', marginTop: 6 },
                  ]}
                >
                  {completedSummary.minutes} minute{completedSummary.minutes === 1 ? '' : 's'} of
                  focused time logged
                  {linkedHabit ? ` to ${linkedHabit.icon} ${linkedHabit.name}` : ''}.
                </Text>

                <View style={styles.statusBadgesRow}>
                  {completedSummary.dndRestored && (
                    <StatusPill
                      label="DND Restored"
                      tone="success"
                      icon={<Ionicons name="notifications-outline" size={12} color="#34D399" />}
                    />
                  )}
                </View>

                <View style={{ width: '100%', marginTop: Spacing.xl }}>
                  <AppButton
                    label="Done"
                    onPress={handleCloseSafely}
                    variant="primary"
                    accentColor="#6366F1"
                  />
                </View>
              </View>
            ) : (
              <View style={styles.activeCenter}>
                {linkedHabit ? (
                  <Text style={[Typography.sectionTitle, { color: '#E2E8F0', marginBottom: 4 }]}>
                    {linkedHabit.icon} {linkedHabit.name}
                  </Text>
                ) : (
                  <Text style={[Typography.sectionTitle, { color: '#E2E8F0', marginBottom: 4 }]}>
                    Protect Your Attention
                  </Text>
                )}
                <Text style={[Typography.meta, { color: '#94A3B8', marginBottom: Spacing.xl }]}>
                  {isRunning ? 'Stay present — zero distractions' : 'Session paused'}
                </Text>

                <ProgressRing
                  size={248}
                  strokeWidth={12}
                  progress={ringPct}
                  accentColor="#818CF8"
                  trackColor="#1E2436"
                >
                  <Text style={[styles.bigClock, Typography.tabular]}>{formattedClock}</Text>
                  <Text style={[Typography.micro, { color: '#94A3B8', marginTop: 4 }]}>
                    {selectedMinutes}m target
                  </Text>
                </ProgressRing>

                <View style={styles.statusBadgesRow}>
                  <StatusPill
                    label={
                      dndApplied
                        ? 'DND Active'
                        : enableDnd
                          ? 'DND Unavailable'
                          : 'DND Off'
                    }
                    tone={dndApplied ? 'focus' : 'neutral'}
                    icon={
                      <Ionicons
                        name={dndApplied ? 'notifications-off' : 'notifications-outline'}
                        size={12}
                        color={dndApplied ? '#818CF8' : '#94A3B8'}
                      />
                    }
                  />
                  <StatusPill
                    label={
                      (settings.noShortsEnabled || tempLockedNoShorts) &&
                      isNoShortsNativeSupported()
                        ? 'Shorts Blocked'
                        : enableNoShorts
                          ? 'Shield Unavailable'
                          : 'Shield Off'
                    }
                    tone={
                      (settings.noShortsEnabled || tempLockedNoShorts) &&
                      isNoShortsNativeSupported()
                        ? 'detox'
                        : 'neutral'
                    }
                    icon={
                      <Ionicons
                        name="shield-checkmark"
                        size={12}
                        color={
                          (settings.noShortsEnabled || tempLockedNoShorts) &&
                          isNoShortsNativeSupported()
                            ? '#FB7185'
                            : '#94A3B8'
                        }
                      />
                    }
                  />
                </View>

                <View style={styles.activeBtns}>
                  <AppButton
                    label={isRunning ? 'Pause' : 'Resume'}
                    onPress={() => setIsRunning((r) => !r)}
                    variant="primary"
                    accentColor="#6366F1"
                    icon={<Ionicons name={isRunning ? 'pause' : 'play'} size={18} color="#FFFFFF" />}
                    style={{ flex: 1.3 }}
                  />
                  <AppButton
                    label="End Early"
                    onPress={handleRequestEndEarly}
                    variant="secondary"
                    style={{ flex: 1, backgroundColor: '#1E2436', borderColor: '#2D354C' }}
                    textStyle={{ color: '#E2E8F0' }}
                  />
                </View>
              </View>
            )}
          </SafeAreaView>

          <InterventionSheet
            visible={Boolean(endEarlyRule)}
            rule={endEarlyRule}
            salutation={settings.profile.salutation}
            userName={settings.profile.name}
            hapticsEnabled={settings.hapticsEnabled}
            safeActionLabel="Keep Focusing"
            overrideActionLabel="End Session"
            onKeepSafe={() => setEndEarlyRule(null)}
            onConfirmOverride={async () => {
              if (endEarlyRule) {
                await recordInterventionTrigger(endEarlyRule.id);
              }
              setEndEarlyRule(null);
              await finishAndPersistSession(false);
            }}
          />
        </View>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheetRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheetBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(15, 23, 42, 0.52)',
  },
  sheetCard: {
    borderTopLeftRadius: Radius.sheet,
    borderTopRightRadius: Radius.sheet,
    borderWidth: 1,
    borderBottomWidth: 0,
    maxHeight: '90%',
    overflow: 'hidden',
  },
  handleRow: {
    alignItems: 'center',
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xs,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    gap: Spacing.md,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setupScroll: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.base,
    paddingBottom: Spacing.lg,
    gap: Spacing.md,
  },
  sheetFooter: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
  },
  presetsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  presetChip: {
    flex: 1,
    minHeight: 44,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.md,
    borderRadius: Radius.md,
  },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  habitPill: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.pill,
  },
  toggleCard: {
    gap: Spacing.sm,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  focusCanvas: {
    flex: 1,
    backgroundColor: '#0B0D14',
  },
  focusSafe: {
    flex: 1,
    paddingHorizontal: Spacing.lg,
    justifyContent: 'space-between',
  },
  focusTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: Spacing.sm,
  },
  endTopBtn: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  activeCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: Spacing.xl,
  },
  bigClock: {
    fontSize: 48,
    lineHeight: 54,
    fontWeight: '800',
    color: '#F8FAFC',
  },
  statusBadgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.lg,
  },
  activeBtns: {
    flexDirection: 'row',
    gap: Spacing.md,
    width: '100%',
    maxWidth: 420,
    marginTop: Spacing.xl,
  },
  completedCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: Spacing.xxl,
  },
  completedCheck: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.base,
  },
});
