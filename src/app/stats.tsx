import React, { useEffect, useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { HeatmapGrid, buildDateCellsForRange } from '@/components/heatmap-grid';
import { AppCard } from '@/components/ui/app-card';
import { AppHeader } from '@/components/ui/app-header';
import { EmptyState } from '@/components/ui/empty-state';
import { ProgressBar } from '@/components/ui/progress-bar';
import { StatusPill } from '@/components/ui/status-pill';
import {
  BottomTabInset,
  MaxContentWidth,
  Radius,
  Spacing,
  Typography,
} from '@/constants/theme';
import { useHabits, type Habit, type TimeOfDay } from '@/context/habits-context';
import { useTheme } from '@/hooks/use-theme';
import { getNoShortsBlockedCount, isNoShortsNativeSupported } from '@/services/no-shorts';
import {
  addDays,
  formatLocalDate,
  isHabitScheduledOnFrequency,
  parseLocalDate,
} from '@/utils/date';
import { isRecordCompleted, isRecordSkipped } from '@/utils/scoring';

const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const TIME_LABELS: Record<TimeOfDay, string> = {
  morning: 'Morning',
  afternoon: 'Workday',
  evening: 'Evening',
  anytime: 'Anytime',
};

export default function StatsScreen() {
  const { activeHabits, habits, settings, focusSessions, effectiveTodayStr } = useHabits();
  const theme = useTheme();
  const router = useRouter();
  const [timeRange, setTimeRange] = useState<'week' | 'month' | 'year'>('week');
  const [shortsBlockedCount, setShortsBlockedCount] = useState<number | null>(null);

  useEffect(() => {
    if (isNoShortsNativeSupported()) {
      getNoShortsBlockedCount().then(setShortsBlockedCount).catch(() => {});
    }
  }, []);

  const rangeDays = timeRange === 'week' ? 7 : timeRange === 'month' ? 30 : 365;
  const todayDate = useMemo(() => parseLocalDate(effectiveTodayStr), [effectiveTodayStr]);

  const computePeriodStats = useMemo(() => {
    const evaluateWindow = (endStr: string, days: number) => {
      let scheduled = 0;
      let completed = 0;
      for (let i = 0; i < days; i++) {
        const dateStr = addDays(endStr, -i);
        const d = parseLocalDate(dateStr);
        habits.forEach((h) => {
          if (h.isArchived && h.createdAt.slice(0, 10) > dateStr) return;
          if (!h.isArchived && isHabitScheduledOnFrequency(h.frequency, d, h.createdAt)) {
            const rec = h.history[dateStr];
            if (isRecordSkipped(rec)) return;
            scheduled++;
            if (isRecordCompleted(h, rec)) completed++;
          }
        });
      }
      const rate = scheduled > 0 ? Math.round((completed / scheduled) * 100) : 0;
      return { scheduled, completed, rate };
    };

    const current = evaluateWindow(effectiveTodayStr, rangeDays);
    const previous = evaluateWindow(addDays(effectiveTodayStr, -rangeDays), rangeDays);
    const delta = previous.scheduled > 0 ? current.rate - previous.rate : 0;

    return { current, previous, delta };
  }, [habits, effectiveTodayStr, rangeDays]);

  const todayAndWeekProgress = useMemo(() => {
    let doneToday = 0;
    let schedToday = 0;
    activeHabits.forEach((h) => {
      if (isHabitScheduledOnFrequency(h.frequency, todayDate, h.createdAt)) {
        const rec = h.history[effectiveTodayStr];
        if (!isRecordSkipped(rec)) schedToday++;
        if (isRecordCompleted(h, rec)) doneToday++;
      }
    });

    let doneWeek = 0;
    let schedWeek = 0;
    for (let i = 0; i < 7; i++) {
      const dateStr = addDays(effectiveTodayStr, -i);
      const d = parseLocalDate(dateStr);
      activeHabits.forEach((h) => {
        if (isHabitScheduledOnFrequency(h.frequency, d, h.createdAt)) {
          const rec = h.history[dateStr];
          if (!isRecordSkipped(rec)) schedWeek++;
          if (isRecordCompleted(h, rec)) doneWeek++;
        }
      });
    }

    const dailyTarget = settings.dailyGoalTarget > 0 ? settings.dailyGoalTarget : schedToday;
    const weeklyTarget = settings.weeklyObjective > 0 ? settings.weeklyObjective : schedWeek;

    return {
      doneToday,
      dailyTarget,
      dailyPct: dailyTarget > 0 ? Math.min(100, Math.round((doneToday / dailyTarget) * 100)) : 0,
      doneWeek,
      weeklyTarget,
      weeklyPct: weeklyTarget > 0 ? Math.min(100, Math.round((doneWeek / weeklyTarget) * 100)) : 0,
    };
  }, [activeHabits, effectiveTodayStr, todayDate, settings.dailyGoalTarget, settings.weeklyObjective]);

  const streakSummary = useMemo(() => {
    let bestCurrent = 0;
    let bestLongest = 0;
    let avgStrength = 0;

    activeHabits.forEach((h) => {
      if (h.streakCount > bestCurrent) bestCurrent = h.streakCount;
      if (h.longestStreak > bestLongest) bestLongest = h.longestStreak;
      avgStrength += h.habitStrength;
    });

    return {
      bestCurrent,
      bestLongest,
      avgStrength: activeHabits.length > 0 ? Math.round(avgStrength / activeHabits.length) : 0,
    };
  }, [activeHabits]);

  const bestDayStats = useMemo(() => {
    const scheduledByDow = Array(7).fill(0);
    const completedByDow = Array(7).fill(0);
    const lookback = Math.max(30, rangeDays);

    for (let i = 0; i < lookback; i++) {
      const dateStr = addDays(effectiveTodayStr, -i);
      const d = parseLocalDate(dateStr);
      const dow = d.getDay();
      activeHabits.forEach((h) => {
        if (isHabitScheduledOnFrequency(h.frequency, d, h.createdAt)) {
          const rec = h.history[dateStr];
          if (isRecordSkipped(rec)) return;
          scheduledByDow[dow]++;
          if (isRecordCompleted(h, rec)) completedByDow[dow]++;
        }
      });
    }

    let bestIndex = -1;
    let bestRate = -1;
    for (let d = 0; d < 7; d++) {
      if (scheduledByDow[d] > 0 && completedByDow[d] > 0) {
        const rate = completedByDow[d] / scheduledByDow[d];
        if (rate > bestRate) {
          bestRate = rate;
          bestIndex = d;
        }
      }
    }

    return {
      dayName: bestIndex >= 0 ? DAYS_SHORT[bestIndex] : 'Not enough data',
      ratePct: bestRate >= 0 ? Math.round(bestRate * 100) : null,
    };
  }, [activeHabits, effectiveTodayStr, rangeDays]);

  const chartBuckets = useMemo(() => {
    const buckets: { label: string; rate: number }[] = [];

    if (timeRange === 'week') {
      for (let i = 6; i >= 0; i--) {
        const dateStr = addDays(effectiveTodayStr, -i);
        const d = parseLocalDate(dateStr);
        let sched = 0;
        let done = 0;
        activeHabits.forEach((h) => {
          if (isHabitScheduledOnFrequency(h.frequency, d, h.createdAt)) {
            const rec = h.history[dateStr];
            if (isRecordSkipped(rec)) return;
            sched++;
            if (isRecordCompleted(h, rec)) done++;
          }
        });
        buckets.push({
          label: DAYS_SHORT[d.getDay()],
          rate: sched > 0 ? Math.round((done / sched) * 100) : 0,
        });
      }
    } else if (timeRange === 'month') {
      for (let w = 3; w >= 0; w--) {
        let sched = 0;
        let done = 0;
        for (let dOffset = 0; dOffset < 7; dOffset++) {
          const dateStr = addDays(effectiveTodayStr, -(w * 7 + dOffset));
          const d = parseLocalDate(dateStr);
          activeHabits.forEach((h) => {
            if (isHabitScheduledOnFrequency(h.frequency, d, h.createdAt)) {
              const rec = h.history[dateStr];
              if (isRecordSkipped(rec)) return;
              sched++;
              if (isRecordCompleted(h, rec)) done++;
            }
          });
        }
        buckets.push({
          label: w === 0 ? 'This Wk' : `W-${w}`,
          rate: sched > 0 ? Math.round((done / sched) * 100) : 0,
        });
      }
    } else {
      for (let m = 5; m >= 0; m--) {
        const ref = new Date(todayDate.getFullYear(), todayDate.getMonth() - m, 1);
        const year = ref.getFullYear();
        const month = ref.getMonth();
        const daysInMo = new Date(year, month + 1, 0).getDate();
        let sched = 0;
        let done = 0;
        for (let day = 1; day <= daysInMo; day++) {
          const d = new Date(year, month, day);
          const dateStr = formatLocalDate(d);
          if (dateStr > effectiveTodayStr) break;
          activeHabits.forEach((h) => {
            if (isHabitScheduledOnFrequency(h.frequency, d, h.createdAt)) {
              const rec = h.history[dateStr];
              if (isRecordSkipped(rec)) return;
              sched++;
              if (isRecordCompleted(h, rec)) done++;
            }
          });
        }
        buckets.push({
          label: ref.toLocaleDateString('en-US', { month: 'short' }),
          rate: sched > 0 ? Math.round((done / sched) * 100) : 0,
        });
      }
    }

    const sorted = [...buckets].sort((a, b) => a.rate - b.rate);
    return {
      buckets,
      lowest: sorted[0] ?? { label: '—', rate: 0 },
      highest: sorted[sorted.length - 1] ?? { label: '—', rate: 0 },
    };
  }, [activeHabits, effectiveTodayStr, timeRange, todayDate]);

  const focusSummary = useMemo(() => {
    const cutoffStr = addDays(effectiveTodayStr, -(rangeDays - 1));
    const inPeriod = focusSessions.filter((s) => s.endedAt.slice(0, 10) >= cutoffStr);
    return {
      sessionsCount: inPeriod.length,
      minutesTotal: inPeriod.reduce((acc, s) => acc + s.durationMinutes, 0),
    };
  }, [focusSessions, effectiveTodayStr, rangeDays]);

  const yearlyHeatmapCells = useMemo(
    () =>
      buildDateCellsForRange(effectiveTodayStr, 168, (dateStr) => {
        if (activeHabits.length === 0) return 0;
        const d = parseLocalDate(dateStr);
        let sched = 0;
        let done = 0;
        activeHabits.forEach((h) => {
          if (isHabitScheduledOnFrequency(h.frequency, d, h.createdAt)) {
            const rec = h.history[dateStr];
            if (isRecordSkipped(rec)) return;
            sched++;
            if (isRecordCompleted(h, rec)) done++;
          }
        });
        return sched > 0 ? done / sched : 0;
      }),
    [activeHabits, effectiveTodayStr]
  );

  const timeOfDayInsight = useMemo(() => {
    const groups: Record<TimeOfDay, { sum: number; count: number }> = {
      morning: { sum: 0, count: 0 },
      afternoon: { sum: 0, count: 0 },
      evening: { sum: 0, count: 0 },
      anytime: { sum: 0, count: 0 },
    };
    activeHabits.forEach((h) => {
      groups[h.timeOfDay].sum += h.habitStrength;
      groups[h.timeOfDay].count += 1;
    });

    let bestSlot: TimeOfDay | null = null;
    let bestAvg = -1;
    (Object.keys(groups) as TimeOfDay[]).forEach((slot) => {
      if (groups[slot].count > 0) {
        const avg = groups[slot].sum / groups[slot].count;
        if (avg > bestAvg) {
          bestAvg = avg;
          bestSlot = slot;
        }
      }
    });

    return bestSlot && bestAvg > 0
      ? `${TIME_LABELS[bestSlot]} routines (${Math.round(bestAvg)}% avg strength)`
      : 'Complete a few days of tracking to unlock routine insights';
  }, [activeHabits]);

  const getHabitPeriodRate = (habit: Habit) => {
    let scheduled = 0;
    let completed = 0;
    for (let i = 0; i < rangeDays; i++) {
      const dateStr = addDays(effectiveTodayStr, -i);
      const d = parseLocalDate(dateStr);
      if (isHabitScheduledOnFrequency(habit.frequency, d, habit.createdAt)) {
        const rec = habit.history[dateStr];
        if (isRecordSkipped(rec)) continue;
        scheduled++;
        if (isRecordCompleted(habit, rec)) completed++;
      }
    }
    return scheduled > 0 ? Math.round((completed / scheduled) * 100) : 0;
  };

  const deltaLabel =
    computePeriodStats.previous.scheduled > 0
      ? `${computePeriodStats.delta >= 0 ? '+' : ''}${computePeriodStats.delta}% vs prior ${timeRange}`
      : 'First period tracked';

  const hasAnyLogs = useMemo(
    () => habits.some((h) => Object.keys(h.history).length > 0),
    [habits]
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.canvas }]}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <AppHeader
          title="Stats & Insights"
          subtitle="100% real on-device consistency metrics"
        />

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: BottomTabInset + Spacing.xl },
          ]}
        >
          {activeHabits.length === 0 ? (
            <EmptyState
              icon={<Ionicons name="stats-chart-outline" size={28} color={theme.primary} />}
              title="Tracking has not started yet"
              description="Create or install your first habits to see real streaks, strength trends, and your 24-week heatmap."
              primaryActionLabel="Go to Habits"
              onPrimaryAction={() => router.navigate('/habits' as any)}
            />
          ) : (
            <>
              {/* Segmented Time Range */}
              <View style={[styles.rangeSelector, { backgroundColor: theme.subtle }]}>
                {(['week', 'month', 'year'] as const).map((range) => {
                  const active = timeRange === range;
                  return (
                    <TouchableOpacity
                      key={range}
                      onPress={() => setTimeRange(range)}
                      style={[
                        styles.rangeButton,
                        active && { backgroundColor: theme.surface },
                      ]}
                    >
                      <Text
                        style={[
                          Typography.meta,
                          { color: active ? theme.textPrimary : theme.textSecondary },
                        ]}
                      >
                        {range === 'week' ? 'Week' : range === 'month' ? 'Month' : 'Year'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {!hasAnyLogs && (
                <StatusPill
                  label="No completions logged yet — complete your first habit on Today"
                  tone="neutral"
                  style={{ alignSelf: 'flex-start' }}
                />
              )}

              {/* 2x2 KPI Cards */}
              <View style={styles.statsGrid}>
                <AppCard style={styles.statCard}>
                  <View style={styles.statTop}>
                    <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                      Completion Rate
                    </Text>
                    <Ionicons name="analytics" size={16} color={theme.primary} />
                  </View>
                  <Text style={[Typography.screenTitle, Typography.tabular, { color: theme.textPrimary }]}>
                    {computePeriodStats.current.rate}%
                  </Text>
                  <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                    {deltaLabel}
                  </Text>
                </AppCard>

                <AppCard style={styles.statCard}>
                  <View style={styles.statTop}>
                    <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                      Top Streak
                    </Text>
                    <Ionicons name="flame" size={16} color="#F97316" />
                  </View>
                  <Text style={[Typography.screenTitle, Typography.tabular, { color: theme.textPrimary }]}>
                    {streakSummary.bestCurrent}
                  </Text>
                  <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                    Best record: {streakSummary.bestLongest}
                  </Text>
                </AppCard>

                <AppCard style={styles.statCard}>
                  <View style={styles.statTop}>
                    <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                      Completed
                    </Text>
                    <Ionicons name="checkmark-circle" size={16} color={theme.success} />
                  </View>
                  <Text style={[Typography.screenTitle, Typography.tabular, { color: theme.textPrimary }]}>
                    {computePeriodStats.current.completed}
                  </Text>
                  <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                    of {computePeriodStats.current.scheduled} scheduled
                  </Text>
                </AppCard>

                <AppCard style={styles.statCard}>
                  <View style={styles.statTop}>
                    <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                      Avg Strength
                    </Text>
                    <Ionicons name="fitness" size={16} color={theme.focus} />
                  </View>
                  <Text style={[Typography.screenTitle, Typography.tabular, { color: theme.textPrimary }]}>
                    {streakSummary.avgStrength}%
                  </Text>
                  <Text style={[Typography.micro, { color: theme.textSecondary }]} numberOfLines={1}>
                    {bestDayStats.ratePct !== null
                      ? `Best day: ${bestDayStats.dayName} (${bestDayStats.ratePct}%)`
                      : bestDayStats.dayName}
                  </Text>
                </AppCard>
              </View>

              {/* Goal Progress Card */}
              <AppCard style={styles.sectionCard}>
                <View style={styles.sectionHeader}>
                  <View>
                    <Text style={[Typography.cardTitle, { color: theme.textPrimary }]}>
                      Goal Progress
                    </Text>
                    <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                      {settings.dailyGoalTarget > 0 || settings.weeklyObjective > 0
                        ? 'Based on your custom Targets in Profile'
                        : 'Auto-matched to your scheduled habits'}
                    </Text>
                  </View>
                  <Ionicons name="flag-outline" size={18} color={theme.primary} />
                </View>

                <View style={styles.goalRow}>
                  <View style={styles.goalLabelRow}>
                    <Text style={[Typography.meta, { color: theme.textPrimary }]}>
                      Daily Target
                    </Text>
                    <Text style={[Typography.meta, Typography.tabular, { color: theme.primary }]}>
                      {todayAndWeekProgress.doneToday} / {todayAndWeekProgress.dailyTarget} (
                      {todayAndWeekProgress.dailyPct}%)
                    </Text>
                  </View>
                  <ProgressBar progress={todayAndWeekProgress.dailyPct} color={theme.primary} height={7} />
                </View>

                <View style={styles.goalRow}>
                  <View style={styles.goalLabelRow}>
                    <Text style={[Typography.meta, { color: theme.textPrimary }]}>
                      Weekly Objective
                    </Text>
                    <Text style={[Typography.meta, Typography.tabular, { color: theme.focus }]}>
                      {todayAndWeekProgress.doneWeek} / {todayAndWeekProgress.weeklyTarget} (
                      {todayAndWeekProgress.weeklyPct}%)
                    </Text>
                  </View>
                  <ProgressBar progress={todayAndWeekProgress.weeklyPct} color={theme.focus} height={7} />
                </View>
              </AppCard>

              {/* Strongest Time-of-Day Insight */}
              <AppCard style={styles.insightCard}>
                <View style={[styles.insightIcon, { backgroundColor: theme.rewardSoft }]}>
                  <Ionicons name="bulb-outline" size={18} color={theme.reward} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[Typography.cardTitle, { fontSize: 15, color: theme.textPrimary }]}>
                    Strongest Routine Window
                  </Text>
                  <Text style={[Typography.meta, { color: theme.textSecondary, marginTop: 2 }]}>
                    {timeOfDayInsight}
                  </Text>
                </View>
              </AppCard>

              {/* Bar Chart */}
              <AppCard style={styles.sectionCard}>
                <View style={styles.sectionHeader}>
                  <View>
                    <Text style={[Typography.cardTitle, { color: theme.textPrimary }]}>
                      {timeRange === 'week'
                        ? 'Past 7 Days'
                        : timeRange === 'month'
                          ? 'Past 4 Weeks'
                          : 'Past 6 Months'}
                    </Text>
                    <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                      Completion percentage per interval
                    </Text>
                  </View>
                  <Ionicons name="bar-chart" size={17} color={theme.textSecondary} />
                </View>

                <View style={styles.barChartContainer}>
                  {chartBuckets.buckets.map((item, index) => (
                    <View key={`${item.label}-${index}`} style={styles.chartCol}>
                      <Text style={[Typography.micro, Typography.tabular, { color: theme.textSecondary, fontSize: 10, marginBottom: 4 }]}>
                        {item.rate}%
                      </Text>
                      <View style={[styles.barTrack, { backgroundColor: theme.subtle }]}>
                        <View
                          style={[
                            styles.barFill,
                            {
                              height: `${item.rate}%`,
                              backgroundColor: theme.primary,
                            },
                          ]}
                        />
                      </View>
                      <Text style={[Typography.micro, { color: theme.textSecondary, marginTop: 6, fontSize: 10 }]}>
                        {item.label}
                      </Text>
                    </View>
                  ))}
                </View>

                <View style={[styles.chartFooter, { borderTopColor: theme.border }]}>
                  <Text style={[Typography.micro, Typography.tabular, { color: theme.textSecondary }]}>
                    Lowest: {chartBuckets.lowest.label} ({chartBuckets.lowest.rate}%)
                  </Text>
                  <Text style={[Typography.micro, Typography.tabular, { color: theme.textSecondary }]}>
                    Peak: {chartBuckets.highest.label} ({chartBuckets.highest.rate}%)
                  </Text>
                </View>
              </AppCard>

              {/* Focus & Detox Summary */}
              <View style={styles.twoColRow}>
                <AppCard style={styles.statCard}>
                  <View style={styles.statTop}>
                    <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                      Focus Time
                    </Text>
                    <Ionicons name="timer-outline" size={16} color={theme.focus} />
                  </View>
                  <Text style={[Typography.sectionTitle, Typography.tabular, { color: theme.textPrimary }]}>
                    {focusSummary.minutesTotal}m
                  </Text>
                  <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                    {focusSummary.sessionsCount} session{focusSummary.sessionsCount === 1 ? '' : 's'} in period
                  </Text>
                </AppCard>

                <AppCard style={styles.statCard}>
                  <View style={styles.statTop}>
                    <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                      Shorts Blocked
                    </Text>
                    <Ionicons name="shield-checkmark-outline" size={16} color={theme.detox} />
                  </View>
                  <Text style={[Typography.sectionTitle, Typography.tabular, { color: theme.textPrimary }]}>
                    {shortsBlockedCount !== null ? shortsBlockedCount : '—'}
                  </Text>
                  <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                    {shortsBlockedCount !== null ? 'Total blocked on-device' : 'Android build only'}
                  </Text>
                </AppCard>
              </View>

              {/* 24-Week Overall Heatmap */}
              <AppCard style={styles.sectionCard}>
                <View style={styles.sectionHeader}>
                  <View>
                    <Text style={[Typography.cardTitle, { color: theme.textPrimary }]}>
                      24-Week Consistency Grid
                    </Text>
                    <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                      Overall daily completion intensity (168 days)
                    </Text>
                  </View>
                  <Ionicons name="grid" size={17} color={theme.textSecondary} />
                </View>

                <HeatmapGrid
                  cells={yearlyHeatmapCells}
                  accentColor={theme.primary}
                  cellSize={13}
                  gap={3}
                  showLegend
                  rangeLabel="Last 24 weeks"
                />
              </AppCard>

              {/* Per-Habit Breakdown */}
              <AppCard style={styles.sectionCard}>
                <View style={styles.sectionHeader}>
                  <View>
                    <Text style={[Typography.cardTitle, { color: theme.textPrimary }]}>
                      Habit Breakdown
                    </Text>
                    <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                      Period rate · Habit Strength
                    </Text>
                  </View>
                  <Ionicons name="list" size={17} color={theme.textSecondary} />
                </View>

                <View style={{ gap: Spacing.md }}>
                  {activeHabits.map((habit) => {
                    const rate = getHabitPeriodRate(habit);
                    return (
                      <TouchableOpacity
                        key={habit.id}
                        activeOpacity={0.75}
                        onPress={() => router.navigate(`/habit/${habit.id}` as any)}
                        style={{ gap: 6 }}
                      >
                        <View style={styles.goalLabelRow}>
                          <Text
                            style={[Typography.meta, { color: theme.textPrimary, flex: 1 }]}
                            numberOfLines={1}
                          >
                            {habit.icon} {habit.name}
                          </Text>
                          <Text style={[Typography.micro, Typography.tabular, { color: theme.textSecondary }]}>
                            {rate}% · 💪 {habit.habitStrength}%
                          </Text>
                        </View>
                        <ProgressBar progress={rate} color={habit.color} height={7} />
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </AppCard>
            </>
          )}
        </ScrollView>
      </SafeAreaView>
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
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.base,
  },
  rangeSelector: {
    flexDirection: 'row',
    borderRadius: Radius.md,
    padding: 4,
    gap: 4,
  },
  rangeButton: {
    flex: 1,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.sm,
    alignItems: 'center',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  statCard: {
    flex: 1,
    minWidth: '45%',
    gap: 4,
  },
  statTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionCard: {
    gap: Spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  goalRow: {
    gap: 6,
  },
  goalLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  insightCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  insightIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barChartContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    height: 150,
    paddingVertical: Spacing.xs,
  },
  chartCol: {
    alignItems: 'center',
    flex: 1,
  },
  barTrack: {
    width: 26,
    height: 98,
    borderRadius: 8,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    borderRadius: 8,
    width: '100%',
  },
  chartFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
  },
});
