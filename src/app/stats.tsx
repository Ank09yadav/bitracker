import React, { useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { HeatmapGrid, buildDateCellsForRange } from '@/components/heatmap-grid';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useHabits, type Habit, type TimeOfDay } from '@/context/habits-context';
import { useTheme } from '@/hooks/use-theme';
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
  const { activeHabits, habits, effectiveTodayStr } = useHabits();
  const theme = useTheme();
  const [timeRange, setTimeRange] = useState<'week' | 'month' | 'year'>('week');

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

  // Streaks across all habits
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

  // Best day of week in active window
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
      if (scheduledByDow[d] > 0) {
        const rate = completedByDow[d] / scheduledByDow[d];
        if (rate > bestRate) {
          bestRate = rate;
          bestIndex = d;
        }
      }
    }

    return {
      dayName: bestIndex >= 0 ? DAYS_SHORT[bestIndex] : 'N/A',
      ratePct: bestRate >= 0 ? Math.round(bestRate * 100) : 0,
    };
  }, [activeHabits, effectiveTodayStr, rangeDays]);

  // Bar Chart buckets depending on timeRange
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
      // 4 weekly buckets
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
      // Last 6 months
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

  // 24-week GitHub-style Contribution Heatmap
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

  // Strongest Time-of-Day window insight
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

    return bestSlot
      ? `${TIME_LABELS[bestSlot]} routines (${Math.round(bestAvg)}% avg strength)`
      : 'Add habits to unlock routine insights';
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

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <View style={styles.header}>
          <ThemedText type="subtitle" style={styles.title}>
            Stats & Insights
          </ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.subtitle}>
            100% real on-device consistency metrics
          </ThemedText>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {/* Time range selector */}
          <View style={styles.rangeSelector}>
            {(['week', 'month', 'year'] as const).map((range) => {
              const active = timeRange === range;
              return (
                <TouchableOpacity
                  key={range}
                  onPress={() => setTimeRange(range)}
                  style={[
                    styles.rangeButton,
                    active && { backgroundColor: theme.text },
                  ]}
                >
                  <ThemedText
                    style={[
                      styles.rangeText,
                      { color: active ? theme.background : theme.textSecondary },
                    ]}
                  >
                    {range === 'week' ? 'Week' : range === 'month' ? 'Month' : 'Year'}
                  </ThemedText>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Key Stats Cards Grid */}
          <View style={styles.statsGrid}>
            <ThemedView type="backgroundElement" style={styles.statCard}>
              <View style={styles.statCardHeader}>
                <ThemedText themeColor="textSecondary" style={styles.statLabel}>
                  Completion Rate
                </ThemedText>
                <Ionicons name="analytics" color="#14b8a6" size={15} />
              </View>
              <ThemedText style={styles.statValue}>{computePeriodStats.current.rate}%</ThemedText>
              <ThemedText themeColor="textSecondary" style={styles.statSubText}>
                {deltaLabel}
              </ThemedText>
            </ThemedView>

            <ThemedView type="backgroundElement" style={styles.statCard}>
              <View style={styles.statCardHeader}>
                <ThemedText themeColor="textSecondary" style={styles.statLabel}>
                  Top Streak
                </ThemedText>
                <Ionicons name="flame" color="#f97316" size={15} />
              </View>
              <ThemedText style={styles.statValue}>{streakSummary.bestCurrent}</ThemedText>
              <ThemedText themeColor="textSecondary" style={styles.statSubText}>
                Best record: {streakSummary.bestLongest}
              </ThemedText>
            </ThemedView>

            <ThemedView type="backgroundElement" style={styles.statCard}>
              <View style={styles.statCardHeader}>
                <ThemedText themeColor="textSecondary" style={styles.statLabel}>
                  Completed
                </ThemedText>
                <Ionicons name="checkmark-circle" color="#10b981" size={15} />
              </View>
              <ThemedText style={styles.statValue}>{computePeriodStats.current.completed}</ThemedText>
              <ThemedText themeColor="textSecondary" style={styles.statSubText}>
                of {computePeriodStats.current.scheduled} scheduled
              </ThemedText>
            </ThemedView>

            <ThemedView type="backgroundElement" style={styles.statCard}>
              <View style={styles.statCardHeader}>
                <ThemedText themeColor="textSecondary" style={styles.statLabel}>
                  Avg Strength
                </ThemedText>
                <Ionicons name="fitness" color="#6366f1" size={15} />
              </View>
              <ThemedText style={styles.statValue}>{streakSummary.avgStrength}%</ThemedText>
              <ThemedText themeColor="textSecondary" style={styles.statSubText}>
                Best day: {bestDayStats.dayName} ({bestDayStats.ratePct}%)
              </ThemedText>
            </ThemedView>
          </View>

          {/* Insight Callout */}
          <ThemedView type="backgroundElement" style={styles.insightBanner}>
            <Ionicons name="bulb-outline" size={18} color="#eab308" />
            <View style={{ flex: 1 }}>
              <ThemedText style={styles.insightTitle}>Strongest Focus Window</ThemedText>
              <ThemedText themeColor="textSecondary" style={styles.insightText}>
                {timeOfDayInsight}
              </ThemedText>
            </View>
          </ThemedView>

          {/* Bar Chart */}
          <ThemedView type="backgroundElement" style={styles.chartSection}>
            <View style={styles.sectionHeader}>
              <View>
                <ThemedText style={styles.sectionTitle}>
                  {timeRange === 'week'
                    ? 'Past 7 Days'
                    : timeRange === 'month'
                      ? 'Past 4 Weeks'
                      : 'Past 6 Months'}
                </ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.sectionSubTitle}>
                  Completion percentage per interval
                </ThemedText>
              </View>
              <Ionicons name="bar-chart" color={theme.textSecondary} size={16} />
            </View>

            <View style={styles.barChartContainer}>
              {chartBuckets.buckets.map((item, index) => (
                <View key={`${item.label}-${index}`} style={styles.chartCol}>
                  <ThemedText themeColor="textSecondary" style={styles.barValueLabel}>
                    {item.rate}%
                  </ThemedText>
                  <View style={styles.barTrack}>
                    <View style={[styles.barFill, { height: `${item.rate}%` }]} />
                  </View>
                  <ThemedText themeColor="textSecondary" style={styles.barLabel}>
                    {item.label}
                  </ThemedText>
                </View>
              ))}
            </View>
            <View style={styles.chartFooter}>
              <ThemedText themeColor="textSecondary" style={styles.chartFooterText}>
                Lowest: {chartBuckets.lowest.label} ({chartBuckets.lowest.rate}%)
              </ThemedText>
              <ThemedText themeColor="textSecondary" style={styles.chartFooterText}>
                Highest: {chartBuckets.highest.label} ({chartBuckets.highest.rate}%)
              </ThemedText>
            </View>
          </ThemedView>

          {/* 24-Week Contribution Heatmap */}
          <ThemedView type="backgroundElement" style={styles.chartSection}>
            <View style={styles.sectionHeader}>
              <View>
                <ThemedText style={styles.sectionTitle}>24-Week Consistency Grid</ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.sectionSubTitle}>
                  Overall daily completion intensity
                </ThemedText>
              </View>
              <Ionicons name="grid" color={theme.textSecondary} size={16} />
            </View>

            <HeatmapGrid
              cells={yearlyHeatmapCells}
              accentColor="#10b981"
              cellSize={13}
              gap={3}
            />
          </ThemedView>

          {/* Habit Breakdown */}
          <ThemedView type="backgroundElement" style={styles.chartSection}>
            <View style={styles.sectionHeader}>
              <View>
                <ThemedText style={styles.sectionTitle}>Habit Breakdown</ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.sectionSubTitle}>
                  Rate in selected period • Habit Strength %
                </ThemedText>
              </View>
              <Ionicons name="list" color={theme.textSecondary} size={16} />
            </View>

            {activeHabits.length === 0 ? (
              <ThemedText themeColor="textSecondary" style={{ fontSize: 13 }}>
                No active habits yet. Add habits to see per-habit analytics.
              </ThemedText>
            ) : (
              <View style={styles.breakdownList}>
                {activeHabits.map((habit) => {
                  const rate = getHabitPeriodRate(habit);
                  return (
                    <View key={habit.id} style={styles.breakdownRow}>
                      <View style={styles.breakdownMeta}>
                        <ThemedText style={styles.breakdownName} numberOfLines={1}>
                          {habit.icon} {habit.name}
                        </ThemedText>
                        <ThemedText style={styles.breakdownRate}>
                          {rate}% • 💪 {habit.habitStrength}%
                        </ThemedText>
                      </View>
                      <View style={styles.progressTrack}>
                        <View
                          style={[
                            styles.progressBar,
                            { width: `${rate}%`, backgroundColor: habit.color },
                          ]}
                        />
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </ThemedView>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1 },
  header: { paddingHorizontal: Spacing.four, paddingVertical: Spacing.three },
  title: { fontWeight: '800' },
  subtitle: { fontSize: 13, marginTop: 2, fontWeight: '500' },
  scrollContent: {
    paddingHorizontal: Spacing.four,
    paddingBottom: BottomTabInset + Spacing.six,
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    width: '100%',
  },
  rangeSelector: {
    flexDirection: 'row',
    borderRadius: 16,
    backgroundColor: 'rgba(148, 163, 184, 0.08)',
    padding: Spacing.one,
    marginBottom: Spacing.four,
  },
  rangeButton: { flex: 1, paddingVertical: Spacing.two, borderRadius: 12, alignItems: 'center' },
  rangeText: { fontSize: 14, fontWeight: '700' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three, marginBottom: Spacing.three },
  statCard: { flex: 1, minWidth: '45%', borderRadius: 24, padding: Spacing.four },
  statCardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  statLabel: { fontSize: 12, fontWeight: '600' },
  statValue: { fontSize: 24, fontWeight: '800', marginVertical: 4 },
  statSubText: { fontSize: 11, fontWeight: '500' },
  insightBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderRadius: 20,
    padding: Spacing.three + 2,
    marginBottom: Spacing.four,
  },
  insightTitle: { fontSize: 13, fontWeight: '800' },
  insightText: { fontSize: 12, fontWeight: '500', marginTop: 2 },
  chartSection: { borderRadius: 28, padding: Spacing.four, marginBottom: Spacing.four },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: Spacing.three },
  sectionTitle: { fontSize: 16, fontWeight: '800' },
  sectionSubTitle: { fontSize: 12, marginTop: 2, fontWeight: '500' },
  barChartContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    height: 150,
    paddingVertical: Spacing.two,
  },
  chartCol: { alignItems: 'center', flex: 1 },
  barValueLabel: { fontSize: 9, fontWeight: '700', marginBottom: 4 },
  barTrack: {
    width: 26,
    height: 100,
    backgroundColor: 'rgba(148, 163, 184, 0.1)',
    borderRadius: 8,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: { backgroundColor: '#10b981', borderRadius: 8, width: '100%' },
  barLabel: { fontSize: 10, fontWeight: '600', marginTop: Spacing.two },
  chartFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.three,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 163, 184, 0.08)',
    paddingTop: Spacing.two,
  },
  chartFooterText: { fontSize: 11, fontWeight: '600' },
  breakdownList: { gap: Spacing.three },
  breakdownRow: { gap: Spacing.one + 2 },
  breakdownMeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.two },
  breakdownName: { fontSize: 14, fontWeight: '700', flex: 1 },
  breakdownRate: { fontSize: 12, fontWeight: '800' },
  progressTrack: { height: 8, borderRadius: 4, backgroundColor: 'rgba(148, 163, 184, 0.1)', overflow: 'hidden' },
  progressBar: { height: '100%', borderRadius: 4 },
});
