import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';
import { useRouter } from 'expo-router';

import { AvatarBadge } from '@/components/avatar-badge';
import { FocusTimerModal } from '@/components/focus-timer-modal';
import { StarterPackModal } from '@/components/starter-pack-modal';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { STARTER_PACKS, type StarterPack } from '@/constants/presets';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useHabits, type Habit, type TimeOfDay } from '@/context/habits-context';
import { useActiveColorScheme, useTheme } from '@/hooks/use-theme';
import {
  getPastNDays,
  isHabitScheduledOnFrequency,
  parseLocalDate,
} from '@/utils/date';
import { isRecordCompleted, isRecordSkipped } from '@/utils/scoring';

const TIME_SECTIONS: { key: TimeOfDay; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'morning', label: 'Morning Routine', icon: 'sunny-outline' },
  { key: 'afternoon', label: 'Workday & Study', icon: 'briefcase-outline' },
  { key: 'evening', label: 'Evening Wind-Down', icon: 'moon-outline' },
  { key: 'anytime', label: 'Anytime', icon: 'sparkles-outline' },
];

export default function TodayScreen() {
  const {
    activeHabits,
    settings,
    effectiveTodayStr,
    toggleHabitComplete,
    updateHabitProgress,
    skipHabitDay,
    addHabitsBatch,
  } = useHabits();
  const scheme = useActiveColorScheme();
  const theme = useTheme();
  const router = useRouter();

  const [selectedDateStr, setSelectedDateStr] = useState<string>(effectiveTodayStr);
  const [slotFilter, setSlotFilter] = useState<'all' | 'remaining' | TimeOfDay>('all');
  const [timerHabit, setTimerHabit] = useState<Habit | null>(null);
  const [previewPack, setPreviewPack] = useState<StarterPack | null>(null);

  // Sync selected date if dayCutoff changes and selectedDateStr was old today
  const activeDateStr = selectedDateStr || effectiveTodayStr;
  const activeDate = useMemo(() => parseLocalDate(activeDateStr), [activeDateStr]);
  const isTodaySelected = activeDateStr === effectiveTodayStr;

  const past7Days = useMemo(() => getPastNDays(effectiveTodayStr, 7), [effectiveTodayStr]);

  const scheduledForDate = useMemo(
    () =>
      activeHabits.filter((h) =>
        isHabitScheduledOnFrequency(h.frequency, activeDate, h.createdAt)
      ),
    [activeHabits, activeDate]
  );

  const visibleHabits = useMemo(() => {
    if (slotFilter === 'all') return scheduledForDate;
    if (slotFilter === 'remaining') {
      return scheduledForDate.filter((h) => {
        const rec = h.history[activeDateStr];
        return !isRecordCompleted(h, rec) && !isRecordSkipped(rec);
      });
    }
    return scheduledForDate.filter((h) => h.timeOfDay === slotFilter);
  }, [scheduledForDate, slotFilter, activeDateStr]);

  const totalScheduled = scheduledForDate.length;
  const completedCount = scheduledForDate.filter((h) =>
    isRecordCompleted(h, h.history[activeDateStr])
  ).length;
  const completionRate =
    totalScheduled > 0 ? Math.round((completedCount / totalScheduled) * 100) : 0;

  const getGreeting = () => {
    const hr = new Date().getHours();
    if (hr < 12) return 'Good Morning';
    if (hr < 17) return 'Good Afternoon';
    return 'Good Evening';
  };

  const formattedDate = activeDate.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  const handleInstallPack = async (pack: StarterPack) => {
    await addHabitsBatch(pack.habits);
  };

  const handleLongPressHabit = (habit: Habit) => {
    const rec = habit.history[activeDateStr];
    const skipped = isRecordSkipped(rec);
    Alert.alert(
      habit.name,
      `Strength: ${habit.habitStrength}% • Streak: ${habit.streakCount} ${habit.streakUnit}`,
      [
        {
          text: skipped ? 'Undo Skip' : 'Skip Day (Freeze Streak)',
          onPress: () => {
            if (skipped) {
              updateHabitProgress(habit.id, activeDateStr, 0, {
                completed: false,
                status: 'partial',
              });
            } else {
              skipHabitDay(habit.id, activeDateStr);
            }
          },
        },
        ...(habit.habitType === 'timer'
          ? [
              {
                text: 'Start Focus Timer',
                onPress: () => setTimerHabit(habit),
              },
            ]
          : []),
        {
          text: 'Open Details',
          onPress: () => router.navigate(`/habit/${habit.id}` as any),
        },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  const circleSize = 122;
  const strokeWidth = 10;
  const radius = (circleSize - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const strokeDashoffset = circumference - (completionRate / 100) * circumference;

  const renderHabitCard = (habit: Habit) => {
    const record = habit.history[activeDateStr] || { progress: 0, completed: false };
    const completed = isRecordCompleted(habit, record);
    const skipped = isRecordSkipped(record);
    const step = habit.quickStep || (habit.habitType === 'timer' ? 15 : 1);

    return (
      <Pressable
        key={habit.id}
        onPress={() => router.navigate(`/habit/${habit.id}` as any)}
        onLongPress={() => handleLongPressHabit(habit)}
        style={({ pressed }) => [
          styles.habitCard,
          { backgroundColor: scheme === 'dark' ? '#1c1d20' : '#f8f9fa' },
          skipped && styles.skippedCard,
          pressed && styles.pressed,
        ]}
      >
        <View style={[styles.habitIconContainer, { backgroundColor: habit.color + '18' }]}>
          <ThemedText style={styles.habitEmoji}>{habit.icon}</ThemedText>
        </View>

        <View style={styles.habitInfo}>
          <View style={styles.habitTitleRow}>
            <ThemedText style={styles.habitName} numberOfLines={1}>
              {habit.name}
            </ThemedText>
            {habit.habitType === 'quit' && (
              <View style={[styles.typeTag, { backgroundColor: '#f43f5e18' }]}>
                <ThemedText style={[styles.typeTagText, { color: '#f43f5e' }]}>QUIT</ThemedText>
              </View>
            )}
          </View>

          <View style={styles.habitMeta}>
            <ThemedText themeColor="textSecondary" style={styles.streakText}>
              🔥 {habit.streakCount}{habit.streakUnit === 'weeks' ? 'w' : 'd'}
            </ThemedText>
            <ThemedView type="backgroundSelected" style={styles.progressBadge}>
              <ThemedText themeColor="textSecondary" style={styles.progressBadgeText}>
                💪 {habit.habitStrength}%
              </ThemedText>
            </ThemedView>
            {skipped ? (
              <View style={[styles.progressBadge, { backgroundColor: '#94a3b825' }]}>
                <ThemedText themeColor="textSecondary" style={styles.progressBadgeText}>
                  Skipped
                </ThemedText>
              </View>
            ) : (
              habit.habitType !== 'boolean' && (
                <ThemedView type="backgroundSelected" style={styles.progressBadge}>
                  <ThemedText themeColor="textSecondary" style={styles.progressBadgeText}>
                    {habit.habitType === 'quit' && habit.progressTarget > 0
                      ? `${record.progress}/${habit.progressTarget} max`
                      : `${record.progress}/${habit.progressTarget} ${habit.progressUnit}`}
                  </ThemedText>
                </ThemedView>
              )
            )}
          </View>
        </View>

        {/* Quick Actions */}
        <View style={styles.cardActions}>
          {habit.habitType === 'timer' && !completed && (
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => setTimerHabit(habit)}
              style={[styles.quickBtn, { backgroundColor: habit.color + '18' }]}
            >
              <Ionicons name="timer-outline" size={16} color={habit.color} />
            </TouchableOpacity>
          )}

          {(habit.habitType === 'quantity' || (habit.habitType === 'quit' && habit.progressTarget > 0)) && (
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() =>
                updateHabitProgress(habit.id, activeDateStr, (record.progress || 0) + step)
              }
              style={[styles.quickBtn, { backgroundColor: theme.backgroundSelected }]}
            >
              <ThemedText style={styles.quickBtnText}>+{step}</ThemedText>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => toggleHabitComplete(habit.id, activeDateStr)}
            style={[
              styles.checkCircle,
              completed && [styles.checkCircleCompleted, { backgroundColor: habit.color }],
              skipped && { borderColor: '#94a3b8', backgroundColor: '#94a3b833' },
              !completed && !skipped && { borderColor: '#cbd5e1' },
            ]}
          >
            {completed && <Ionicons name="checkmark" color="#ffffff" size={15} />}
            {!completed && skipped && <Ionicons name="pause" color="#94a3b8" size={12} />}
          </TouchableOpacity>
        </View>
      </Pressable>
    );
  };

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <ThemedText themeColor="textSecondary" style={styles.greeting}>
              {settings.profile.name.trim()
                ? `${getGreeting()}, ${settings.profile.name.trim()}`
                : getGreeting()}
            </ThemedText>
            <ThemedText type="subtitle" style={styles.todayTitle}>
              {isTodaySelected ? 'Today' : activeDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
            </ThemedText>
            <ThemedText themeColor="textSecondary" style={styles.dateSub}>
              {formattedDate}
            </ThemedText>
          </View>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => router.navigate('/profile' as any)}
          >
            <AvatarBadge
              avatar={settings.profile.avatar}
              name={settings.profile.name}
              size={44}
            />
          </TouchableOpacity>
        </View>

        {/* 7-Day Retroactive Strip */}
        <View style={styles.weekStrip}>
          {past7Days.map((dateStr) => {
            const d = parseLocalDate(dateStr);
            const selected = dateStr === activeDateStr;
            const isTod = dateStr === effectiveTodayStr;
            const dayLetter = d.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 2);
            return (
              <TouchableOpacity
                key={dateStr}
                onPress={() => setSelectedDateStr(dateStr)}
                style={[
                  styles.dayChip,
                  {
                    backgroundColor: selected ? theme.text : theme.backgroundElement,
                  },
                ]}
              >
                <ThemedText
                  style={[
                    styles.dayChipLabel,
                    { color: selected ? theme.background : theme.textSecondary },
                  ]}
                >
                  {isTod ? 'Tod' : dayLetter}
                </ThemedText>
                <ThemedText
                  style={[
                    styles.dayChipNum,
                    { color: selected ? theme.background : theme.text },
                  ]}
                >
                  {d.getDate()}
                </ThemedText>
              </TouchableOpacity>
            );
          })}
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {/* Completion summary card */}
          <ThemedView type="backgroundElement" style={styles.summaryCard}>
            <View style={styles.progressCircleContainer}>
              <Svg width={circleSize} height={circleSize}>
                <Circle
                  cx={circleSize / 2}
                  cy={circleSize / 2}
                  r={radius}
                  stroke={scheme === 'dark' ? '#2E3135' : '#E0E1E6'}
                  strokeWidth={strokeWidth}
                  fill="transparent"
                />
                <Circle
                  cx={circleSize / 2}
                  cy={circleSize / 2}
                  r={radius}
                  stroke="#10b981"
                  strokeWidth={strokeWidth}
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  strokeLinecap="round"
                  fill="transparent"
                  transform={`rotate(-90 ${circleSize / 2} ${circleSize / 2})`}
                />
              </Svg>
              <View style={styles.progressTextOverlay}>
                <ThemedText type="subtitle" style={styles.percentText}>
                  {completionRate}%
                </ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.doneText}>
                  {completedCount} of {totalScheduled} done
                </ThemedText>
              </View>
            </View>

            <View style={styles.summaryTextContainer}>
              <View style={styles.badge}>
                <Ionicons
                  name={activeHabits.length > 0 ? 'sparkles' : 'shield-checkmark'}
                  color="#eab308"
                  size={12}
                />
                <ThemedText type="code" style={styles.badgeText}>
                  {activeHabits.length > 0 ? '100% Offline • On-Device' : 'Zero-Account Setup'}
                </ThemedText>
              </View>
              <ThemedText themeColor="textSecondary" style={styles.summaryText}>
                {activeHabits.length === 0
                  ? 'Pick a starter pack below or create your own routine in seconds.'
                  : completionRate === 100 && totalScheduled > 0
                    ? 'Clean sweep! Every scheduled habit is complete.'
                    : 'Tap to inspect, hold any card to Skip/Freeze without losing your streak.'}
              </ThemedText>
            </View>
          </ThemedView>

          {/* Routine / Remaining Filter Chips */}
          {activeHabits.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterRow}
            >
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'remaining', label: 'Remaining' },
                  { id: 'morning', label: 'Morning' },
                  { id: 'afternoon', label: 'Workday' },
                  { id: 'evening', label: 'Evening' },
                ] as const
              ).map((chip) => {
                const active = slotFilter === chip.id;
                return (
                  <TouchableOpacity
                    key={chip.id}
                    onPress={() => setSlotFilter(chip.id)}
                    style={[
                      styles.filterPill,
                      { backgroundColor: active ? theme.text : theme.backgroundElement },
                    ]}
                  >
                    <ThemedText
                      style={[
                        styles.filterPillText,
                        { color: active ? theme.background : theme.textSecondary },
                      ]}
                    >
                      {chip.label}
                    </ThemedText>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          {/* Onboarding Starter Packs when empty */}
          {activeHabits.length === 0 ? (
            <View style={styles.packsSection}>
              <ThemedText style={styles.packsHeading}>Quick-Start Routine Packs</ThemedText>
              <ThemedText themeColor="textSecondary" style={styles.packsSub}>
                Built for students, office workers, and daily resetters. Fully editable offline.
              </ThemedText>

              {STARTER_PACKS.map((pack) => (
                <TouchableOpacity
                  key={pack.id}
                  activeOpacity={0.9}
                  onPress={() => setPreviewPack(pack)}
                >
                  <ThemedView type="backgroundElement" style={styles.packCard}>
                    <View style={styles.packTopRow}>
                      <View style={[styles.packIconBox, { backgroundColor: pack.accentColor + '20' }]}>
                        <ThemedText style={{ fontSize: 22 }}>{pack.icon}</ThemedText>
                      </View>
                      <View style={{ flex: 1 }}>
                        <ThemedText style={styles.packTitle}>{pack.title}</ThemedText>
                        <ThemedText themeColor="textSecondary" style={styles.packAudience}>
                          {pack.audience} • {pack.habits.length} habits • Tap to preview
                        </ThemedText>
                      </View>
                      <TouchableOpacity
                        onPress={(e) => {
                          e.stopPropagation();
                          handleInstallPack(pack);
                        }}
                        style={[styles.packAddBtn, { backgroundColor: pack.accentColor }]}
                      >
                        <ThemedText style={styles.packAddText}>Add Pack</ThemedText>
                      </TouchableOpacity>
                    </View>
                    <ThemedText themeColor="textSecondary" style={styles.packDesc}>
                      {pack.description}
                    </ThemedText>
                  </ThemedView>
                </TouchableOpacity>
              ))}

              <TouchableOpacity
                onPress={() => router.navigate('/habits' as any)}
                style={[styles.customCtaBtn, { borderColor: theme.backgroundSelected }]}
              >
                <Ionicons name="add-circle-outline" size={18} color={theme.text} />
                <ThemedText style={styles.customCtaText}>Or create a custom habit</ThemedText>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.habitsList}>
              {slotFilter === 'all' ? (
                TIME_SECTIONS.map((sec) => {
                  const group = visibleHabits.filter((h) => h.timeOfDay === sec.key);
                  if (group.length === 0) return null;
                  return (
                    <View key={sec.key} style={styles.sectionBlock}>
                      <View style={styles.sectionHeaderRow}>
                        <Ionicons name={sec.icon} size={14} color={theme.textSecondary} />
                        <ThemedText themeColor="textSecondary" style={styles.sectionHeaderLabel}>
                          {sec.label}
                        </ThemedText>
                      </View>
                      <View style={styles.sectionCards}>{group.map(renderHabitCard)}</View>
                    </View>
                  );
                })
              ) : (
                <View style={styles.sectionCards}>{visibleHabits.map(renderHabitCard)}</View>
              )}

              {visibleHabits.length === 0 && (
                <View style={styles.emptyContainer}>
                  <Ionicons name="checkmark-done-circle-outline" color="#10b981" size={38} />
                  <ThemedText themeColor="textSecondary" style={styles.emptyText}>
                    {slotFilter === 'remaining'
                      ? 'All habits in this view are completed or skipped!'
                      : 'No habits scheduled for this filter.'}
                  </ThemedText>
                </View>
              )}
            </View>
          )}
        </ScrollView>
      </SafeAreaView>

      <FocusTimerModal
        visible={timerHabit !== null}
        habit={timerHabit}
        onClose={() => setTimerHabit(null)}
        onCompleteMinutes={async (mins, durationSeconds) => {
          if (!timerHabit) return;
          const prev = timerHabit.history[activeDateStr]?.progress || 0;
          await updateHabitProgress(timerHabit.id, activeDateStr, prev + mins, {
            durationSeconds,
          });
        }}
      />

      <StarterPackModal
        visible={previewPack !== null}
        selectedPack={previewPack}
        onSelectPack={(pack) => setPreviewPack(pack)}
        onClose={() => setPreviewPack(null)}
        onInstallPack={handleInstallPack}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.two,
  },
  greeting: { fontSize: 13, fontWeight: '600' },
  todayTitle: { fontWeight: '800', marginTop: 2 },
  dateSub: { fontSize: 13, marginTop: 2 },
  weekStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    marginBottom: Spacing.two,
    gap: Spacing.one + 2,
  },
  dayChip: {
    flex: 1,
    paddingVertical: Spacing.one + 2,
    borderRadius: 12,
    alignItems: 'center',
  },
  dayChipLabel: { fontSize: 10, fontWeight: '700' },
  dayChipNum: { fontSize: 13, fontWeight: '800', marginTop: 1 },
  scrollContent: {
    paddingHorizontal: Spacing.four,
    paddingBottom: BottomTabInset + Spacing.four,
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    width: '100%',
  },
  summaryCard: {
    borderRadius: 24,
    padding: Spacing.four,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.four,
    marginVertical: Spacing.two,
  },
  progressCircleContainer: { justifyContent: 'center', alignItems: 'center' },
  progressTextOverlay: { position: 'absolute', justifyContent: 'center', alignItems: 'center' },
  percentText: { fontWeight: '800', fontSize: 21, lineHeight: 25 },
  doneText: { fontSize: 9, marginTop: 2, fontWeight: '600' },
  summaryTextContainer: { flex: 1, gap: Spacing.two },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(234, 179, 8, 0.1)',
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    borderRadius: 12,
    alignSelf: 'flex-start',
    gap: Spacing.one,
  },
  badgeText: { fontSize: 10, color: '#a16207', fontWeight: '700' },
  summaryText: { fontSize: 12, lineHeight: 17, fontWeight: '500' },
  filterRow: {
    gap: Spacing.two,
    paddingVertical: Spacing.two,
  },
  filterPill: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + 2,
    borderRadius: 10,
  },
  filterPillText: { fontSize: 12, fontWeight: '700' },
  habitsList: { marginTop: Spacing.one, gap: Spacing.three },
  sectionBlock: { gap: Spacing.two },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one + 2,
    marginTop: Spacing.one,
  },
  sectionHeaderLabel: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  sectionCards: { gap: Spacing.two + 2 },
  habitCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    padding: Spacing.three,
  },
  skippedCard: { opacity: 0.72 },
  pressed: { opacity: 0.85 },
  habitIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
  },
  habitEmoji: { fontSize: 21 },
  habitInfo: { flex: 1, marginLeft: Spacing.three },
  habitTitleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one + 2 },
  habitName: { fontSize: 15, fontWeight: '700', flexShrink: 1 },
  typeTag: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6 },
  typeTagText: { fontSize: 9, fontWeight: '800' },
  habitMeta: { flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: Spacing.one + 2, flexWrap: 'wrap' },
  streakText: { fontSize: 11, fontWeight: '700' },
  progressBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 7 },
  progressBadgeText: { fontSize: 10, fontWeight: '700' },
  cardActions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one + 2, marginLeft: Spacing.two },
  quickBtn: {
    height: 28,
    minWidth: 28,
    paddingHorizontal: 7,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quickBtnText: { fontSize: 11, fontWeight: '800' },
  checkCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkCircleCompleted: { borderWidth: 0 },
  emptyContainer: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40, gap: Spacing.two },
  emptyText: { textAlign: 'center', fontSize: 13, maxWidth: 250, lineHeight: 19 },
  packsSection: { marginTop: Spacing.two, gap: Spacing.two + 2 },
  packsHeading: { fontSize: 17, fontWeight: '800' },
  packsSub: { fontSize: 13, marginBottom: Spacing.one },
  packCard: { borderRadius: 20, padding: Spacing.three + 2, gap: Spacing.two },
  packTopRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  packIconBox: { width: 44, height: 44, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  packTitle: { fontSize: 15, fontWeight: '800' },
  packAudience: { fontSize: 11, fontWeight: '600', marginTop: 1 },
  packAddBtn: { paddingHorizontal: Spacing.three, paddingVertical: Spacing.one + 2, borderRadius: 10 },
  packAddText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
  packDesc: { fontSize: 12, lineHeight: 17 },
  customCtaBtn: {
    marginTop: Spacing.one,
    height: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.two,
  },
  customCtaText: { fontSize: 14, fontWeight: '700' },
});
