import React, { useMemo, useState } from 'react';
import {
  Alert,
  Dimensions,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { FocusTimerModal } from '@/components/focus-timer-modal';
import { HabitFormModal } from '@/components/habit-form-modal';
import { HeatmapGrid, buildDateCellsForRange } from '@/components/heatmap-grid';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useHabits } from '@/context/habits-context';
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

  const {
    habits,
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

  // Selected day inspector modal for retroactive edits & check-in notes
  const [inspectDateStr, setInspectDateStr] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const todayDate = useMemo(() => parseLocalDate(effectiveTodayStr), [effectiveTodayStr]);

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
      <ThemedView style={styles.errorContainer}>
        <Ionicons name="warning" color="#ef4444" size={48} />
        <ThemedText style={styles.errorTitle}>Habit Not Found</ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.errorSubtitle}>
          This habit may have been deleted.
        </ThemedText>
        <TouchableOpacity style={styles.backButton} onPress={handleGoBack}>
          <ThemedText style={styles.backButtonText}>Go Back</ThemedText>
        </TouchableOpacity>
      </ThemedView>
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

  const handleDelete = () => {
    const performDelete = async () => {
      await deleteHabit(habit.id);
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

  // Month consistency grid calculation
  const currentYear = todayDate.getFullYear();
  const currentMonth = todayDate.getMonth();
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const monthName = todayDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const startDayOfWeek = new Date(currentYear, currentMonth, 1).getDay();

  const historyDays: (null | {
    dayNum: number;
    dateStr: string;
    scheduled: boolean;
    completed: boolean;
    skipped: boolean;
    hasNote: boolean;
    isToday: boolean;
    isPast: boolean;
    isFuture: boolean;
  })[] = [];

  for (let i = 0; i < startDayOfWeek; i++) historyDays.push(null);

  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(currentYear, currentMonth, day);
    const dateStr = formatLocalDate(d);
    const scheduled = isHabitScheduledOnFrequency(habit.frequency, d, habit.createdAt);
    const record = habit.history[dateStr];
    const completed = isRecordCompleted(habit, record);
    const skipped = isRecordSkipped(record);
    const isToday = dateStr === effectiveTodayStr;
    const isPast = dateStr < effectiveTodayStr;
    const isFuture = dateStr > effectiveTodayStr;

    historyDays.push({
      dayNum: day,
      dateStr,
      scheduled,
      completed,
      skipped,
      hasNote: Boolean(record?.note),
      isToday,
      isPast,
      isFuture,
    });
  }

  const inspectedRecord = inspectDateStr ? habit.history[inspectDateStr] : undefined;

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={handleGoBack} style={styles.iconButton}>
            <Ionicons name="chevron-back" color={theme.text} size={22} />
          </TouchableOpacity>
          <ThemedText style={styles.headerTitle} numberOfLines={1}>
            Habit Details
          </ThemedText>
          <View style={styles.headerActions}>
            <TouchableOpacity
              onPress={() => archiveHabit(habit.id, !habit.isArchived)}
              style={styles.iconButton}
            >
              <Ionicons
                name={habit.isArchived ? 'refresh-outline' : 'archive-outline'}
                color={theme.text}
                size={19}
              />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setEditModalVisible(true)} style={styles.iconButton}>
              <Ionicons name="pencil" color={theme.text} size={18} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleDelete}
              style={[styles.iconButton, styles.deleteHeaderBtn]}
            >
              <Ionicons name="trash" color="#ef4444" size={18} />
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {/* Main Info Card */}
          <View
            style={[
              styles.mainCard,
              { backgroundColor: scheme === 'dark' ? '#1c1d20' : '#f8f9fa' },
            ]}
          >
            <View style={[styles.iconWrapper, { backgroundColor: habit.color + '18' }]}>
              <ThemedText style={styles.emojiText}>{habit.icon}</ThemedText>
            </View>
            <ThemedText style={styles.habitName}>{habit.name}</ThemedText>
            <ThemedText themeColor="textSecondary" style={styles.freqLabel}>
              {formatFrequencyLabel(habit.frequency)} •{' '}
              {habit.reminderEnabled ? `⏰ ${habit.reminderTime}` : 'No reminder'}
            </ThemedText>
          </View>

          {/* Today's Tracking Controls */}
          {isHabitScheduledOnFrequency(habit.frequency, todayDate, habit.createdAt) ? (
            <ThemedView type="backgroundElement" style={styles.controlCard}>
              <View style={styles.controlHeader}>
                <ThemedText style={styles.controlTitle}>{"Today's Progress"}</ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.controlProgressLabel}>
                  {todaySkipped
                    ? 'Skipped (Streak Frozen)'
                    : habit.habitType === 'boolean'
                      ? todayCompleted
                        ? 'Completed'
                        : 'Pending'
                      : `${todayRecord.progress} of ${habit.progressTarget} ${habit.progressUnit}`}
                </ThemedText>
              </View>

              {habit.habitType !== 'boolean' && (
                <View style={styles.progressBarBg}>
                  <View
                    style={[
                      styles.progressBarFill,
                      { backgroundColor: habit.color, width: `${completionPercentage}%` },
                    ]}
                  />
                </View>
              )}

              <View style={styles.controlActions}>
                {habit.habitType !== 'boolean' && (
                  <View style={styles.counterGroup}>
                    <TouchableOpacity
                      onPress={() =>
                        updateHabitProgress(
                          habit.id,
                          effectiveTodayStr,
                          Math.max(0, todayRecord.progress - step)
                        )
                      }
                      style={styles.counterBtn}
                    >
                      <Ionicons name="remove" color={theme.text} size={16} />
                    </TouchableOpacity>
                    <ThemedText style={styles.counterValue}>{todayRecord.progress}</ThemedText>
                    <TouchableOpacity
                      onPress={() =>
                        updateHabitProgress(
                          habit.id,
                          effectiveTodayStr,
                          todayRecord.progress + step
                        )
                      }
                      style={styles.counterBtn}
                    >
                      <Ionicons name="add" color={theme.text} size={16} />
                    </TouchableOpacity>
                  </View>
                )}

                {habit.habitType === 'timer' && (
                  <TouchableOpacity
                    onPress={() => setTimerVisible(true)}
                    style={[styles.timerLaunchBtn, { backgroundColor: habit.color + '20' }]}
                  >
                    <Ionicons name="timer-outline" size={18} color={habit.color} />
                    <ThemedText style={[styles.timerLaunchText, { color: habit.color }]}>
                      Timer
                    </ThemedText>
                  </TouchableOpacity>
                )}

                {habit.habitType === 'quit' ? (
                  <TouchableOpacity
                    onPress={() =>
                      todayCompleted
                        ? logHabitSlip(habit.id, effectiveTodayStr)
                        : toggleHabitComplete(habit.id, effectiveTodayStr)
                    }
                    style={[
                      styles.completeBtn,
                      { backgroundColor: todayCompleted ? '#10b981' : '#f43f5e' },
                    ]}
                  >
                    <Ionicons
                      name={todayCompleted ? 'shield-checkmark' : 'alert-circle'}
                      color="#ffffff"
                      size={18}
                    />
                    <ThemedText style={styles.completeBtnText}>
                      {todayCompleted ? 'Stayed Clean' : 'Mark Clean'}
                    </ThemedText>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    onPress={() => toggleHabitComplete(habit.id, effectiveTodayStr)}
                    style={[
                      styles.completeBtn,
                      { backgroundColor: todayCompleted ? '#10b981' : habit.color },
                    ]}
                  >
                    <Ionicons
                      name={todayCompleted ? 'checkmark-circle' : 'ellipse-outline'}
                      color="#ffffff"
                      size={18}
                    />
                    <ThemedText style={styles.completeBtnText}>
                      {todayCompleted ? 'Completed' : 'Mark Done'}
                    </ThemedText>
                  </TouchableOpacity>
                )}
              </View>

              <View style={styles.secondaryActionRow}>
                <TouchableOpacity
                  onPress={() =>
                    todaySkipped
                      ? clearHabitLog(habit.id, effectiveTodayStr)
                      : skipHabitDay(habit.id, effectiveTodayStr)
                  }
                  style={styles.secondaryPill}
                >
                  <Ionicons name="pause-circle-outline" size={14} color={theme.textSecondary} />
                  <ThemedText themeColor="textSecondary" style={styles.secondaryPillText}>
                    {todaySkipped ? 'Undo Skip' : 'Skip / Rest Day'}
                  </ThemedText>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => openDayInspector(effectiveTodayStr)}
                  style={styles.secondaryPill}
                >
                  <Ionicons name="document-text-outline" size={14} color={theme.textSecondary} />
                  <ThemedText themeColor="textSecondary" style={styles.secondaryPillText}>
                    {todayRecord.note ? 'Edit Note' : 'Add Note'}
                  </ThemedText>
                </TouchableOpacity>
              </View>
            </ThemedView>
          ) : (
            <View style={styles.nonScheduledBanner}>
              <Ionicons name="calendar-outline" color="#94a3b8" size={22} />
              <ThemedText themeColor="textSecondary" style={styles.nonScheduledText}>
                Rest day — not scheduled today.
              </ThemedText>
            </View>
          )}

          {/* Strength + Streaks Trio */}
          <View style={styles.streakGrid}>
            <ThemedView type="backgroundElement" style={styles.streakCard}>
              <Ionicons name="fitness" color={habit.color} size={22} />
              <ThemedText type="small" themeColor="textSecondary" style={styles.streakCardLabel}>
                STRENGTH
              </ThemedText>
              <ThemedText style={styles.streakCardValue}>{habit.habitStrength}%</ThemedText>
            </ThemedView>

            <ThemedView type="backgroundElement" style={styles.streakCard}>
              <Ionicons name="flame" color="#f97316" size={22} />
              <ThemedText type="small" themeColor="textSecondary" style={styles.streakCardLabel}>
                CURRENT
              </ThemedText>
              <ThemedText style={styles.streakCardValue}>
                {currentStreak} {streakUnit}
              </ThemedText>
            </ThemedView>

            <ThemedView type="backgroundElement" style={styles.streakCard}>
              <Ionicons name="trophy" color="#eab308" size={22} />
              <ThemedText type="small" themeColor="textSecondary" style={styles.streakCardLabel}>
                BEST
              </ThemedText>
              <ThemedText style={styles.streakCardValue}>
                {longestStreak} {streakUnit}
              </ThemedText>
            </ThemedView>
          </View>

          {/* 16-Week Tile Grid */}
          <ThemedView type="backgroundElement" style={styles.historyCard}>
            <View style={styles.historyHeader}>
              <Ionicons name="grid-outline" color={theme.text} size={17} />
              <ThemedText style={styles.historyTitle}>16-Week Momentum Grid</ThemedText>
            </View>
            <HeatmapGrid cells={heatmapCells} accentColor={habit.color} cellSize={13} gap={3} />
          </ThemedView>

          {/* Interactive Monthly Calendar */}
          <ThemedView type="backgroundElement" style={styles.historyCard}>
            <View style={styles.historyHeader}>
              <Ionicons name="calendar-outline" color={theme.text} size={17} />
              <ThemedText style={styles.historyTitle}>
                {monthName} (Tap a day to edit/note)
              </ThemedText>
            </View>

            <View style={styles.weekdayLabelsRow}>
              {DAYS_OF_WEEK.map((d) => (
                <ThemedText key={d} themeColor="textSecondary" style={styles.weekdayLabel}>
                  {d[0]}
                </ThemedText>
              ))}
            </View>

            <View style={styles.calendarGrid}>
              {historyDays.map((item, index) => {
                if (item === null) {
                  return <View key={`empty-${index}`} style={styles.calendarDayCellEmpty} />;
                }

                let cellBg: string = 'transparent';
                let cellBorder: string = 'rgba(148, 163, 184, 0.2)';
                let textColor: string = theme.text;

                if (item.completed) {
                  cellBg = '#10b981';
                  cellBorder = '#10b981';
                  textColor = '#ffffff';
                } else if (item.skipped) {
                  cellBg = scheme === 'dark' ? '#334155' : '#e2e8f0';
                  cellBorder = '#94a3b8';
                  textColor = theme.textSecondary;
                } else if (item.scheduled) {
                  if (item.isToday) {
                    cellBorder = habit.color;
                  } else if (item.isPast) {
                    cellBg = scheme === 'dark' ? '#3c1c1c' : '#fee2e2';
                    cellBorder = '#f87171';
                    textColor = '#ef4444';
                  }
                } else {
                  textColor = theme.textSecondary;
                }

                return (
                  <TouchableOpacity
                    key={item.dateStr}
                    disabled={item.isFuture}
                    onPress={() => openDayInspector(item.dateStr)}
                    style={[
                      styles.calendarDayCell,
                      { backgroundColor: cellBg, borderColor: cellBorder },
                      item.isFuture && { opacity: 0.35 },
                    ]}
                  >
                    <ThemedText
                      style={[
                        styles.dayNumText,
                        { color: textColor, fontWeight: item.isToday ? '800' : '600' },
                      ]}
                    >
                      {item.dayNum}
                    </ThemedText>
                    {item.hasNote && (
                      <View
                        style={[
                          styles.todayIndicatorDot,
                          { backgroundColor: item.completed ? '#ffffff' : habit.color },
                        ]}
                      />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.legendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.legendColor, { backgroundColor: '#10b981' }]} />
                <ThemedText type="small" themeColor="textSecondary">
                  Done
                </ThemedText>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendColor, { backgroundColor: '#94a3b8' }]} />
                <ThemedText type="small" themeColor="textSecondary">
                  Skipped
                </ThemedText>
              </View>
              <View style={styles.legendItem}>
                <View
                  style={[
                    styles.legendColor,
                    {
                      backgroundColor: scheme === 'dark' ? '#3c1c1c' : '#fee2e2',
                      borderColor: '#f87171',
                      borderWidth: 1,
                    },
                  ]}
                />
                <ThemedText type="small" themeColor="textSecondary">
                  Missed
                </ThemedText>
              </View>
            </View>
          </ThemedView>

          {/* Details Card */}
          <ThemedView type="backgroundElement" style={styles.detailsCard}>
            <ThemedText style={styles.detailsCardTitle}>Habit Settings</ThemedText>

            <View style={styles.detailRow}>
              <ThemedText themeColor="textSecondary">Type</ThemedText>
              <ThemedText style={styles.detailVal}>{habit.habitType.toUpperCase()}</ThemedText>
            </View>
            <View style={styles.detailDivider} />

            <View style={styles.detailRow}>
              <ThemedText themeColor="textSecondary">Routine Block</ThemedText>
              <ThemedText style={styles.detailVal}>{habit.timeOfDay}</ThemedText>
            </View>
            <View style={styles.detailDivider} />

            <View style={styles.detailRow}>
              <ThemedText themeColor="textSecondary">Frequency</ThemedText>
              <ThemedText style={styles.detailVal}>
                {formatFrequencyLabel(habit.frequency)}
              </ThemedText>
            </View>
            <View style={styles.detailDivider} />

            <View style={styles.detailRow}>
              <ThemedText themeColor="textSecondary">Target</ThemedText>
              <ThemedText style={styles.detailVal}>
                {habit.progressTarget} {habit.progressUnit}
              </ThemedText>
            </View>
            <View style={styles.detailDivider} />

            <View style={styles.detailRow}>
              <ThemedText themeColor="textSecondary">Created</ThemedText>
              <ThemedText style={styles.detailVal}>
                {new Date(habit.createdAt).toLocaleDateString()}
              </ThemedText>
            </View>
          </ThemedView>
        </ScrollView>
      </SafeAreaView>

      <HabitFormModal
        visible={editModalVisible}
        initialHabit={habit}
        onClose={() => setEditModalVisible(false)}
        onSave={async (data) => {
          await updateHabit(habit.id, data);
        }}
      />

      <FocusTimerModal
        visible={timerVisible}
        habit={habit}
        onClose={() => setTimerVisible(false)}
        onCompleteMinutes={async (mins, durationSeconds) => {
          await updateHabitProgress(habit.id, effectiveTodayStr, todayRecord.progress + mins, {
            durationSeconds,
          });
        }}
      />

      {/* Retroactive Day Inspector & Note Modal */}
      <Modal
        visible={inspectDateStr !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setInspectDateStr(null)}
      >
        <View style={styles.modalOverlay}>
          <ThemedView type="background" style={styles.inspectorSheet}>
            <View style={styles.inspectorHeader}>
              <ThemedText style={styles.inspectorTitle}>
                {inspectDateStr
                  ? parseLocalDate(inspectDateStr).toLocaleDateString('en-US', {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                    })
                  : ''}
              </ThemedText>
              <TouchableOpacity onPress={() => setInspectDateStr(null)}>
                <Ionicons name="close-circle" size={24} color={theme.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.inspectorActions}>
              <TouchableOpacity
                onPress={async () => {
                  if (!inspectDateStr) return;
                  await updateHabitProgress(habit.id, inspectDateStr, habit.progressTarget, {
                    completed: true,
                    status: 'completed',
                    note: noteDraft.trim() || undefined,
                  });
                  setInspectDateStr(null);
                }}
                style={[styles.inspectorBtn, { backgroundColor: '#10b981' }]}
              >
                <ThemedText style={styles.inspectorBtnText}>Done</ThemedText>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={async () => {
                  if (!inspectDateStr) return;
                  await skipHabitDay(habit.id, inspectDateStr, noteDraft.trim() || undefined);
                  setInspectDateStr(null);
                }}
                style={[styles.inspectorBtn, { backgroundColor: '#64748b' }]}
              >
                <ThemedText style={styles.inspectorBtnText}>Skip</ThemedText>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={async () => {
                  if (!inspectDateStr) return;
                  await clearHabitLog(habit.id, inspectDateStr);
                  setInspectDateStr(null);
                }}
                style={[styles.inspectorBtn, { backgroundColor: '#ef4444' }]}
              >
                <ThemedText style={styles.inspectorBtnText}>Clear</ThemedText>
              </TouchableOpacity>
            </View>

            <ThemedText style={styles.noteLabel}>CHECK-IN NOTE</ThemedText>
            <TextInput
              style={[
                styles.noteInput,
                { color: theme.text, borderColor: theme.backgroundSelected },
              ]}
              placeholder="How did this session go?"
              placeholderTextColor={theme.textSecondary}
              value={noteDraft}
              onChangeText={setNoteDraft}
              multiline
            />

            <TouchableOpacity
              onPress={async () => {
                if (!inspectDateStr) return;
                await updateDayNote(habit.id, inspectDateStr, noteDraft);
                setInspectDateStr(null);
              }}
              style={[styles.saveNoteBtn, { backgroundColor: habit.color }]}
            >
              <ThemedText style={styles.inspectorBtnText}>
                {inspectedRecord ? 'Save Note' : 'Save Note Only'}
              </ThemedText>
            </TouchableOpacity>
          </ThemedView>
        </View>
      </Modal>
    </ThemedView>
  );
}

