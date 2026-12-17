import React, { useMemo, useState } from 'react';
import {
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { FocusTimerModal } from '@/components/focus-timer-modal';
import { HabitFormModal } from '@/components/habit-form-modal';
import { HeatmapGrid, buildDateCellsForRange } from '@/components/heatmap-grid';
import { InterventionSheet } from '@/components/intervention-sheet';
import { RewardPill } from '@/components/reward-pill';
import { AppBottomSheet } from '@/components/ui/app-bottom-sheet';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppInput } from '@/components/ui/app-input';
import { EmptyState } from '@/components/ui/empty-state';
import { ProgressBar } from '@/components/ui/progress-bar';
import { useToast } from '@/components/ui/toast-banner';
import {
  BottomTabInset,
  MaxContentWidth,
  Radius,
  Spacing,
  Typography,
} from '@/constants/theme';
import { useHabits, type InterventionRule } from '@/context/habits-context';
import { useActiveColorScheme, useTheme } from '@/hooks/use-theme';
import {
  formatFrequencyLabel,
  formatLocalDate,
  isHabitScheduledOnFrequency,
  parseLocalDate,
} from '@/utils/date';
import {
  calculateStreakDetails,
  isRecordCompleted,
  isRecordSkipped,
} from '@/utils/scoring';

