import React, { useMemo, useState } from 'react';
import {
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { HabitFormModal } from '@/components/habit-form-modal';
import { HeatmapGrid, buildDateCellsForRange } from '@/components/heatmap-grid';
import { StarterPackModal } from '@/components/starter-pack-modal';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import type { StarterPack } from '@/constants/presets';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useHabits, type Habit } from '@/context/habits-context';
import { useActiveColorScheme, useTheme } from '@/hooks/use-theme';
import { formatFrequencyLabel } from '@/utils/date';
import { isRecordCompleted, isRecordSkipped } from '@/utils/scoring';

type FilterType = 'all' | 'daily' | 'weekdays' | 'flexible' | 'archived';

export default function HabitsScreen() {
  const {
    activeHabits,
    archivedHabits,
    effectiveTodayStr,
    addHabit,
    addHabitsBatch,
    updateHabit,
    deleteHabit,
    archiveHabit,
    reorderHabits,
  } = useHabits();
  const theme = useTheme();
  const scheme = useActiveColorScheme();
  const router = useRouter();

  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');
  const [viewMode, setViewMode] = useState<'cards' | 'grid'>('cards');
  const [formVisible, setFormVisible] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [packsVisible, setPacksVisible] = useState(false);
  const [selectedPack, setSelectedPack] = useState<StarterPack | null>(null);

  const sourceList = activeFilter === 'archived' ? archivedHabits : activeHabits;

  const filteredHabits = useMemo(
    () =>
      sourceList.filter((h) => {
        const matchesSearch = h.name.toLowerCase().includes(searchQuery.toLowerCase());
        if (!matchesSearch) return false;
        if (activeFilter === 'all' || activeFilter === 'archived') return true;
        if (activeFilter === 'daily') return h.frequency === 'daily';
        if (activeFilter === 'weekdays') return h.frequency === 'weekdays';
        if (activeFilter === 'flexible') {
          return Array.isArray(h.frequency) || typeof h.frequency === 'object';
        }
        return true;
      }),
    [sourceList, searchQuery, activeFilter]
  );

  const handleDelete = (habit: Habit) => {
    const performDelete = async () => {
      await deleteHabit(habit.id);
    };

    if (Platform.OS === 'web') {
      if (confirm(`Delete "${habit.name}"? This removes all its history.`)) {
        performDelete();
      }
    } else {
      Alert.alert(
        'Delete Habit',
        `Are you sure you want to delete "${habit.name}"? This cannot be undone.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Delete', style: 'destructive', onPress: performDelete },
        ]
      );
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= activeHabits.length) return;
    const ids = activeHabits.map((h) => h.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(targetIdx, 0, moved);
    await reorderHabits(ids);
  };

  const openCreate = () => {
    setEditingHabit(null);
    setFormVisible(true);
  };

  const openEdit = (habit: Habit) => {
    setEditingHabit(habit);
    setFormVisible(true);
  };

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        {/* Header */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <ThemedText type="subtitle" style={styles.title}>
              Habits
            </ThemedText>
            <ThemedText themeColor="textSecondary" style={styles.subtitle}>
              {activeHabits.length} active • {archivedHabits.length} archived
            </ThemedText>
          </View>

          <View style={styles.headerActionsRow}>
            <TouchableOpacity
              onPress={() => {
                setSelectedPack(null);
                setPacksVisible(true);
              }}
              style={[styles.viewToggleBtn, { backgroundColor: theme.backgroundElement }]}
            >
              <Ionicons name="albums-outline" size={17} color={theme.text} />
              <ThemedText style={styles.viewToggleText}>Packs</ThemedText>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setViewMode((m) => (m === 'cards' ? 'grid' : 'cards'))}
              style={[styles.viewToggleBtn, { backgroundColor: theme.backgroundElement }]}
            >
              <Ionicons
                name={viewMode === 'cards' ? 'grid-outline' : 'list-outline'}
                size={18}
                color={theme.text}
              />
              <ThemedText style={styles.viewToggleText}>
                {viewMode === 'cards' ? 'Grid' : 'List'}
              </ThemedText>
            </TouchableOpacity>
          </View>
        </View>

        {/* Search Bar */}
        <View style={styles.searchContainer}>
          <ThemedView type="backgroundElement" style={styles.searchBar}>
            <Ionicons
              name="search"
              size={18}
              color={theme.textSecondary}
              style={{ marginRight: Spacing.two }}
            />
            <TextInput
              style={[styles.searchInput, { color: theme.text }]}
              placeholder="Search habits..."
              placeholderTextColor={theme.textSecondary}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Ionicons name="close-circle" size={18} color={theme.textSecondary} />
              </TouchableOpacity>
            )}
          </ThemedView>
        </View>

        {/* Filter Chips */}
        <View style={styles.filterChipsScroll}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterScrollContent}
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'daily', label: 'Daily' },
                { id: 'weekdays', label: 'Weekdays' },
                { id: 'flexible', label: 'Flexible' },
                { id: 'archived', label: `Archived (${archivedHabits.length})` },
              ] as const
            ).map((filter) => {
              const isActive = activeFilter === filter.id;
              return (
                <TouchableOpacity
                  key={filter.id}
                  onPress={() => setActiveFilter(filter.id)}
                  style={[
                    styles.filterChip,
                    isActive
                      ? { backgroundColor: theme.text }
                      : { backgroundColor: theme.backgroundElement },
                  ]}
                >
                  <ThemedText
                    style={[
                      styles.filterChipText,
                      { color: isActive ? theme.background : theme.textSecondary },
                    ]}
                  >
                    {filter.label}
                  </ThemedText>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          <View style={styles.listContainer}>
            {filteredHabits.map((habit) => {
              const todayRecord = habit.history[effectiveTodayStr] || {
                progress: 0,
                completed: false,
              };
              const progressPct =
                habit.progressTarget > 0
                  ? Math.min(100, Math.round((todayRecord.progress / habit.progressTarget) * 100))
                  : isRecordCompleted(habit, todayRecord)
                    ? 100
                    : 0;
              const activeIndex = activeHabits.findIndex((h) => h.id === habit.id);

              const gridCells =
                viewMode === 'grid'
                  ? buildDateCellsForRange(effectiveTodayStr, 84, (dateStr) => {
                      const rec = habit.history[dateStr];
                      if (isRecordSkipped(rec)) return -1;
                      if (isRecordCompleted(habit, rec)) return 1;
                      if (rec && habit.progressTarget > 0 && habit.habitType !== 'quit') {
                        return Math.min(0.7, rec.progress / habit.progressTarget);
                      }
                      return 0;
                    })
                  : [];

              return (
                <TouchableOpacity
                  key={habit.id}
                  activeOpacity={0.9}
                  onPress={() => router.navigate(`/habit/${habit.id}` as any)}
                  style={[
                    styles.habitCard,
                    { backgroundColor: scheme === 'dark' ? '#1c1d20' : '#f8f9fa' },
                  ]}
                >
                  <View style={styles.cardHeaderRow}>
                    <View style={[styles.iconWrapper, { backgroundColor: habit.color + '18' }]}>
                      <ThemedText style={styles.emojiText}>{habit.icon}</ThemedText>
                    </View>
                    <View style={styles.habitMeta}>
                      <ThemedText style={styles.habitName} numberOfLines={1}>
                        {habit.name}
                      </ThemedText>
                      <View style={styles.freqRow}>
                        <Ionicons name="calendar-outline" color={theme.textSecondary} size={11} />
                        <ThemedText themeColor="textSecondary" style={styles.freqText}>
                          {formatFrequencyLabel(habit.frequency)}
                        </ThemedText>
                        {habit.reminderEnabled && (
                          <>
                            <ThemedText themeColor="textSecondary" style={styles.bullet}>
                              •
                            </ThemedText>
                            <Ionicons name="time-outline" color={theme.textSecondary} size={11} />
                            <ThemedText themeColor="textSecondary" style={styles.freqText}>
                              {habit.reminderTime}
                            </ThemedText>
                          </>
                        )}
                      </View>
                    </View>
                    <View style={[styles.strengthPill, { backgroundColor: habit.color + '18' }]}>
                      <ThemedText style={[styles.strengthPillText, { color: habit.color }]}>
                        {habit.habitStrength}%
                      </ThemedText>
                    </View>
                  </View>

                  {viewMode === 'grid' ? (
                    <View style={styles.gridBox}>
                      <HeatmapGrid
                        cells={gridCells}
                        accentColor={habit.color}
                        cellSize={11}
                        gap={3}
                      />
                    </View>
                  ) : (
                    <View style={styles.cardProgressSection}>
                      <View style={styles.progressLabelRow}>
                        <ThemedText type="small" themeColor="textSecondary">
                          {habit.habitType === 'quit' ? "Today's Limit" : "Today's Goal"}
                        </ThemedText>
                        <ThemedText type="smallBold" style={{ color: habit.color }}>
                          {habit.habitType === 'boolean'
                            ? isRecordCompleted(habit, todayRecord)
                              ? 'Done'
                              : 'Pending'
                            : `${todayRecord.progress}/${habit.progressTarget} ${habit.progressUnit}`}
                        </ThemedText>
                      </View>
                      <View style={styles.progressBarBg}>
                        <View
                          style={[
                            styles.progressBarFill,
                            { backgroundColor: habit.color, width: `${progressPct}%` },
                          ]}
                        />
                      </View>
                    </View>
                  )}

                  <View style={styles.cardFooter}>
                    <View style={styles.streakIndicator}>
                      <Ionicons name="flame" color="#f97316" size={14} />
                      <ThemedText style={styles.streakLabel}>
                        {habit.streakCount} {habit.streakUnit}
                      </ThemedText>
                    </View>

                    <View style={styles.buttonsGroup}>
                      {!habit.isArchived && activeFilter === 'all' && activeIndex >= 0 && (
                        <>
                          <TouchableOpacity
                            onPress={(e) => {
                              e.stopPropagation();
                              handleMove(activeIndex, -1);
                            }}
                            disabled={activeIndex === 0}
                            style={[styles.actionButton, activeIndex === 0 && { opacity: 0.35 }]}
                          >
                            <Ionicons name="arrow-up" color={theme.text} size={13} />
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={(e) => {
                              e.stopPropagation();
                              handleMove(activeIndex, 1);
                            }}
                            disabled={activeIndex === activeHabits.length - 1}
                            style={[
                              styles.actionButton,
                              activeIndex === activeHabits.length - 1 && { opacity: 0.35 },
                            ]}
                          >
                            <Ionicons name="arrow-down" color={theme.text} size={13} />
                          </TouchableOpacity>
                        </>
                      )}

                      <TouchableOpacity
                        onPress={(e) => {
                          e.stopPropagation();
                          archiveHabit(habit.id, !habit.isArchived);
                        }}
                        style={styles.actionButton}
                      >
                        <Ionicons
                          name={habit.isArchived ? 'refresh-outline' : 'archive-outline'}
                          color={theme.text}
                          size={13}
                        />
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={(e) => {
                          e.stopPropagation();
                          openEdit(habit);
                        }}
                        style={styles.actionButton}
                      >
                        <Ionicons name="pencil" color={theme.text} size={13} />
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={(e) => {
                          e.stopPropagation();
                          handleDelete(habit);
                        }}
                        style={[styles.actionButton, styles.deleteButton]}
                      >
                        <Ionicons name="trash" color="#ef4444" size={13} />
                      </TouchableOpacity>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })}

            {filteredHabits.length === 0 && (
              <View style={styles.emptyContainer}>
                <Ionicons name="clipboard-outline" color={theme.textSecondary} size={44} />
                <ThemedText style={styles.emptyTitle}>
                  {activeFilter === 'archived'
                    ? 'No archived habits'
                    : activeHabits.length === 0
                      ? 'No habits yet'
                      : 'No matches found'}
                </ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.emptySubtitle}>
                  {activeFilter === 'archived'
                    ? 'Archived habits stay here with their full history intact.'
                    : activeHabits.length === 0
                      ? 'Create your first offline habit or grab a starter pack on Today.'
                      : 'Try adjusting your search or filter.'}
                </ThemedText>
                {activeHabits.length === 0 && activeFilter !== 'archived' && (
                  <TouchableOpacity
                    style={[styles.emptyCTA, { backgroundColor: theme.text }]}
                    onPress={openCreate}
                  >
                    <ThemedText style={[styles.emptyCTAText, { color: theme.background }]}>
                      Create First Habit
                    </ThemedText>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </View>
        </ScrollView>

        {/* FAB */}
        <TouchableOpacity
          activeOpacity={0.85}
          style={[styles.fab, { backgroundColor: theme.text }]}
          onPress={openCreate}
        >
          <Ionicons name="add" size={24} color={theme.background} />
        </TouchableOpacity>
      </SafeAreaView>

      <HabitFormModal
        visible={formVisible}
        initialHabit={editingHabit}
        onClose={() => {
          setFormVisible(false);
          setEditingHabit(null);
        }}
        onSave={async (data) => {
          if (editingHabit) {
            await updateHabit(editingHabit.id, data);
          } else {
            await addHabit(data);
          }
        }}
      />

      <StarterPackModal
        visible={packsVisible}
        selectedPack={selectedPack}
        onSelectPack={setSelectedPack}
        onClose={() => {
          setPacksVisible(false);
          setSelectedPack(null);
        }}
        onInstallPack={async (pack) => {
          await addHabitsBatch(pack.habits);
        }}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  title: { fontWeight: '800' },
  subtitle: { fontSize: 13, marginTop: 2, fontWeight: '500' },
  headerActionsRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one + 2 },
  viewToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + 2,
    borderRadius: 12,
  },
  viewToggleText: { fontSize: 12, fontWeight: '700' },
  searchContainer: { paddingHorizontal: Spacing.four, marginBottom: Spacing.two },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    borderRadius: 14,
    paddingHorizontal: Spacing.three,
  },
  searchInput: { flex: 1, fontSize: 14, fontWeight: '600', padding: 0 },
  filterChipsScroll: { marginBottom: Spacing.two },
  filterScrollContent: { paddingHorizontal: Spacing.four, gap: Spacing.two },
  filterChip: {
    paddingVertical: Spacing.one + 2,
    paddingHorizontal: Spacing.three,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterChipText: { fontSize: 12, fontWeight: '700' },
  scrollContent: {
    paddingHorizontal: Spacing.four,
    paddingBottom: BottomTabInset + Spacing.six,
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    width: '100%',
  },
  listContainer: { gap: Spacing.three, marginBottom: Spacing.four },
  habitCard: { borderRadius: 22, padding: Spacing.four, gap: Spacing.three },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'center' },
  iconWrapper: {
    width: 44,
    height: 44,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emojiText: { fontSize: 22 },
  habitMeta: { marginLeft: Spacing.three, flex: 1 },
  habitName: { fontSize: 16, fontWeight: '700' },
  freqRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  bullet: { fontSize: 12, marginHorizontal: 2 },
  freqText: { fontSize: 11, fontWeight: '600' },
  strengthPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  strengthPillText: { fontSize: 11, fontWeight: '800' },
  gridBox: { paddingVertical: 2 },
  cardProgressSection: { gap: Spacing.one },
  progressLabelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  progressBarBg: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(148, 163, 184, 0.14)',
    overflow: 'hidden',
  },
  progressBarFill: { height: '100%', borderRadius: 3 },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  streakIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(249, 115, 22, 0.08)',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 8,
    gap: 4,
  },
  streakLabel: { fontSize: 11, fontWeight: '700', color: '#ea580c' },
  buttonsGroup: { flexDirection: 'row', gap: Spacing.one + 2 },
  actionButton: {
    width: 30,
    height: 30,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(148, 163, 184, 0.1)',
  },
  deleteButton: { backgroundColor: 'rgba(239, 68, 68, 0.1)' },
  fab: {
    position: 'absolute',
    bottom: BottomTabInset + Spacing.four,
    right: Spacing.four,
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 5,
  },
  emptyContainer: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60, gap: Spacing.two },
  emptyTitle: { fontSize: 16, fontWeight: '800', marginTop: Spacing.one },
  emptySubtitle: { textAlign: 'center', fontSize: 13, maxWidth: 260, lineHeight: 18, marginBottom: Spacing.two },
  emptyCTA: { paddingVertical: Spacing.two, paddingHorizontal: Spacing.four, borderRadius: 12 },
  emptyCTAText: { fontSize: 13, fontWeight: '700' },
});