const cellWidth = (Dimensions.get('window').width - 32 - 32 - 24) / 7;

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1 },
  errorContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Spacing.four },
  errorTitle: { fontSize: 20, fontWeight: '800', marginTop: Spacing.three, marginBottom: Spacing.one },
  errorSubtitle: { fontSize: 14, textAlign: 'center', marginBottom: Spacing.four },
  backButton: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.four,
    borderRadius: 12,
    backgroundColor: 'rgba(148, 163, 184, 0.1)',
  },
  backButtonText: { fontWeight: '700' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(148, 163, 184, 0.08)',
  },
  deleteHeaderBtn: { backgroundColor: 'rgba(239, 68, 68, 0.08)' },
  headerTitle: { fontSize: 16, fontWeight: '800', flex: 1, textAlign: 'center', marginHorizontal: Spacing.two },
  headerActions: { flexDirection: 'row', gap: Spacing.one + 2 },
  scrollContent: {
    paddingHorizontal: Spacing.four,
    paddingBottom: BottomTabInset + Spacing.six,
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    width: '100%',
    gap: Spacing.three,
  },
  mainCard: { alignItems: 'center', borderRadius: 24, padding: Spacing.four },
  iconWrapper: { width: 64, height: 64, borderRadius: 20, justifyContent: 'center', alignItems: 'center', marginBottom: Spacing.two },
  emojiText: { fontSize: 32 },
  habitName: { fontSize: 21, fontWeight: '800', marginBottom: 4 },
  freqLabel: { fontSize: 13, fontWeight: '600' },
  controlCard: { borderRadius: 24, padding: Spacing.four },
  controlHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.two },
  controlTitle: { fontSize: 14, fontWeight: '700' },
  controlProgressLabel: { fontSize: 12, fontWeight: '600' },
  progressBarBg: {
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(148, 163, 184, 0.12)',
    marginBottom: Spacing.three,
    overflow: 'hidden',
  },
  progressBarFill: { height: '100%', borderRadius: 4 },
  controlActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.two },
  counterGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    backgroundColor: 'rgba(148, 163, 184, 0.08)',
    padding: 4,
  },
  counterBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(148, 163, 184, 0.08)',
  },
  counterValue: { width: 38, textAlign: 'center', fontSize: 15, fontWeight: '700' },
  timerLaunchBtn: {
    height: 44,
    paddingHorizontal: Spacing.three,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  timerLaunchText: { fontSize: 13, fontWeight: '700' },
  completeBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.one + 2,
  },
  completeBtnText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
  secondaryActionRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: Spacing.three },
  secondaryPill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 4 },
  secondaryPillText: { fontSize: 12, fontWeight: '600' },
  nonScheduledBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(148, 163, 184, 0.15)',
    padding: Spacing.three,
    justifyContent: 'center',
  },
  nonScheduledText: { fontSize: 13, fontWeight: '600' },
  streakGrid: { flexDirection: 'row', gap: Spacing.two },
  streakCard: { flex: 1, borderRadius: 20, padding: Spacing.three, alignItems: 'center', gap: 4 },
  streakCardLabel: { fontSize: 10, fontWeight: '700', marginTop: 2 },
  streakCardValue: { fontSize: 15, fontWeight: '800' },
  historyCard: { borderRadius: 24, padding: Spacing.four },
  historyHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginBottom: Spacing.three },
  historyTitle: { fontSize: 14, fontWeight: '800' },
  weekdayLabelsRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: Spacing.two },
  weekdayLabel: { width: 32, textAlign: 'center', fontSize: 11, fontWeight: '700' },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: Spacing.one },
  calendarDayCell: {
    width: cellWidth,
    maxWidth: 42,
    aspectRatio: 1,
    borderRadius: 10,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  calendarDayCellEmpty: { width: cellWidth, maxWidth: 42, aspectRatio: 1 },
  dayNumText: { fontSize: 11 },
  todayIndicatorDot: { width: 4, height: 4, borderRadius: 2, position: 'absolute', bottom: 3 },
  legendRow: { flexDirection: 'row', justifyContent: 'center', gap: Spacing.four, marginTop: Spacing.three },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  legendColor: { width: 12, height: 12, borderRadius: 4 },
  detailsCard: { borderRadius: 24, padding: Spacing.four },
  detailsCardTitle: { fontSize: 15, fontWeight: '800', marginBottom: Spacing.two },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: Spacing.two },
  detailVal: { fontSize: 14, fontWeight: '700' },
  detailDivider: { height: 1, backgroundColor: 'rgba(148, 163, 184, 0.08)' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: Spacing.four },
  inspectorSheet: { borderRadius: 24, padding: Spacing.four, gap: Spacing.three },
  inspectorHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  inspectorTitle: { fontSize: 17, fontWeight: '800' },
  inspectorActions: { flexDirection: 'row', gap: Spacing.two },
  inspectorBtn: { flex: 1, height: 42, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  inspectorBtnText: { color: '#ffffff', fontWeight: '700', fontSize: 13 },
  noteLabel: { fontSize: 11, fontWeight: '800', color: '#64748b', letterSpacing: 0.5 },
  noteInput: { minHeight: 74, borderWidth: 1.5, borderRadius: 14, padding: Spacing.three, fontSize: 14, textAlignVertical: 'top' },
  saveNoteBtn: { height: 46, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
});
