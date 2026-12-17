import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

import { AvatarBadge } from '@/components/avatar-badge';
import { FocusTimerModal } from '@/components/focus-timer-modal';
import { HabitCard } from '@/components/habit-card';
import { HabitFormModal } from '@/components/habit-form-modal';
import { QuickActionSheet } from '@/components/quick-action-sheet';
import { RewardVaultModal } from '@/components/reward-vault-modal';
import { StarterPackModal } from '@/components/starter-pack-modal';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { EmptyState } from '@/components/ui/empty-state';
import { ProgressBar } from '@/components/ui/progress-bar';
import { ProgressRing } from '@/components/ui/progress-ring';
import { StatusPill } from '@/components/ui/status-pill';
import { useToast } from '@/components/ui/toast-banner';
import { STARTER_PACKS, type StarterPack } from '@/constants/presets';
import {
  BottomTabInset,
  MaxContentWidth,
  Radius,
  Spacing,
  Typography,
} from '@/constants/theme';
import {
  useHabits,
  type Habit,
  type NewHabitInput,
  type TimeOfDay,
} from '@/context/habits-context';
import { useTheme } from '@/hooks/use-theme';
import { isNoShortsNativeSupported } from '@/services/no-shorts';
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
    readyRewards,
    claimedRewards,
    effectiveTodayStr,
    addHabit,
    updateHabit,
    toggleHabitComplete,
    updateHabitProgress,
    skipHabitDay,
    updateDayNote,
    addHabitsBatch,
    claimReward,
  } = useHabits();
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();

  const [selectedDateStr, setSelectedDateStr] = useState<string>(effectiveTodayStr);
  const prevEffectiveTodayRef = useRef<string>(effectiveTodayStr);

  // Sync selectedDateStr automatically if effectiveTodayStr rolls over at midnight/cutoff
  useEffect(() => {
    if (prevEffectiveTodayRef.current !== effectiveTodayStr) {
      if (selectedDateStr === prevEffectiveTodayRef.current) {
        setSelectedDateStr(effectiveTodayStr);
      }
      prevEffectiveTodayRef.current = effectiveTodayStr;
    }
  }, [effectiveTodayStr, selectedDateStr]);

  const [slotFilter, setSlotFilter] = useState<'all' | 'remaining' | TimeOfDay>('all');
  const [timerHabit, setTimerHabit] = useState<Habit | null>(null);
  const [quickActionHabit, setQuickActionHabit] = useState<Habit | null>(null);
  const [formVisible, setFormVisible] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [packsVisible, setPacksVisible] = useState(false);
  const [previewPack, setPreviewPack] = useState<StarterPack | null>(null);
  const [vaultVisible, setVaultVisible] = useState(false);

  const activeDateStr = selectedDateStr || effectiveTodayStr;
  const activeDate = useMemo(() => parseLocalDate(activeDateStr), [activeDateStr]);
  const isTodaySelected = activeDateStr === effectiveTodayStr;
  const isFutureSelected = activeDateStr > effectiveTodayStr;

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

  const dailyGoalTarget = settings.dailyGoalTarget > 0 ? settings.dailyGoalTarget : 0;
  const dailyGoalPct =
    dailyGoalTarget > 0 ? Math.min(100, Math.round((completedCount / dailyGoalTarget) * 100)) : 0;

  const getGreeting = () => {
    const hr = new Date().getHours();
    if (hr < 12) return 'Good Morning';
    if (hr < 17) return 'Good Afternoon';
    return 'Good Evening';
  };

  const displayName = settings.profile.name.trim();
  const greetingText = displayName ? `${getGreeting()}, ${displayName}` : getGreeting();

  const formattedDate = activeDate.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  // Live Detox status pill descriptor
  const detoxPillInfo = useMemo(() => {
    if (settings.noShortsEnabled && settings.shortsAllowanceLimit > 0) {
      return {
        label: `Allowance ${settings.shortsWatchedCount}/${settings.shortsAllowanceLimit}`,
        tone: 'warning' as const,
        icon: 'hourglass-outline' as const,
      };
    }
    if (settings.noShortsEnabled) {
      return {
        label: isNoShortsNativeSupported() ? 'Shield On' : 'Shield Armed',
        tone: 'detox' as const,
        icon: 'shield-checkmark' as const,
      };
    }
    return {
      label: 'Shield Off',
      tone: 'neutral' as const,
      icon: 'shield-outline' as const,
    };
  }, [settings.noShortsEnabled, settings.shortsAllowanceLimit, settings.shortsWatchedCount]);

  // Day-level completion indicator for 7-day strip dots
  const dayCompletionDots = useMemo(() => {
    const map: Record<string, 'none' | 'partial' | 'full'> = {};
    for (const dateStr of past7Days) {
      const d = parseLocalDate(dateStr);
      const sched = activeHabits.filter((h) =>
        isHabitScheduledOnFrequency(h.frequency, d, h.createdAt)
      );
      if (sched.length === 0) {
        map[dateStr] = 'none';
        continue;
      }
      const done = sched.filter((h) => isRecordCompleted(h, h.history[dateStr])).length;
      if (done === sched.length) map[dateStr] = 'full';
      else if (done > 0) map[dateStr] = 'partial';
      else map[dateStr] = 'none';
    }
    return map;
  }, [past7Days, activeHabits]);

  const handleInstallPack = async (pack: StarterPack) => {
    await addHabitsBatch(pack.habits);
    showToast({ message: `Added ${pack.habits.length} habits from ${pack.title}`, tone: 'success' });
  };

  const handleSaveHabitForm = async (data: NewHabitInput) => {
    if (editingHabit) {
      await updateHabit(editingHabit.id, data);
      showToast({ message: `Updated "${data.name}"`, tone: 'success' });
    } else {
      await addHabit(data);
      showToast({ message: `Created "${data.name}"`, tone: 'success' });
    }
  };

  const handleClaimReward = async (claimId: string) => {
    const claim = readyRewards.find((c) => c.id === claimId);
    await claimReward(claimId);
    if (claim) {
      showToast({ message: `Claimed "${claim.rewardTitle}"`, tone: 'success' });
    }
  };

  const getReadyClaimForHabit = (habitId: string) =>
    readyRewards.find((c) => c.habitId === habitId && (c.trigger !== 'daily' || c.earnedDate === activeDateStr));

  const isHabitRewardClaimedForDate = (habitId: string) =>
    claimedRewards.some(
      (c) => c.habitId === habitId && c.trigger === 'daily' && c.earnedDate === activeDateStr
    );

  const fabBottom = Math.max(insets.bottom, 12) + (Platform.OS === 'web' ? 76 : 16);

  return (
    <View style={[styles.container, { backgroundColor: theme.canvas }]}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        {/* 1. Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Text style={[Typography.meta, { color: theme.textSecondary }]} numberOfLines={1}>
              {greetingText}
            </Text>
            <Text style={[Typography.screenTitle, { color: theme.textPrimary }]} numberOfLines={1}>
              {isTodaySelected
                ? 'Today'
                : activeDate.toLocaleDateString('en-US', {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                  })}
            </Text>
            <Text style={[Typography.micro, { color: theme.textSecondary }]} numberOfLines={1}>
              {formattedDate}
            </Text>
          </View>

          <View style={styles.headerRight}>
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => router.navigate('/focus' as any)}
              accessibilityRole="button"
              accessibilityLabel={`Digital detox status: ${detoxPillInfo.label}. Open Focus hub.`}
            >
              <StatusPill
                label={detoxPillInfo.label}
                tone={detoxPillInfo.tone}
                icon={
                  <Ionicons
                    name={detoxPillInfo.icon}
                    size={13}
                    color={
                      detoxPillInfo.tone === 'detox'
                        ? theme.detox
                        : detoxPillInfo.tone === 'warning'
                          ? theme.warning
                          : theme.textSecondary
                    }
                  />
                }
              />
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => router.navigate('/profile' as any)}
              accessibilityRole="button"
              accessibilityLabel="Open Profile and Settings"
              style={styles.avatarBtn}
            >
              <AvatarBadge
                avatar={settings.profile.avatar}
                name={settings.profile.name}
                size={42}
              />
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: BottomTabInset + 84 },
          ]}
        >
          {/* 2. Seven-Day Retroactive Date Strip */}
          <View style={styles.weekStrip}>
            {past7Days.map((dateStr) => {
              const d = parseLocalDate(dateStr);
              const selected = dateStr === activeDateStr;
              const isTod = dateStr === effectiveTodayStr;
              const isFuture = dateStr > effectiveTodayStr;
              const dayLetter = d.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 2);
              const dotState = dayCompletionDots[dateStr] || 'none';

              return (
                <TouchableOpacity
                  key={dateStr}
                  disabled={isFuture}
                  onPress={() => setSelectedDateStr(dateStr)}
                  accessibilityRole="button"
                  accessibilityState={{ selected, disabled: isFuture }}
                  accessibilityLabel={`Select ${d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}`}
                  style={[
                    styles.dayChip,
                    {
                      backgroundColor: selected ? theme.textPrimary : theme.surface,
                      borderColor: isTod && !selected ? theme.primary : theme.border,
                      borderWidth: isTod && !selected ? 1.5 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      Typography.micro,
                      {
                        color: selected
                          ? theme.canvas
                          : isTod
                            ? theme.primary
                            : theme.textSecondary,
                      },
                    ]}
                  >
                    {isTod ? 'Tod' : dayLetter}
                  </Text>
                  <Text
                    style={[
                      Typography.cardTitle,
                      Typography.tabular,
                      {
                        fontSize: 15,
                        color: selected ? theme.canvas : theme.textPrimary,
                      },
                    ]}
                  >
                    {d.getDate()}
                  </Text>
                  <View
                    style={[
                      styles.dayDot,
                      {
                        backgroundColor:
                          dotState === 'full'
                            ? selected
                              ? theme.primary
                              : theme.primary
                            : dotState === 'partial'
                              ? theme.reward
                              : 'transparent',
                      },
                    ]}
                  />
                </TouchableOpacity>
              );
            })}
          </View>

          {activeHabits.length === 0 ? (
            /* Empty State when 0 habits exist */
            <View style={styles.emptyWrap}>
              <EmptyState
                icon={<Ionicons name="sparkles" size={28} color={theme.primary} />}
                title="Build consistency. Protect your focus."
                description="100% offline & private on this device. Start with a custom habit or install a curated starter pack."
                primaryActionLabel="Create First Habit"
                onPrimaryAction={() => {
                  setEditingHabit(null);
                  setFormVisible(true);
                }}
                secondaryActionLabel="Browse Starter Packs"
                onSecondaryAction={() => {
                  setPreviewPack(null);
                  setPacksVisible(true);
                }}
              />

              <View style={styles.sectionHeader}>
                <Text style={[Typography.sectionTitle, { color: theme.textPrimary }]}>
                  Starter Packs
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    setPreviewPack(null);
                    setPacksVisible(true);
                  }}
                >
                  <Text style={[Typography.meta, { color: theme.primary }]}>See All</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.packsGrid}>
                {STARTER_PACKS.map((pack) => (
                  <AppCard
                    key={pack.id}
                    onPress={() => {
                      setPreviewPack(pack);
                      setPacksVisible(true);
                    }}
                    padding={Spacing.base}
                    style={styles.packCard}
                  >
                    <View
                      style={[
                        styles.packIconBox,
                        { backgroundColor: pack.accentColor + '1A' },
                      ]}
                    >
                      <Text style={{ fontSize: 20 }}>{pack.icon}</Text>
                    </View>
                    <Text
                      style={[Typography.cardTitle, { color: theme.textPrimary, fontSize: 14 }]}
                      numberOfLines={1}
                    >
                      {pack.title}
                    </Text>
                    <Text style={[Typography.micro, { color: theme.textSecondary }]} numberOfLines={1}>
                      {pack.audience} · {pack.habits.length} habits
                    </Text>
                  </AppCard>
                ))}
              </View>
            </View>
          ) : (
            <>
              {/* 3. Daily Summary Hero Card */}
              <AppCard style={styles.heroCard}>
                <View style={styles.heroRow}>
                  <ProgressRing
                    size={104}
                    strokeWidth={9}
                    progress={completionRate}
                    accentColor={theme.primary}
                    trackColor={theme.subtle}
                  >
                    <Text style={[Typography.sectionTitle, Typography.tabular, { color: theme.textPrimary }]}>
                      {completionRate}%
                    </Text>
                    <Text style={[Typography.micro, Typography.tabular, { color: theme.textSecondary }]}>
                      {completedCount}/{totalScheduled}
                    </Text>
                  </ProgressRing>

                  <View style={styles.heroInfo}>
                    <StatusPill
                      label="Offline · On-Device"
                      tone="primary"
                      icon={<Ionicons name="shield-checkmark" size={12} color={theme.primary} />}
                      style={{ alignSelf: 'flex-start' }}
                    />
                    <Text style={[Typography.cardTitle, { color: theme.textPrimary, marginTop: Spacing.sm }]}>
                      {totalScheduled === 0
                        ? 'Rest day scheduled'
                        : completionRate === 100
                          ? 'Clean sweep today!'
                          : `${totalScheduled - completedCount} habit${totalScheduled - completedCount === 1 ? '' : 's'} remaining`}
                    </Text>
                    <Text style={[Typography.meta, { color: theme.textSecondary, marginTop: 2 }]}>
                      {totalScheduled === 0
                        ? 'No habits scheduled for this day.'
                        : `${completedCount} of ${totalScheduled} completed`}
                    </Text>

                    {readyRewards.length > 0 && (
                      <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={() => setVaultVisible(true)}
                        style={[styles.rewardReadyRow, { backgroundColor: theme.rewardSoft }]}
                      >
                        <Text style={{ fontSize: 13 }}>{readyRewards[0].rewardIcon || '🎁'}</Text>
                        <Text style={[Typography.micro, { color: theme.reward, fontWeight: '800', flex: 1 }]} numberOfLines={1}>
                          {readyRewards.length} reward{readyRewards.length === 1 ? '' : 's'} ready — Tap to open Vault
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>

                {dailyGoalTarget > 0 && (
                  <View style={[styles.targetWrap, { borderTopColor: theme.border }]}>
                    <View style={styles.targetHeader}>
                      <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                        Daily Target
                      </Text>
                      <Text style={[Typography.micro, Typography.tabular, { color: theme.textPrimary }]}>
                        {completedCount} / {dailyGoalTarget} ({dailyGoalPct}%)
                      </Text>
                    </View>
                    <ProgressBar progress={dailyGoalPct} color={theme.primary} height={6} />
                  </View>
                )}
              </AppCard>

              {/* 4. Quick-Launch Area: Start Focus + Detox Shield */}
              <View style={styles.quickLaunchRow}>
                <AppButton
                  label="Start Focus"
                  onPress={() => router.navigate('/focus' as any)}
                  variant="primary"
                  accentColor={theme.focus}
                  icon={<Ionicons name="timer-outline" size={18} color="#FFFFFF" />}
                  style={{ flex: 1.25 }}
                />
                <AppButton
                  label={detoxPillInfo.label}
                  onPress={() => router.navigate('/focus' as any)}
                  variant="secondary"
                  icon={
                    <Ionicons
                      name={detoxPillInfo.icon}
                      size={17}
                      color={
                        detoxPillInfo.tone === 'detox'
                          ? theme.detox
                          : detoxPillInfo.tone === 'warning'
                            ? theme.warning
                            : theme.textPrimary
                      }
                    />
                  }
                  style={{ flex: 1 }}
                />
              </View>

              {/* 5. Habit Filters */}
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
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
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
                          {
                            color: active ? theme.canvas : theme.textSecondary,
                          },
                        ]}
                      >
                        {chip.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* 6. Routine-Grouped Habit List */}
              <View style={styles.listSection}>
                {totalScheduled === 0 ? (
                  <EmptyState
                    icon={<Ionicons name="moon-outline" size={24} color={theme.textSecondary} />}
                    iconBgColor={theme.subtle}
                    title="Rest day"
                    description="You have no habits scheduled on this date. Pick another day or create a new daily habit."
                    primaryActionLabel="Create Habit"
                    onPrimaryAction={() => {
                      setEditingHabit(null);
                      setFormVisible(true);
                    }}
                  />
                ) : visibleHabits.length === 0 ? (
                  <EmptyState
                    icon={<Ionicons name="checkmark-done-circle" size={26} color={theme.primary} />}
                    title={
                      slotFilter === 'remaining'
                        ? 'All done for this view!'
                        : 'Nothing in this time block'
                    }
                    description={
                      slotFilter === 'remaining'
                        ? 'Every scheduled habit is completed or skipped.'
                        : 'Switch back to All to see all scheduled habits.'
                    }
                    primaryActionLabel="Show All Habits"
                    onPrimaryAction={() => setSlotFilter('all')}
                  />
                ) : slotFilter === 'all' ? (
                  TIME_SECTIONS.map((sec) => {
                    const group = visibleHabits.filter((h) => h.timeOfDay === sec.key);
                    if (group.length === 0) return null;
                    return (
                      <View key={sec.key} style={styles.groupBlock}>
                        <View style={styles.groupHeader}>
                          <Ionicons name={sec.icon} size={15} color={theme.textSecondary} />
                          <Text style={[Typography.meta, { color: theme.textSecondary }]}>
                            {sec.label}
                          </Text>
                        </View>
                        {group.map((habit) => (
                          <HabitCard
                            key={habit.id}
                            habit={habit}
                            dateStr={activeDateStr}
                            readOnly={isFutureSelected}
                            readyClaim={getReadyClaimForHabit(habit.id)}
                            isClaimedToday={isHabitRewardClaimedForDate(habit.id)}
                            onPress={() => router.navigate(`/habit/${habit.id}` as any)}
                            onOpenQuickActions={() => setQuickActionHabit(habit)}
                            onToggleComplete={() => toggleHabitComplete(habit.id, activeDateStr)}
                            onIncrementProgress={(next) =>
                              updateHabitProgress(habit.id, activeDateStr, next)
                            }
                            onStartTimer={() => setTimerHabit(habit)}
                            onClaimReward={handleClaimReward}
                          />
                        ))}
                      </View>
                    );
                  })
                ) : (
                  visibleHabits.map((habit) => (
                    <HabitCard
                      key={habit.id}
                      habit={habit}
                      dateStr={activeDateStr}
                      readOnly={isFutureSelected}
                      readyClaim={getReadyClaimForHabit(habit.id)}
                      isClaimedToday={isHabitRewardClaimedForDate(habit.id)}
                      onPress={() => router.navigate(`/habit/${habit.id}` as any)}
                      onOpenQuickActions={() => setQuickActionHabit(habit)}
                      onToggleComplete={() => toggleHabitComplete(habit.id, activeDateStr)}
                      onIncrementProgress={(next) =>
                        updateHabitProgress(habit.id, activeDateStr, next)
                      }
                      onStartTimer={() => setTimerHabit(habit)}
                      onClaimReward={handleClaimReward}
                    />
                  ))
                )}
              </View>
            </>
          )}
        </ScrollView>

        {/* 7. Floating Quick-Add (+) */}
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

      {/* Modals & Sheets */}
      <QuickActionSheet
        visible={Boolean(quickActionHabit)}
        habit={quickActionHabit}
        dateStr={activeDateStr}
        readOnly={isFutureSelected}
        readyClaim={quickActionHabit ? getReadyClaimForHabit(quickActionHabit.id) : undefined}
        onClose={() => setQuickActionHabit(null)}
        onToggleComplete={() => {
          if (!quickActionHabit) return;
          toggleHabitComplete(quickActionHabit.id, activeDateStr);
        }}
        onAddProgress={(nextValue) => {
          if (!quickActionHabit) return;
          updateHabitProgress(quickActionHabit.id, activeDateStr, nextValue);
        }}
        onStartTimer={() => {
          if (!quickActionHabit) return;
          setTimerHabit(quickActionHabit);
        }}
        onSkipDay={() => {
          if (!quickActionHabit) return;
          skipHabitDay(quickActionHabit.id, activeDateStr);
          showToast({ message: 'Streak frozen for this day', tone: 'info' });
        }}
        onUndoSkip={() => {
          if (!quickActionHabit) return;
          updateHabitProgress(quickActionHabit.id, activeDateStr, 0, {
            completed: false,
            status: 'partial',
          });
          showToast({ message: 'Skip removed', tone: 'info' });
        }}
        onSaveNote={(note) => {
          if (!quickActionHabit) return;
          updateDayNote(quickActionHabit.id, activeDateStr, note);
          showToast({ message: 'Check-in note saved', tone: 'success' });
        }}
        onClaimReward={handleClaimReward}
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
          const prev = timerHabit.history[activeDateStr]?.progress || 0;
          await updateHabitProgress(timerHabit.id, activeDateStr, prev + minutesLogged, {
            durationSeconds,
          });
          showToast({ message: `Logged ${minutesLogged}m focus`, tone: 'success' });
        }}
      />

      <HabitFormModal
        visible={formVisible}
        initialHabit={editingHabit}
        onClose={() => {
          setFormVisible(false);
          setEditingHabit(null);
        }}
        onSave={handleSaveHabitForm}
      />

      <StarterPackModal
        visible={packsVisible}
        selectedPack={previewPack}
        onSelectPack={setPreviewPack}
        onClose={() => {
          setPacksVisible(false);
          setPreviewPack(null);
        }}
        onInstallPack={handleInstallPack}
      />

      <RewardVaultModal visible={vaultVisible} onClose={() => setVaultVisible(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
    gap: Spacing.md,
  },
  headerLeft: {
    flex: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  avatarBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
  },
  weekStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.xs + 2,
    marginBottom: Spacing.base,
  },
  dayChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
    minHeight: 62,
    justifyContent: 'space-between',
  },
  dayDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  heroCard: {
    marginBottom: Spacing.md,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.base,
  },
  heroInfo: {
    flex: 1,
    minWidth: 0,
  },
  rewardReadyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    borderRadius: Radius.sm,
  },
  targetWrap: {
    marginTop: Spacing.base,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    gap: 6,
  },
  targetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  quickLaunchRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.base,
  },
  filterRow: {
    gap: Spacing.sm,
    paddingBottom: Spacing.md,
  },
  filterChip: {
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.pill,
    borderWidth: 1,
    minHeight: 38,
    justifyContent: 'center',
  },
  listSection: {
    marginTop: Spacing.xs,
  },
  groupBlock: {
    marginBottom: Spacing.sm,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: Spacing.sm,
    paddingHorizontal: 2,
  },
  emptyWrap: {
    gap: Spacing.base,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.xs,
  },
  packsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
  },
  packCard: {
    width: '48%',
    flexGrow: 1,
    gap: 6,
  },
  packIconBox: {
    width: 40,
    height: 40,
    borderRadius: Radius.sm + 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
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
