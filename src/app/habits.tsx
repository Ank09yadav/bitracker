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
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { FocusTimerModal } from '@/components/focus-timer-modal';
import { HabitCard } from '@/components/habit-card';
import { HabitFormModal } from '@/components/habit-form-modal';
import { HeatmapGrid, buildDateCellsForRange } from '@/components/heatmap-grid';
import { QuickActionSheet } from '@/components/quick-action-sheet';
import { RewardVaultModal } from '@/components/reward-vault-modal';
import { StarterPackModal } from '@/components/starter-pack-modal';
import { AppCard } from '@/components/ui/app-card';
import { AppHeader } from '@/components/ui/app-header';
import { AppInput } from '@/components/ui/app-input';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusPill } from '@/components/ui/status-pill';
import { useToast } from '@/components/ui/toast-banner';
import type { StarterPack } from '@/constants/presets';
import {
  BottomTabInset,
  MaxContentWidth,
  Radius,
  Spacing,
  Typography,
} from '@/constants/theme';
import { useHabits, type Habit, type NewHabitInput } from '@/context/habits-context';
import { useTheme } from '@/hooks/use-theme';
import { formatFrequencyLabel } from '@/utils/date';
import { isRecordCompleted, isRecordSkipped } from '@/utils/scoring';

type FilterType = 'all' | 'daily' | 'weekdays' | 'flexible' | 'archived';