const DAYS_OF_WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function HabitDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useTheme();
  const scheme = useActiveColorScheme();
  const { showToast } = useToast();

  const {
    habits,
    settings,
    readyRewards,
    claimedRewards,
    effectiveTodayStr,
    updateHabitProgress,
    toggleHabitComplete,
    skipHabitDay,
    logHabitSlip,
    updateDayNote,
    clearHabitLog,
    deleteHabit,
    updateHabit,
    archiveHabit,
    claimReward,
    getActiveRuleForTrigger,
    recordInterventionTrigger,
  } = useHabits();

  const habit = habits.find((h) => h.id === id);

  const handleGoBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  const [editModalVisible, setEditModalVisible] = useState(false);
  const [timerVisible, setTimerVisible] = useState(false);
  const [inspectDateStr, setInspectDateStr] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [slipInterventionRule, setSlipInterventionRule] = useState<InterventionRule | null>(null);

  const todayDate = useMemo(() => parseLocalDate(effectiveTodayStr), [effectiveTodayStr]);
  const [calYear, setCalYear] = useState<number>(todayDate.getFullYear());
  const [calMonth, setCalMonth] = useState<number>(todayDate.getMonth());

  const heatmapCells = useMemo(() => {
    if (!habit) return [];
    return buildDateCellsForRange(effectiveTodayStr, 112, (dateStr) => {
      const rec = habit.history[dateStr];
      if (isRecordSkipped(rec)) return -1;
      if (isRecordCompleted(habit, rec)) return 1;
      if (rec && habit.progressTarget > 0 && habit.habitType !== 'quit') {
        return Math.min(0.7, rec.progress / habit.progressTarget);
      }
      return 0;
    });
  }, [habit, effectiveTodayStr]);

  if (!habit) {
    return (
      <View style={[styles.container, { backgroundColor: theme.canvas, justifyContent: 'center', padding: Spacing.lg }]}>
        <EmptyState
          icon={<Ionicons name="alert-circle-outline" size={28} color={theme.danger} />}
          iconBgColor={theme.dangerSoft}
          title="Habit Not Found"
          description="This habit may have been deleted or moved."
          primaryActionLabel="Go Back"
          onPrimaryAction={handleGoBack}
        />
      </View>
    );
  }

  const { currentStreak, longestStreak, streakUnit } = calculateStreakDetails(
    habit,
    effectiveTodayStr
  );
  const todayRecord = habit.history[effectiveTodayStr] || { progress: 0, completed: false };
  const todayCompleted = isRecordCompleted(habit, todayRecord);
  const todaySkipped = isRecordSkipped(todayRecord);
  const completionPercentage =
    habit.progressTarget > 0
      ? Math.min(100, Math.round((todayRecord.progress / habit.progressTarget) * 100))
      : todayCompleted
        ? 100
        : 0;
  const step = habit.quickStep || (habit.habitType === 'timer' ? 15 : 1);

  const readyClaim = readyRewards.find(
    (c) => c.habitId === habit.id && (c.trigger !== 'daily' || c.earnedDate === effectiveTodayStr)
  );
  const claimedToday = claimedRewards.some(
    (c) => c.habitId === habit.id && c.trigger === 'daily' && c.earnedDate === effectiveTodayStr
  );

  const handleDelete = () => {
    const performDelete = async () => {
      await deleteHabit(habit.id);
      showToast({ message: `Deleted "${habit.name}"`, tone: 'info' });
      handleGoBack();
    };

    if (Platform.OS === 'web') {
      if (confirm(`Are you sure you want to delete "${habit.name}"?`)) {
        performDelete();
      }
    } else {
      Alert.alert(
        'Delete Habit',
        `Are you sure you want to delete "${habit.name}"?`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Delete', style: 'destructive', onPress: performDelete },
        ]
      );
    }
  };

  const openDayInspector = (dateStr: string) => {
    setInspectDateStr(dateStr);
    setNoteDraft(habit.history[dateStr]?.note ?? '');
  };

  const shiftMonth = (delta: number) => {
    const d = new Date(calYear, calMonth + delta, 1);
    setCalYear(d.getFullYear());
    setCalMonth(d.getMonth());
  };

  const isViewingCurrentMonth =
    calYear === todayDate.getFullYear() && calMonth === todayDate.getMonth();

  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const monthName = new Date(calYear, calMonth, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
  const startDayOfWeek = new Date(calYear, calMonth, 1).getDay();

  const historyDays: (null | {
    dayNum: number;
    dateStr: string;
    scheduled: boolean;
    completed: boolean;
    partial: boolean;
    skipped: boolean;
    hasNote: boolean;
    isToday: boolean;
    isPast: boolean;
    isFuture: boolean;
  })[] = [];

  for (let i = 0; i < startDayOfWeek; i++) historyDays.push(null);

  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(calYear, calMonth, day);
    const dateStr = formatLocalDate(d);
    const scheduled = isHabitScheduledOnFrequency(habit.frequency, d, habit.createdAt);
    const record = habit.history[dateStr];
    const completed = isRecordCompleted(habit, record);
    const skipped = isRecordSkipped(record);
    const partial = Boolean(record && !completed && !skipped && record.progress > 0);
    const isToday = dateStr === effectiveTodayStr;
    const isPast = dateStr < effectiveTodayStr;
    const isFuture = dateStr > effectiveTodayStr;

    historyDays.push({
      dayNum: day,
      dateStr,
      scheduled,
      completed,
      partial,
      skipped,
      hasNote: Boolean(record?.note),
      isToday,
      isPast,
      isFuture,
    });
  }

  const inspectedRecord = inspectDateStr ? habit.history[inspectDateStr] : undefined;
  const scheduledToday = isHabitScheduledOnFrequency(habit.frequency, todayDate, habit.createdAt);

  return (
    <View style={[styles.container, { backgroundColor: theme.canvas }]}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            onPress={handleGoBack}
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={[styles.iconButton, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <Ionicons name="chevron-back" color={theme.textPrimary} size={20} />
          </TouchableOpacity>
          <Text style={[Typography.cardTitle, { color: theme.textPrimary, flex: 1, textAlign: 'center' }]} numberOfLines={1}>
            Habit Details
          </Text>
          <View style={styles.headerActions}>
            <TouchableOpacity
              onPress={() => {
                archiveHabit(habit.id, !habit.isArchived);
                showToast({
                  message: habit.isArchived ? 'Habit restored' : 'Habit archived',
                  tone: 'info',
                });
              }}
              accessibilityRole="button"
              accessibilityLabel={habit.isArchived ? 'Restore habit' : 'Archive habit'}
              style={[styles.iconButton, { backgroundColor: theme.surface, borderColor: theme.border }]}
            >
              <Ionicons
                name={habit.isArchived ? 'refresh-outline' : 'archive-outline'}
                color={theme.textPrimary}
                size={18}
              />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setEditModalVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Edit habit"
              style={[styles.iconButton, { backgroundColor: theme.surface, borderColor: theme.border }]}
            >
              <Ionicons name="pencil" color={theme.textPrimary} size={17} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleDelete}
              accessibilityRole="button"
              accessibilityLabel="Delete habit"
              style={[styles.iconButton, { backgroundColor: theme.dangerSoft, borderColor: theme.danger + '33' }]}
            >
              <Ionicons name="trash-outline" color={theme.danger} size={17} />
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: BottomTabInset + Spacing.xl },
          ]}
        >
          {/* Main Identity Card */}
          <AppCard style={styles.identityCard}>
            <View style={[styles.heroIcon, { backgroundColor: habit.color + '1D' }]}>
              <Text style={{ fontSize: 32 }}>{habit.icon}</Text>
            </View>
            <Text style={[Typography.screenTitle, { color: theme.textPrimary, fontSize: 22, textAlign: 'center' }]}>
              {habit.name}
            </Text>
            {habit.description ? (
              <Text style={[Typography.body, { color: theme.textSecondary, textAlign: 'center', fontSize: 14 }]}>
                {habit.description}
              </Text>
            ) : null}
            <Text style={[Typography.meta, { color: theme.textSecondary }]}>
              {formatFrequencyLabel(habit.frequency)} · {habit.timeOfDay} ·{' '}
              {habit.reminderEnabled ? `⏰ ${habit.reminderTime}` : 'No reminder'}
            </Text>
          </AppCard>

          {/* Metrics Trio */}
          <View style={styles.metricsRow}>
            <AppCard style={styles.metricCard} padding={Spacing.md}>
              <Ionicons name="fitness" size={20} color={habit.color} />
              <Text style={[Typography.micro, { color: theme.textSecondary }]}>Strength</Text>
              <Text style={[Typography.sectionTitle, Typography.tabular, { color: theme.textPrimary }]}>
                {habit.habitStrength}%
              </Text>
            </AppCard>
            <AppCard style={styles.metricCard} padding={Spacing.md}>
              <Ionicons name="flame" size={20} color="#F97316" />
              <Text style={[Typography.micro, { color: theme.textSecondary }]}>Current</Text>
              <Text style={[Typography.sectionTitle, Typography.tabular, { color: theme.textPrimary }]}>
                {currentStreak} {streakUnit}
              </Text>
            </AppCard>
            <AppCard style={styles.metricCard} padding={Spacing.md}>
              <Ionicons name="trophy" size={20} color={theme.reward} />
              <Text style={[Typography.micro, { color: theme.textSecondary }]}>Best</Text>
              <Text style={[Typography.sectionTitle, Typography.tabular, { color: theme.textPrimary }]}>
                {longestStreak} {streakUnit}
              </Text>
            </AppCard>
          </View>

          {/* Linked Reward Card */}
          {habit.reward?.title ? (
            <AppCard style={styles.rewardSectionCard}>
              <Text style={[Typography.meta, { color: theme.textPrimary }]}>Linked Self-Reward</Text>
              <RewardPill
                habit={habit}
                currentProgress={todayRecord.progress}
                readyClaim={readyClaim}
                isClaimedToday={claimedToday}
                onClaim={async (claimId) => {
                  await claimReward(claimId);
                  showToast({ message: 'Reward claimed!', tone: 'success' });
                }}
              />
            </AppCard>
          ) : null}

          {/* Today's Tracking Controls */}
          {scheduledToday ? (
            <AppCard style={styles.todayCard}>
              <View style={styles.todayHeader}>
                <Text style={[Typography.cardTitle, { color: theme.textPrimary }]}>
                  Today&apos;s Progress
                </Text>
                <Text style={[Typography.meta, Typography.tabular, { color: theme.textSecondary }]}>
                  {todaySkipped
                    ? 'Skipped (Streak Frozen)'
                    : habit.habitType === 'boolean'
                      ? todayCompleted
                        ? 'Completed'
                        : 'Pending'
                      : `${todayRecord.progress} / ${habit.progressTarget} ${habit.progressUnit}`}
                </Text>
              </View>

              {habit.habitType !== 'boolean' && (
                <ProgressBar progress={completionPercentage} color={habit.color} height={8} />
              )}

              <View style={styles.controlsRow}>
                {habit.habitType !== 'boolean' && (
                  <View style={[styles.stepperGroup, { backgroundColor: theme.subtle }]}>
                    <TouchableOpacity
                      onPress={() =>
                        updateHabitProgress(
                          habit.id,
                          effectiveTodayStr,
                          Math.max(0, todayRecord.progress - step)
                        )
                      }
                      style={[styles.stepBtn, { backgroundColor: theme.surface }]}
                    >
                      <Ionicons name="remove" size={16} color={theme.textPrimary} />
                    </TouchableOpacity>
                    <Text style={[Typography.cardTitle, Typography.tabular, { color: theme.textPrimary, paddingHorizontal: 8 }]}>
                      {todayRecord.progress}
                    </Text>
                    <TouchableOpacity
                      onPress={() =>
                        updateHabitProgress(
                          habit.id,
                          effectiveTodayStr,
                          todayRecord.progress + step
                        )
                      }
                      style={[styles.stepBtn, { backgroundColor: theme.surface }]}
                    >
                      <Ionicons name="add" size={16} color={theme.textPrimary} />
                    </TouchableOpacity>
                  </View>
                )}

                {habit.habitType === 'timer' && (
                  <AppButton
                    label="Timer"
                    variant="secondary"
                    compact
                    icon={<Ionicons name="timer-outline" size={16} color={theme.focus} />}
                    onPress={() => setTimerVisible(true)}
                  />
                )}

                {habit.habitType === 'quit' ? (
                  <AppButton
                    label={todayCompleted ? 'Log Slip' : 'Mark Clean'}
                    variant="primary"
                    accentColor={todayCompleted ? theme.detox : theme.primary}
                    onPress={async () => {
                      if (todayCompleted) {
                        await logHabitSlip(habit.id, effectiveTodayStr);
                        const rule = getActiveRuleForTrigger('quit_slip');
                        if (rule) setSlipInterventionRule(rule);
                      } else {
                        await toggleHabitComplete(habit.id, effectiveTodayStr);
                      }
                    }}
                    style={{ flex: 1 }}
                  />
                ) : (
                  <AppButton
                    label={todayCompleted ? 'Completed' : 'Mark Done'}
                    variant="primary"
                    accentColor={todayCompleted ? theme.success : habit.color}
                    icon={
                      <Ionicons
                        name={todayCompleted ? 'checkmark-circle' : 'ellipse-outline'}
                        size={18}
                        color="#FFFFFF"
                      />
                    }
                    onPress={() => toggleHabitComplete(habit.id, effectiveTodayStr)}
                    style={{ flex: 1 }}
                  />
                )}
              </View>

              <View style={styles.secondaryRow}>
                <AppButton
                  label={todaySkipped ? 'Undo Skip' : 'Skip / Freeze Streak'}
                  variant="secondary"
                  compact
                  icon={<Ionicons name="pause-circle-outline" size={15} color={theme.textSecondary} />}
                  onPress={() => {
                    if (todaySkipped) {
                      clearHabitLog(habit.id, effectiveTodayStr);
                    } else {
                      skipHabitDay(habit.id, effectiveTodayStr);
                      showToast({ message: 'Streak frozen for today', tone: 'info' });
                    }
                  }}
                  style={{ flex: 1 }}
                />
                <AppButton
                  label={todayRecord.note ? 'Edit Note' : 'Add Note'}
                  variant="secondary"
                  compact
                  icon={<Ionicons name="document-text-outline" size={15} color={theme.textSecondary} />}
                  onPress={() => openDayInspector(effectiveTodayStr)}
                  style={{ flex: 1 }}
                />
              </View>
            </AppCard>
          ) : (
            <AppCard subtle style={styles.restBanner}>
              <Ionicons name="calendar-outline" size={20} color={theme.textSecondary} />
              <Text style={[Typography.meta, { color: theme.textSecondary }]}>
                Rest day — this habit is not scheduled today.
              </Text>
            </AppCard>
          )}

          {/* 112-Day Heatmap */}
          <AppCard style={styles.sectionCard}>
            <View style={styles.sectionHeaderRow}>
              <Ionicons name="grid-outline" size={17} color={theme.textPrimary} />
              <Text style={[Typography.cardTitle, { color: theme.textPrimary }]}>
                112-Day Momentum Grid
              </Text>
            </View>
            <HeatmapGrid
              cells={heatmapCells}
              accentColor={habit.color}
              cellSize={13}
              gap={3}
              showLegend
              rangeLabel="16 weeks"
            />
          </AppCard>

          {/* Monthly Calendar with Prev/Next Month Navigation */}
          <AppCard style={styles.sectionCard}>
            <View style={styles.calHeader}>
              <TouchableOpacity
                onPress={() => shiftMonth(-1)}
                style={[styles.calNavBtn, { backgroundColor: theme.subtle }]}
                accessibilityLabel="Previous month"
              >
                <Ionicons name="chevron-back" size={18} color={theme.textPrimary} />
              </TouchableOpacity>
              <View style={{ alignItems: 'center' }}>
                <Text style={[Typography.cardTitle, { color: theme.textPrimary }]}>
                  {monthName}
                </Text>
                <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                  Tap any past or today cell to inspect
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => shiftMonth(1)}
                disabled={isViewingCurrentMonth}
                style={[
                  styles.calNavBtn,
                  { backgroundColor: theme.subtle },
                  isViewingCurrentMonth && { opacity: 0.35 },
                ]}
                accessibilityLabel="Next month"
              >
                <Ionicons name="chevron-forward" size={18} color={theme.textPrimary} />
              </TouchableOpacity>
            </View>

            <View style={styles.weekdayRow}>
              {DAYS_OF_WEEK.map((d) => (
                <Text key={d} style={[Typography.micro, styles.weekdayLbl, { color: theme.textSecondary }]}>
                  {d[0]}
                </Text>
              ))}
            </View>

            <View style={styles.calGrid}>
              {historyDays.map((item, idx) => {
                if (item === null) {
                  return <View key={`empty-${idx}`} style={styles.calEmpty} />;
                }

                let bg: string = 'transparent';
                let border: string = theme.border;
                let fg: string = theme.textPrimary;

                if (item.completed) {
                  bg = theme.primary;
                  border = theme.primary;
                  fg = '#FFFFFF';
                } else if (item.skipped) {
                  bg = theme.subtle;
                  border = theme.textSecondary + '66';
                  fg = theme.textSecondary;
                } else if (item.partial) {
                  bg = habit.color + '26';
                  border = habit.color;
                  fg = theme.textPrimary;
                } else if (item.scheduled) {
                  if (item.isToday) {
                    border = habit.color;
                  } else if (item.isPast) {
                    bg = scheme === 'dark' ? 'rgba(248, 113, 113, 0.14)' : '#FEE2E2';
                    border = theme.danger + '66';
                    fg = theme.danger;
                  }
                } else {
                  fg = theme.textSecondary;
                }

                return (
                  <TouchableOpacity
                    key={item.dateStr}
                    disabled={item.isFuture}
                    onPress={() => openDayInspector(item.dateStr)}
                    style={[
                      styles.calCell,
                      { backgroundColor: bg, borderColor: border },
                      item.isFuture && { opacity: 0.32 },
                    ]}
                  >
                    <Text
                      style={[
                        Typography.micro,
                        Typography.tabular,
                        { color: fg, fontWeight: item.isToday ? '800' : '600' },
                      ]}
                    >
                      {item.dayNum}
                    </Text>
                    {item.hasNote && (
                      <View
                        style={[
                          styles.noteDot,
                          { backgroundColor: item.completed ? '#FFFFFF' : habit.color },
                        ]}
                      />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Calendar Legend */}
            <View style={styles.legendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: theme.primary }]} />
                <Text style={[Typography.micro, { color: theme.textSecondary }]}>Done</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: habit.color + '44' }]} />
                <Text style={[Typography.micro, { color: theme.textSecondary }]}>Partial</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: theme.subtle, borderWidth: 1, borderColor: theme.textSecondary }]} />
                <Text style={[Typography.micro, { color: theme.textSecondary }]}>Skipped</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: theme.dangerSoft }]} />
                <Text style={[Typography.micro, { color: theme.textSecondary }]}>Missed</Text>
              </View>
            </View>
          </AppCard>
        </ScrollView>
      </SafeAreaView>

      {/* Day Inspector Bottom Sheet */}
      <AppBottomSheet
        visible={Boolean(inspectDateStr)}
        onClose={() => setInspectDateStr(null)}
        title={
          inspectDateStr
            ? parseLocalDate(inspectDateStr).toLocaleDateString('en-US', {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
              })
            : 'Day Inspector'
        }
        subtitle={
          inspectedRecord
            ? `Status: ${inspectedRecord.status ?? (inspectedRecord.completed ? 'completed' : 'partial')} · Progress: ${inspectedRecord.progress}/${habit.progressTarget}`
            : 'No log recorded on this date'
        }
      >
        {inspectDateStr ? (
          <View style={{ gap: Spacing.base }}>
            <View style={styles.inspectorActions}>
              <AppButton
                label="Complete"
                variant="primary"
                accentColor={theme.primary}
                compact
                onPress={async () => {
                  await updateHabitProgress(habit.id, inspectDateStr, habit.progressTarget, {
                    completed: true,
                    status: 'completed',
                    note: noteDraft.trim() || undefined,
                  });
                  setInspectDateStr(null);
                  showToast({ message: 'Date marked complete', tone: 'success' });
                }}
                style={{ flex: 1 }}
              />
              <AppButton
                label="Skip / Freeze"
                variant="secondary"
                compact
                onPress={async () => {
                  await skipHabitDay(habit.id, inspectDateStr, noteDraft.trim() || undefined);
                  setInspectDateStr(null);
                  showToast({ message: 'Streak frozen for this date', tone: 'info' });
                }}
                style={{ flex: 1 }}
              />
              <AppButton
                label="Clear"
                variant="destructive"
                compact
                onPress={async () => {
                  await clearHabitLog(habit.id, inspectDateStr);
                  setInspectDateStr(null);
                  showToast({ message: 'Log cleared', tone: 'info' });
                }}
                style={{ flex: 0.8 }}
              />
            </View>

            <AppInput
              label="Check-in Note"
              placeholder="Reflect on how this day went..."
              value={noteDraft}
              onChangeText={setNoteDraft}
              multiline
              numberOfLines={3}
              style={{ minHeight: 76, textAlignVertical: 'top' }}
            />

            <AppButton
              label="Save Note"
              variant="primary"
              accentColor={habit.color}
              onPress={async () => {
                await updateDayNote(habit.id, inspectDateStr, noteDraft);
                setInspectDateStr(null);
                showToast({ message: 'Note saved', tone: 'success' });
              }}
            />
          </View>
        ) : null}
      </AppBottomSheet>

      <HabitFormModal
        visible={editModalVisible}
        initialHabit={habit}
        onClose={() => setEditModalVisible(false)}
        onSave={async (data) => {
          await updateHabit(habit.id, data);
          showToast({ message: `Updated "${data.name}"`, tone: 'success' });
        }}
      />

      <FocusTimerModal
        visible={timerVisible}
        habit={habit}
        onClose={() => setTimerVisible(false)}
        onCompleteMinutes={async (minutesLogged, durationSeconds) => {
          const prev = habit.history[effectiveTodayStr]?.progress || 0;
          await updateHabitProgress(habit.id, effectiveTodayStr, prev + minutesLogged, {
            durationSeconds,
          });
          showToast({ message: `Logged ${minutesLogged}m focus`, tone: 'success' });
        }}
      />

      <InterventionSheet
        visible={Boolean(slipInterventionRule)}
        rule={slipInterventionRule}
        salutation={settings.profile.salutation}
        userName={settings.profile.name}
        hapticsEnabled={settings.hapticsEnabled}
        safeActionLabel="Reset & Continue"
        overrideActionLabel="Open Shield Settings"
        onSelectAlternative={(alt) => {
          showToast({ message: `Next step: ${alt}`, tone: 'info' });
        }}
        onKeepSafe={async () => {
          if (slipInterventionRule) await recordInterventionTrigger(slipInterventionRule.id);
          setSlipInterventionRule(null);
        }}
        onConfirmOverride={async () => {
          if (slipInterventionRule) await recordInterventionTrigger(slipInterventionRule.id);
          setSlipInterventionRule(null);
          router.navigate('/focus' as any);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
    gap: Spacing.sm,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 6,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.base,
  },
  identityCard: {
    alignItems: 'center',
    gap: Spacing.xs + 2,
  },
  heroIcon: {
    width: 64,
    height: 64,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  metricCard: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  rewardSectionCard: {
    gap: Spacing.xs,
  },
  todayCard: {
    gap: Spacing.md,
  },
  todayHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  stepperGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 4,
    borderRadius: Radius.md,
  },
  stepBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  restBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  sectionCard: {
    gap: Spacing.md,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  calHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  calNavBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekdayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  weekdayLbl: {
    width: '13.5%',
    textAlign: 'center',
  },
  calGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  calEmpty: {
    width: '13%',
    aspectRatio: 1,
  },
  calCell: {
    width: '13%',
    aspectRatio: 1,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginTop: 2,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
    paddingTop: 4,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 3,
  },
  inspectorActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
});