export default function HabitsScreen() {
  const {
    activeHabits,
    archivedHabits,
    readyRewards,
    claimedRewards,
    effectiveTodayStr,
    addHabit,
    addHabitsBatch,
    updateHabit,
    deleteHabit,
    archiveHabit,
    reorderHabits,
    toggleHabitComplete,
    updateHabitProgress,
    skipHabitDay,
    updateDayNote,
    claimReward,
  } = useHabits();
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();

  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');
  const [viewMode, setViewMode] = useState<'cards' | 'grid'>('cards');
  const [reorderMode, setReorderMode] = useState(false);

  const [formVisible, setFormVisible] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [packsVisible, setPacksVisible] = useState(false);
  const [selectedPack, setSelectedPack] = useState<StarterPack | null>(null);
  const [vaultVisible, setVaultVisible] = useState(false);
  const [quickActionHabit, setQuickActionHabit] = useState<Habit | null>(null);
  const [timerHabit, setTimerHabit] = useState<Habit | null>(null);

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
      showToast({ message: `Deleted "${habit.name}"`, tone: 'info' });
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

  const handleSaveForm = async (data: NewHabitInput) => {
    if (editingHabit) {
      await updateHabit(editingHabit.id, data);
      showToast({ message: `Updated "${data.name}"`, tone: 'success' });
    } else {
      await addHabit(data);
      showToast({ message: `Created "${data.name}"`, tone: 'success' });
    }
  };

  const fabBottom = Math.max(insets.bottom, 12) + (Platform.OS === 'web' ? 76 : 16);

  return (
    <View style={[styles.container, { backgroundColor: theme.canvas }]}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <AppHeader
          title="Habits"
          subtitle={`${activeHabits.length} active · ${archivedHabits.length} archived`}
          rightSlot={
            <View style={styles.headerActions}>
              <TouchableOpacity
                onPress={() => setVaultVisible(true)}
                accessibilityRole="button"
                accessibilityLabel="Open Treat Vault"
                style={[
                  styles.iconPillBtn,
                  {
                    backgroundColor: readyRewards.length > 0 ? theme.rewardSoft : theme.surface,
                    borderColor: readyRewards.length > 0 ? theme.reward + '55' : theme.border,
                  },
                ]}
              >
                <Ionicons name="gift-outline" size={16} color={theme.reward} />
                <Text
                  style={[
                    Typography.micro,
                    Typography.tabular,
                    { color: readyRewards.length > 0 ? theme.reward : theme.textPrimary },
                  ]}
                >
                  {readyRewards.length > 0 ? `${readyRewards.length}` : 'Vault'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  setSelectedPack(null);
                  setPacksVisible(true);
                }}
                accessibilityRole="button"
                accessibilityLabel="Browse Starter Packs"
                style={[
                  styles.iconPillBtn,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Ionicons name="albums-outline" size={16} color={theme.textPrimary} />
                <Text style={[Typography.micro, { color: theme.textPrimary }]}>Packs</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setViewMode((m) => (m === 'cards' ? 'grid' : 'cards'))}
                accessibilityRole="button"
                accessibilityLabel={`Switch to ${viewMode === 'cards' ? 'Grid' : 'List'} view`}
                style={[
                  styles.iconPillBtn,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Ionicons
                  name={viewMode === 'cards' ? 'grid-outline' : 'list-outline'}
                  size={16}
                  color={theme.textPrimary}
                />
                <Text style={[Typography.micro, { color: theme.textPrimary }]}>
                  {viewMode === 'cards' ? 'Grid' : 'List'}
                </Text>
              </TouchableOpacity>
            </View>
          }
        />

        {/* Search & Reorder Row */}
        <View style={styles.searchRow}>
          <AppInput
            placeholder="Search habits..."
            value={searchQuery}
            onChangeText={setSearchQuery}
            leftIcon={<Ionicons name="search" size={18} color={theme.textSecondary} />}
            rightSlot={
              searchQuery.length > 0 ? (
                <TouchableOpacity onPress={() => setSearchQuery('')}>
                  <Ionicons name="close-circle" size={18} color={theme.textSecondary} />
                </TouchableOpacity>
              ) : undefined
            }
            containerStyle={{ flex: 1 }}
          />
          {activeFilter === 'all' && activeHabits.length > 1 && viewMode === 'cards' && (
            <TouchableOpacity
              onPress={() => setReorderMode((r) => !r)}
              accessibilityRole="button"
              accessibilityLabel="Toggle Reorder Mode"
              style={[
                styles.reorderBtn,
                {
                  backgroundColor: reorderMode ? theme.textPrimary : theme.surface,
                  borderColor: reorderMode ? theme.textPrimary : theme.border,
                },
              ]}
            >
              <Ionicons
                name="swap-vertical"
                size={18}
                color={reorderMode ? theme.canvas : theme.textPrimary}
              />
            </TouchableOpacity>
          )}
        </View>

        {/* Filter Chips */}
        <View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterScroll}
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
              const active = activeFilter === filter.id;
              return (
                <TouchableOpacity
                  key={filter.id}
                  onPress={() => {
                    setActiveFilter(filter.id);
                    if (filter.id !== 'all') setReorderMode(false);
                  }}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: active ? theme.textPrimary : theme.surface,
                      borderColor: active ? theme.textPrimary : theme.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      Typography.meta,
                      { color: active ? theme.canvas : theme.textSecondary },
                    ]}
                  >
                    {filter.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: BottomTabInset + 84 },
          ]}
        >
          {filteredHabits.length === 0 ? (
            <EmptyState
              icon={
                <Ionicons
                  name={activeFilter === 'archived' ? 'archive-outline' : 'layers-outline'}
                  size={28}
                  color={theme.primary}
                />
              }
              title={
                activeFilter === 'archived'
                  ? 'No archived habits'
                  : activeHabits.length === 0
                    ? 'No habits yet'
                    : 'No matching habits'
              }
              description={
                activeFilter === 'archived'
                  ? 'Archived habits keep all their historical stats and can be restored anytime.'
                  : activeHabits.length === 0
                    ? 'Create your first offline habit or start fast with a curated Starter Pack.'
                    : 'Try clearing your search query or switching filter.'
              }
              primaryActionLabel={
                activeHabits.length === 0 && activeFilter !== 'archived'
                  ? 'Create First Habit'
                  : undefined
              }
              onPrimaryAction={() => {
                setEditingHabit(null);
                setFormVisible(true);
              }}
              secondaryActionLabel={
                activeHabits.length === 0 && activeFilter !== 'archived'
                  ? 'Browse Starter Packs'
                  : undefined
              }
              onSecondaryAction={() => {
                setSelectedPack(null);
                setPacksVisible(true);
              }}
            />
          ) : viewMode === 'grid' ? (
            <View style={styles.listGap}>
              {filteredHabits.map((habit) => {
                const gridCells = buildDateCellsForRange(effectiveTodayStr, 84, (dateStr) => {
                  const rec = habit.history[dateStr];
                  if (isRecordSkipped(rec)) return -1;
                  if (isRecordCompleted(habit, rec)) return 1;
                  if (rec && habit.progressTarget > 0 && habit.habitType !== 'quit') {
                    return Math.min(0.7, rec.progress / habit.progressTarget);
                  }
                  return 0;
                });

                return (
                  <AppCard
                    key={habit.id}
                    onPress={() => router.navigate(`/habit/${habit.id}` as any)}
                    style={styles.gridCard}
                  >
                    <View style={styles.gridHeader}>
                      <View style={[styles.gridIcon, { backgroundColor: habit.color + '1A' }]}>
                        <Text style={{ fontSize: 18 }}>{habit.icon}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[Typography.cardTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                          {habit.name}
                        </Text>
                        <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                          {formatFrequencyLabel(habit.frequency)} · 🔥 {habit.streakCount}
                          {habit.streakUnit === 'weeks' ? 'w' : 'd'}
                        </Text>
                      </View>
                      <StatusPill label={`${habit.habitStrength}%`} tone="primary" />
                    </View>

                    <HeatmapGrid
                      cells={gridCells}
                      accentColor={habit.color}
                      cellSize={11}
                      gap={3}
                      showLegend
                      rangeLabel="Last 84 days"
                    />
                  </AppCard>
                );
              })}
            </View>
          ) : reorderMode && activeFilter === 'all' ? (
            <View style={styles.listGap}>
              <StatusPill
                label="Reorder Mode — tap arrows to change priority"
                tone="focus"
                style={{ alignSelf: 'flex-start', marginBottom: 4 }}
              />
              {filteredHabits.map((habit) => {
                const activeIndex = activeHabits.findIndex((h) => h.id === habit.id);
                return (
                  <AppCard key={habit.id} padding={Spacing.md}>
                    <View style={styles.reorderCardRow}>
                      <Text style={{ fontSize: 22 }}>{habit.icon}</Text>
                      <View style={{ flex: 1 }}>
                        <Text style={[Typography.cardTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                          {habit.name}
                        </Text>
                        <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                          {formatFrequencyLabel(habit.frequency)}
                        </Text>
                      </View>
                      <View style={styles.reorderBtns}>
                        <TouchableOpacity
                          onPress={() => handleMove(activeIndex, -1)}
                          disabled={activeIndex === 0}
                          style={[
                            styles.arrowBtn,
                            { backgroundColor: theme.subtle },
                            activeIndex === 0 && { opacity: 0.35 },
                          ]}
                        >
                          <Ionicons name="arrow-up" size={16} color={theme.textPrimary} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => handleMove(activeIndex, 1)}
                          disabled={activeIndex === activeHabits.length - 1}
                          style={[
                            styles.arrowBtn,
                            { backgroundColor: theme.subtle },
                            activeIndex === activeHabits.length - 1 && { opacity: 0.35 },
                          ]}
                        >
                          <Ionicons name="arrow-down" size={16} color={theme.textPrimary} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  </AppCard>
                );
              })}
            </View>
          ) : (
            <View>
              {filteredHabits.map((habit) => {
                const readyClaim = readyRewards.find(
                  (c) => c.habitId === habit.id && (c.trigger !== 'daily' || c.earnedDate === effectiveTodayStr)
                );
                const claimedToday = claimedRewards.some(
                  (c) => c.habitId === habit.id && c.trigger === 'daily' && c.earnedDate === effectiveTodayStr
                );

                if (habit.isArchived) {
                  return (
                    <AppCard
                      key={habit.id}
                      onPress={() => router.navigate(`/habit/${habit.id}` as any)}
                      style={{ marginBottom: Spacing.md }}
                    >
                      <View style={styles.archivedRow}>
                        <Text style={{ fontSize: 22 }}>{habit.icon}</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={[Typography.cardTitle, { color: theme.textPrimary }]}>
                            {habit.name}
                          </Text>
                          <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                            {formatFrequencyLabel(habit.frequency)} · Best {habit.longestStreak}{' '}
                            {habit.streakUnit}
                          </Text>
                        </View>
                        <TouchableOpacity
                          onPress={() => {
                            archiveHabit(habit.id, false);
                            showToast({ message: `Restored "${habit.name}"`, tone: 'success' });
                          }}
                          style={[styles.archiveAction, { backgroundColor: theme.primarySoft }]}
                        >
                          <Ionicons name="refresh-outline" size={16} color={theme.primary} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => handleDelete(habit)}
                          style={[styles.archiveAction, { backgroundColor: theme.dangerSoft }]}
                        >
                          <Ionicons name="trash-outline" size={16} color={theme.danger} />
                        </TouchableOpacity>
                      </View>
                    </AppCard>
                  );
                }

                return (
                  <HabitCard
                    key={habit.id}
                    habit={habit}
                    dateStr={effectiveTodayStr}
                    readyClaim={readyClaim}
                    isClaimedToday={claimedToday}
                    onPress={() => router.navigate(`/habit/${habit.id}` as any)}
                    onOpenQuickActions={() => setQuickActionHabit(habit)}
                    onToggleComplete={() => toggleHabitComplete(habit.id, effectiveTodayStr)}
                    onIncrementProgress={(next) =>
                      updateHabitProgress(habit.id, effectiveTodayStr, next)
                    }
                    onStartTimer={() => setTimerHabit(habit)}
                    onClaimReward={async (claimId) => {
                      await claimReward(claimId);
                      showToast({ message: 'Reward claimed!', tone: 'success' });
                    }}
                  />
                );
              })}
            </View>
          )}
        </ScrollView>

        {/* FAB */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => {
            setEditingHabit(null);
            setFormVisible(true);
          }}
          accessibilityRole="button"
          accessibilityLabel="Create habit"
          style={[
            styles.fab,
            {
              backgroundColor: theme.textPrimary,
              bottom: fabBottom,
            },
          ]}
        >
          <Ionicons name="add" size={26} color={theme.canvas} />
        </TouchableOpacity>
      </SafeAreaView>

      <QuickActionSheet
        visible={Boolean(quickActionHabit)}
        habit={quickActionHabit}
        dateStr={effectiveTodayStr}
        readyClaim={
          quickActionHabit
            ? readyRewards.find(
                (c) =>
                  c.habitId === quickActionHabit.id &&
                  (c.trigger !== 'daily' || c.earnedDate === effectiveTodayStr)
              )
            : undefined
        }
        onClose={() => setQuickActionHabit(null)}
        onToggleComplete={() => {
          if (!quickActionHabit) return;
          toggleHabitComplete(quickActionHabit.id, effectiveTodayStr);
        }}
        onAddProgress={(next) => {
          if (!quickActionHabit) return;
          updateHabitProgress(quickActionHabit.id, effectiveTodayStr, next);
        }}
        onStartTimer={() => {
          if (!quickActionHabit) return;
          setTimerHabit(quickActionHabit);
        }}
        onSkipDay={() => {
          if (!quickActionHabit) return;
          skipHabitDay(quickActionHabit.id, effectiveTodayStr);
          showToast({ message: 'Streak frozen for today', tone: 'info' });
        }}
        onUndoSkip={() => {
          if (!quickActionHabit) return;
          updateHabitProgress(quickActionHabit.id, effectiveTodayStr, 0, {
            completed: false,
            status: 'partial',
          });
        }}
        onSaveNote={(note) => {
          if (!quickActionHabit) return;
          updateDayNote(quickActionHabit.id, effectiveTodayStr, note);
          showToast({ message: 'Note saved', tone: 'success' });
        }}
        onClaimReward={async (id) => {
          await claimReward(id);
          showToast({ message: 'Reward claimed!', tone: 'success' });
        }}
        onOpenDetails={() => {
          if (!quickActionHabit) return;
          router.navigate(`/habit/${quickActionHabit.id}` as any);
        }}
        onEditHabit={() => {
          if (!quickActionHabit) return;
          setEditingHabit(quickActionHabit);
          setFormVisible(true);
        }}
      />

      <FocusTimerModal
        visible={Boolean(timerHabit)}
        habit={timerHabit}
        onClose={() => setTimerHabit(null)}
        onCompleteMinutes={async (minutesLogged, durationSeconds) => {
          if (!timerHabit) return;
          const prev = timerHabit.history[effectiveTodayStr]?.progress || 0;
          await updateHabitProgress(timerHabit.id, effectiveTodayStr, prev + minutesLogged, {
            durationSeconds,
          });
        }}
      />

      <HabitFormModal
        visible={formVisible}
        initialHabit={editingHabit}
        onClose={() => {
          setFormVisible(false);
          setEditingHabit(null);
        }}
        onSave={handleSaveForm}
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
          showToast({
            message: `Added ${pack.habits.length} habits from ${pack.title}`,
            tone: 'success',
          });
        }}
      />

      <RewardVaultModal visible={vaultVisible} onClose={() => setVaultVisible(false)} />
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
  headerActions: {
    flexDirection: 'row',
    gap: 6,
  },
  iconPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    borderWidth: 1,
    minHeight: 36,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  reorderBtn: {
    width: 52,
    height: 52,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterScroll: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
    paddingBottom: Spacing.md,
  },
  filterChip: {
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
  },
  listGap: {
    gap: Spacing.md,
  },
  gridCard: {
    gap: Spacing.md,
  },
  gridHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  gridIcon: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reorderCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  reorderBtns: {
    flexDirection: 'row',
    gap: 6,
  },
  arrowBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  archivedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  archiveAction: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fab: {
    position: 'absolute',
    right: Spacing.lg,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 6,
  },
});
