import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { AppState, Platform } from 'react-native';

import type {
  FocusSessionRecord,
  Habit,
  HabitProgress,
  InterventionRule,
  InterventionTrigger,
  LogStatus,
  NewHabitInput,
  RewardClaim,
  UserProfile,
  UserSettings,
} from '@/types/habit';
import {
  DEFAULT_USER_SETTINGS,
  deleteHabitFromStore,
  insertFocusSessionInStore,
  loadAllData,
  normalizeHabit,
  normalizeSettings,
  saveFocusSessionsToStore,
  saveHabitsToStore,
  saveRewardClaimsToStore,
  saveSettingsToStore,
  upsertHabitInStore,
  upsertHabitLogInStore,
  upsertRewardClaimInStore,
} from '@/db/storage';
import {
  formatLocalDate,
  getEffectiveToday,
  getEffectiveTodayString,
  isHabitScheduledOnFrequency,
} from '@/utils/date';
import {
  calculateHabitStrength,
  calculateStreakDetails,
  getLastCompletedDate,
  isRecordCompleted,
} from '@/utils/scoring';
import {
  cancelAllNotifications,
  cancelHabitNotification,
  scheduleHabitNotification,
  syncScheduledInterventionNotifications,
  syncSystemSummaryNotifications,
} from '@/services/notifications';
import { writeRollingAutoBackup } from '@/services/backup';
import {
  getNoShortsState,
  setNoShortsAllowance,
  syncNoShortsEnabled,
} from '@/services/no-shorts';
import { triggerLightHaptic, triggerSuccessHaptic } from '@/utils/haptics';

export type {
  Habit,
  HabitProgress,
  HabitType,
  HabitReward,
  RewardClaim,
  FocusDefaults,
  FocusSessionRecord,
  InterventionTrigger,
  InterventionRule,
  GoalOperator,
  TimeOfDay,
  LogStatus,
  FrequencyConfig,
  NewHabitInput,
  Salutation,
  UserProfile,
  UserSettings,
} from '@/types/habit';

// Backward-compatible helper exports
export function getLocalDateString(date?: Date, dayCutoffHour: number = 0): string {
  if (date) return formatLocalDate(date);
  return getEffectiveTodayString(dayCutoffHour);
}

export function isHabitScheduledOnDate(habit: Pick<Habit, 'frequency' | 'createdAt'>, date: Date): boolean {
  return isHabitScheduledOnFrequency(habit.frequency, date, habit.createdAt);
}

export function calculateStreak(
  habit: Pick<Habit, 'frequency' | 'history' | 'createdAt' | 'habitType' | 'goalOperator' | 'progressTarget'>,
  todayStr: string
): { currentStreak: number; longestStreak: number } {
  const res = calculateStreakDetails(habit, todayStr);
  return { currentStreak: res.currentStreak, longestStreak: res.longestStreak };
}

interface UpdateProgressOptions {
  completed?: boolean;
  status?: LogStatus;
  note?: string;
  durationSeconds?: number;
}

interface HabitsContextType {
  habits: Habit[];
  activeHabits: Habit[];
  archivedHabits: Habit[];
  settings: UserSettings;
  rewardClaims: RewardClaim[];
  readyRewards: RewardClaim[];
  claimedRewards: RewardClaim[];
  newlyUnlockedReward: RewardClaim | null;
  focusSessions: FocusSessionRecord[];
  effectiveTodayStr: string;
  storageBackend: 'sqlite' | 'async-storage';
  isLoading: boolean;
  addHabit: (habit: NewHabitInput) => Promise<void>;
  addHabitsBatch: (habitsData: NewHabitInput[]) => Promise<void>;
  updateHabit: (id: string, updatedFields: Partial<Omit<Habit, 'id' | 'history'>>) => Promise<void>;
  deleteHabit: (id: string) => Promise<void>;
  archiveHabit: (id: string, archived: boolean) => Promise<void>;
  reorderHabits: (orderedIds: string[]) => Promise<void>;
  updateHabitProgress: (
    id: string,
    dateStr: string,
    progressValue: number,
    options?: UpdateProgressOptions | boolean
  ) => Promise<void>;
  toggleHabitComplete: (id: string, dateStr: string) => Promise<void>;
  skipHabitDay: (id: string, dateStr: string, note?: string) => Promise<void>;
  logHabitSlip: (id: string, dateStr: string, note?: string) => Promise<void>;
  updateDayNote: (id: string, dateStr: string, note: string) => Promise<void>;
  clearHabitLog: (id: string, dateStr: string) => Promise<void>;
  claimReward: (claimId: string) => Promise<void>;
  dismissNewlyUnlockedReward: () => void;
  addFocusSession: (session: Omit<FocusSessionRecord, 'id'>) => Promise<FocusSessionRecord>;
  getActiveRuleForTrigger: (trigger: InterventionTrigger) => InterventionRule | null;
  recordInterventionTrigger: (ruleId: string) => Promise<void>;
  updateInterventionRule: (rule: InterventionRule) => Promise<void>;
  addInterventionRule: (rule: Omit<InterventionRule, 'id'>) => Promise<void>;
  deleteInterventionRule: (ruleId: string) => Promise<void>;
  updateSettings: (updatedSettings: Partial<UserSettings>) => Promise<void>;
  updateProfile: (profile: Partial<UserProfile>) => Promise<void>;
  restoreBackupData: (
    habits: Habit[],
    settings: UserSettings,
    rewardClaims?: RewardClaim[],
    focusSessions?: FocusSessionRecord[]
  ) => Promise<void>;
  resetAllData: () => Promise<void>;
  refreshStreaks: () => void;
}

const HabitsContext = createContext<HabitsContextType | undefined>(undefined);

function recomputeHabitMetrics(habit: Habit, todayStr: string): Habit {
  const streak = calculateStreakDetails(habit, todayStr);
  const strength = calculateHabitStrength(habit, todayStr);
  const lastCompleted = getLastCompletedDate(habit);
  return {
    ...habit,
    streakCount: streak.currentStreak,
    longestStreak: streak.longestStreak,
    streakUnit: streak.streakUnit,
    habitStrength: strength,
    lastCompletedDate: lastCompleted,
  };
}

export function HabitsProvider({ children }: { children: React.ReactNode }) {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_USER_SETTINGS);
  const [rewardClaims, setRewardClaims] = useState<RewardClaim[]>([]);
  const [newlyUnlockedReward, setNewlyUnlockedReward] = useState<RewardClaim | null>(null);
  const [focusSessions, setFocusSessions] = useState<FocusSessionRecord[]>([]);
  const [storageBackend, setStorageBackend] = useState<'sqlite' | 'async-storage'>('async-storage');
  const [isLoading, setIsLoading] = useState(true);
  const [clockTick, setClockTick] = useState(0);

  // Refresh effective date automatically on foreground & every minute for midnight/cutoff rollover
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setClockTick((t) => t + 1);
    });
    const timer = setInterval(() => setClockTick((t) => t + 1), 60_000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, []);

  const effectiveTodayStr = useMemo(
    () => {
      void clockTick;
      return getEffectiveTodayString(settings.dayCutoffHour);
    },
    [settings.dayCutoffHour, clockTick]
  );

  // Initial load from SQLite (with automatic AsyncStorage migration) or Web AsyncStorage
  useEffect(() => {
    let mounted = true;
    async function init() {
      try {
        const data = await loadAllData();
        if (!mounted) return;
        setHabits(data.habits);
        setSettings(data.settings);
        setRewardClaims(data.rewardClaims);
        setFocusSessions(data.focusSessions);
        setStorageBackend(data.storageBackend);

        if (data.settings.shortsAllowanceLimit > 0 && data.settings.noShortsEnabled) {
          setNoShortsAllowance(data.settings.shortsAllowanceLimit).catch(() => {});
        } else {
          syncNoShortsEnabled(data.settings.noShortsEnabled).catch(() => {});
        }
        const nativeState = await getNoShortsState();
        if (nativeState && mounted) {
          const reconciled = {
            ...data.settings,
            noShortsEnabled: nativeState.enabled,
            shortsAllowanceLimit: nativeState.allowanceLimit,
            shortsWatchedCount: nativeState.watchedCount,
          };
          setSettings(reconciled);
          await saveSettingsToStore(reconciled);
        }

        // Daily silent local auto-backup
        const todayStr = getEffectiveTodayString(data.settings.dayCutoffHour);
        if (
          Platform.OS !== 'web' &&
          data.habits.length > 0 &&
          data.settings.lastAutoBackupDate !== todayStr
        ) {
          const backedUp = await writeRollingAutoBackup(
            data.habits,
            data.settings,
            todayStr,
            data.rewardClaims,
            data.focusSessions
          );
          if (backedUp && mounted) {
            const nextSettings = { ...data.settings, lastAutoBackupDate: todayStr };
            setSettings(nextSettings);
            await saveSettingsToStore(nextSettings);
          }
        }
      } catch (error) {
        console.error('Failed to load bitracker data:', error);
      } finally {
        if (mounted) setIsLoading(false);
      }
    }
    init();
    return () => {
      mounted = false;
    };
  }, []);

  // Sync morning daily summary, evening streak alerts, and scheduled friction check-ins
  useEffect(() => {
    if (isLoading || Platform.OS === 'web') return;
    const effectiveToday = getEffectiveToday(settings.dayCutoffHour);
    const todayStr = formatLocalDate(effectiveToday);
    const activeToday = habits.filter(
      (h) => !h.isArchived && isHabitScheduledOnFrequency(h.frequency, effectiveToday, h.createdAt)
    );
    const incompleteToday = activeToday.filter((h) => {
      const rec = h.history[todayStr];
      return !isRecordCompleted(h, rec) && rec?.status !== 'skipped';
    });

    syncSystemSummaryNotifications({
      dailySummaryEnabled: settings.notifications.dailySummary,
      dailySummaryTime: settings.notifications.dailySummaryTime,
      streakAlertsEnabled: settings.notifications.streakAlerts,
      streakAlertTime: settings.notifications.streakAlertTime,
      scheduledTodayCount: activeToday.length,
      incompleteTodayCount: incompleteToday.length,
    }).catch(() => {});

    syncScheduledInterventionNotifications({
      frictionGuardEnabled: settings.frictionGuardEnabled,
      rules: settings.interventionRules,
      salutation: settings.profile.salutation,
      name: settings.profile.name,
    }).catch(() => {});
  }, [habits, settings, isLoading]);

  const evaluateRewardUnlocks = useCallback(
    async (nextHabits: Habit[], targetDateStr: string) => {
      const existingIds = new Set(rewardClaims.map((c) => c.id));
      const newClaims: RewardClaim[] = [];

      // 1. Per-habit rewards (daily or streak milestone)
      for (const h of nextHabits) {
        if (h.isArchived || !h.reward || !h.reward.title.trim()) continue;
        const rec = h.history[targetDateStr];
        const doneOnDate = isRecordCompleted(h, rec);

        if (h.reward.trigger === 'daily' && doneOnDate) {
          const claimId = `daily:${h.id}:${targetDateStr}`;
          if (!existingIds.has(claimId)) {
            existingIds.add(claimId);
            newClaims.push({
              id: claimId,
              habitId: h.id,
              habitName: h.name,
              rewardTitle: h.reward.title,
              rewardIcon: h.reward.icon || '🎁',
              trigger: 'daily',
              earnedDate: targetDateStr,
            });
          }
        } else if (
          h.reward.trigger === 'streak' &&
          targetDateStr === effectiveTodayStr &&
          h.reward.streakMilestone &&
          h.streakCount >= h.reward.streakMilestone
        ) {
          const milestone = h.reward.streakMilestone;
          const claimId = `streak:${h.id}:${milestone}`;
          if (!existingIds.has(claimId)) {
            existingIds.add(claimId);
            newClaims.push({
              id: claimId,
              habitId: h.id,
              habitName: h.name,
              rewardTitle: h.reward.title,
              rewardIcon: h.reward.icon || '🏆',
              trigger: 'streak',
              earnedDate: targetDateStr,
              milestoneValue: milestone,
            });
          }
        }
      }

      // 2. Daily Sweep reward (when enabled and all scheduled habits for targetDateStr are completed)
      if (settings.dailySweepReward.enabled && settings.dailySweepReward.title.trim()) {
        const targetDate = new Date(
          Number(targetDateStr.slice(0, 4)),
          Number(targetDateStr.slice(5, 7)) - 1,
          Number(targetDateStr.slice(8, 10))
        );
        const scheduled = nextHabits.filter(
          (h) => !h.isArchived && isHabitScheduledOnFrequency(h.frequency, targetDate, h.createdAt)
        );
        if (
          scheduled.length > 0 &&
          scheduled.every((h) => isRecordCompleted(h, h.history[targetDateStr]))
        ) {
          const sweepId = `sweep:${targetDateStr}`;
          if (!existingIds.has(sweepId)) {
            existingIds.add(sweepId);
            newClaims.push({
              id: sweepId,
              habitId: 'daily-sweep',
              habitName: 'All Habits Today',
              rewardTitle: settings.dailySweepReward.title,
              rewardIcon: settings.dailySweepReward.icon || '🎬',
              trigger: 'daily_sweep',
              earnedDate: targetDateStr,
            });
          }
        }
      }

      if (newClaims.length > 0) {
        setRewardClaims((prev) => [...newClaims, ...prev]);
        for (const claim of newClaims) {
          await upsertRewardClaimInStore(claim);
        }
        setNewlyUnlockedReward(newClaims[0]);
      }
    },
    [rewardClaims, effectiveTodayStr, settings.dailySweepReward]
  );

  const buildNewHabitObject = useCallback(
    async (habitData: NewHabitInput, indexOffset: number = 0): Promise<Habit> => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${indexOffset}`;
      const createdAt = new Date().toISOString();
      const reminderEnabled = habitData.reminderEnabled ?? true;

      let scheduledNotificationIds: string[] = [];
      if (settings.notifications.reminders && reminderEnabled) {
        scheduledNotificationIds = await scheduleHabitNotification(
          id,
          habitData.name,
          habitData.reminderTime,
          habitData.frequency,
          reminderEnabled
        );
      }

      const habitType = habitData.habitType ?? (habitData.progressTarget > 1 ? 'quantity' : 'boolean');
      const goalOperator = habitData.goalOperator ?? (habitType === 'quit' ? 'at_most' : 'at_least');

      return normalizeHabit(
        {
          ...habitData,
          id,
          habitType,
          goalOperator,
          timeOfDay: habitData.timeOfDay ?? 'anytime',
          reminderEnabled,
          history: {},
          scheduledNotificationIds,
          isArchived: false,
          sortOrder: habits.length + indexOffset,
          createdAt,
        },
        effectiveTodayStr,
        habits.length + indexOffset
      );
    },
    [habits.length, settings.notifications.reminders, effectiveTodayStr]
  );

  const addHabit = useCallback(
    async (habitData: NewHabitInput) => {
      const newHabit = await buildNewHabitObject(habitData, 0);
      setHabits((prev) => [...prev, newHabit]);
      await upsertHabitInStore(newHabit);
      await triggerSuccessHaptic(settings.hapticsEnabled);
    },
    [buildNewHabitObject, settings.hapticsEnabled]
  );

  const addHabitsBatch = useCallback(
    async (habitsData: NewHabitInput[]) => {
      const created: Habit[] = [];
      for (let i = 0; i < habitsData.length; i++) {
        created.push(await buildNewHabitObject(habitsData[i], i));
      }
      setHabits((prev) => {
        const next = [...prev, ...created];
        saveHabitsToStore(next).catch((err) => console.error('Failed to save batch:', err));
        return next;
      });
      await triggerSuccessHaptic(settings.hapticsEnabled);
    },
    [buildNewHabitObject, settings.hapticsEnabled]
  );

  const updateHabit = useCallback(
    async (id: string, updatedFields: Partial<Omit<Habit, 'id' | 'history'>>) => {
      const target = habits.find((h) => h.id === id);
      if (!target) return;

      const merged: Habit = { ...target, ...updatedFields };
      let scheduledNotificationIds = merged.scheduledNotificationIds || [];

      const notifFieldsChanged =
        updatedFields.reminderTime !== undefined ||
        updatedFields.name !== undefined ||
        updatedFields.frequency !== undefined ||
        updatedFields.reminderEnabled !== undefined ||
        updatedFields.isArchived !== undefined;

      if (notifFieldsChanged) {
        await cancelHabitNotification(target.scheduledNotificationIds);
        if (settings.notifications.reminders && merged.reminderEnabled && !merged.isArchived) {
          scheduledNotificationIds = await scheduleHabitNotification(
            id,
            merged.name,
            merged.reminderTime,
            merged.frequency,
            merged.reminderEnabled
          );
        } else {
          scheduledNotificationIds = [];
        }
      }

      const recomputed = recomputeHabitMetrics(
        { ...merged, scheduledNotificationIds },
        effectiveTodayStr
      );

      setHabits((prev) => prev.map((h) => (h.id === id ? recomputed : h)));
      await upsertHabitInStore(recomputed);
    },
    [habits, settings.notifications.reminders, effectiveTodayStr]
  );

  const deleteHabit = useCallback(async (id: string) => {
    const habitToDelete = habits.find((h) => h.id === id);
    if (habitToDelete) {
      await cancelHabitNotification(habitToDelete.scheduledNotificationIds);
    }
    setHabits((prev) => prev.filter((h) => h.id !== id));
    await deleteHabitFromStore(id);
  }, [habits]);

  const archiveHabit = useCallback(
    async (id: string, archived: boolean) => {
      await updateHabit(id, { isArchived: archived });
    },
    [updateHabit]
  );

  const reorderHabits = useCallback(async (orderedIds: string[]) => {
    const orderMap = new Map(orderedIds.map((id, idx) => [id, idx]));
    setHabits((prev) => {
      const next = prev
        .map((h) => ({
          ...h,
          sortOrder: orderMap.get(h.id) ?? h.sortOrder,
        }))
        .sort((a, b) => a.sortOrder - b.sortOrder);
      saveHabitsToStore(next).catch((err) => console.error('Failed to persist order:', err));
      return next;
    });
  }, []);

  const applyLogUpdate = useCallback(
    async (id: string, dateStr: string, nextRecord: HabitProgress | null) => {
      let didComplete = false;
      const nextHabits = habits.map((habit) => {
        if (habit.id !== id) return habit;
        const nextHistory = { ...habit.history };
        if (nextRecord === null) {
          delete nextHistory[dateStr];
        } else {
          nextHistory[dateStr] = nextRecord;
          if (isRecordCompleted(habit, nextRecord)) {
            didComplete = true;
          }
        }
        return recomputeHabitMetrics({ ...habit, history: nextHistory }, effectiveTodayStr);
      });

      setHabits(nextHabits);
      await upsertHabitLogInStore(id, dateStr, nextRecord);

      if (didComplete) {
        await triggerSuccessHaptic(settings.hapticsEnabled);
        await evaluateRewardUnlocks(nextHabits, dateStr);
      } else {
        await triggerLightHaptic(settings.hapticsEnabled);
      }
    },
    [habits, effectiveTodayStr, settings.hapticsEnabled, evaluateRewardUnlocks]
  );

  const updateHabitProgress = useCallback(
    async (
      id: string,
      dateStr: string,
      progressValue: number,
      options?: UpdateProgressOptions | boolean
    ) => {
      const habit = habits.find((h) => h.id === id);
      if (!habit) return;

      const opts: UpdateProgressOptions =
        typeof options === 'boolean' ? { completed: options } : (options ?? {});
      const currentRecord = habit.history[dateStr] || { progress: 0, completed: false };
      const newProgress = Math.max(0, progressValue);

      let isCompleted = opts.completed !== undefined ? opts.completed : currentRecord.completed;
      let status: LogStatus = opts.status ?? currentRecord.status ?? 'partial';

      if (habit.habitType === 'quit' && habit.goalOperator === 'at_most') {
        const withinLimit = newProgress <= habit.progressTarget;
        isCompleted = opts.completed !== undefined ? opts.completed : withinLimit;
        status = isCompleted ? 'completed' : 'failed';
      } else {
        if (newProgress >= habit.progressTarget && habit.progressTarget > 0) {
          isCompleted = true;
          status = 'completed';
        } else if (opts.completed === undefined && newProgress < habit.progressTarget) {
          isCompleted = false;
          status = 'partial';
        } else if (isCompleted) {
          status = 'completed';
        }
      }

      const nextRecord: HabitProgress = {
        progress: newProgress,
        completed: isCompleted,
        status,
        note: opts.note !== undefined ? opts.note : currentRecord.note,
        durationSeconds:
          opts.durationSeconds !== undefined
            ? (currentRecord.durationSeconds ?? 0) + opts.durationSeconds
            : currentRecord.durationSeconds,
        updatedAt: new Date().toISOString(),
      };

      await applyLogUpdate(id, dateStr, nextRecord);
    },
    [habits, applyLogUpdate]
  );

  const toggleHabitComplete = useCallback(
    async (id: string, dateStr: string) => {
      const habit = habits.find((h) => h.id === id);
      if (!habit) return;

      const currentRecord = habit.history[dateStr];
      const currentlyCompleted = isRecordCompleted(habit, currentRecord);

      if (habit.habitType === 'quit') {
        const nextCompleted = !currentlyCompleted;
        const nextRecord: HabitProgress = {
          progress: nextCompleted ? 0 : habit.progressTarget + 1,
          completed: nextCompleted,
          status: nextCompleted ? 'completed' : 'failed',
          note: currentRecord?.note,
          updatedAt: new Date().toISOString(),
        };
        await applyLogUpdate(id, dateStr, nextRecord);
        return;
      }

      const nextCompleted = !currentlyCompleted;
      const nextProgress = nextCompleted ? habit.progressTarget : 0;
      const nextRecord: HabitProgress = {
        progress: nextProgress,
        completed: nextCompleted,
        status: nextCompleted ? 'completed' : 'partial',
        note: currentRecord?.note,
        durationSeconds: currentRecord?.durationSeconds,
        updatedAt: new Date().toISOString(),
      };
      await applyLogUpdate(id, dateStr, nextRecord);
    },
    [habits, applyLogUpdate]
  );

  const skipHabitDay = useCallback(
    async (id: string, dateStr: string, note?: string) => {
      const habit = habits.find((h) => h.id === id);
      if (!habit) return;
      const currentRecord = habit.history[dateStr];
      const nextRecord: HabitProgress = {
        progress: currentRecord?.progress ?? 0,
        completed: false,
        status: 'skipped',
        note: note !== undefined ? note : currentRecord?.note,
        durationSeconds: currentRecord?.durationSeconds,
        updatedAt: new Date().toISOString(),
      };
      await applyLogUpdate(id, dateStr, nextRecord);
    },
    [habits, applyLogUpdate]
  );

  const logHabitSlip = useCallback(
    async (id: string, dateStr: string, note?: string) => {
      const habit = habits.find((h) => h.id === id);
      if (!habit) return;
      const currentRecord = habit.history[dateStr];
      const nextProgress = (currentRecord?.progress ?? 0) + 1;
      const isFail = nextProgress > habit.progressTarget;
      const nextRecord: HabitProgress = {
        progress: nextProgress,
        completed: !isFail,
        status: isFail ? 'failed' : 'completed',
        note: note !== undefined ? note : currentRecord?.note,
        updatedAt: new Date().toISOString(),
      };
      await applyLogUpdate(id, dateStr, nextRecord);
    },
    [habits, applyLogUpdate]
  );

  const updateDayNote = useCallback(
    async (id: string, dateStr: string, note: string) => {
      const habit = habits.find((h) => h.id === id);
      if (!habit) return;
      const currentRecord = habit.history[dateStr] || {
        progress: 0,
        completed: false,
        status: 'partial' as LogStatus,
      };
      const nextRecord: HabitProgress = {
        ...currentRecord,
        note: note.trim() || undefined,
        updatedAt: new Date().toISOString(),
      };
      await applyLogUpdate(id, dateStr, nextRecord);
    },
    [habits, applyLogUpdate]
  );

  const clearHabitLog = useCallback(
    async (id: string, dateStr: string) => {
      await applyLogUpdate(id, dateStr, null);
    },
    [applyLogUpdate]
  );

  const claimReward = useCallback(
    async (claimId: string) => {
      const target = rewardClaims.find((c) => c.id === claimId);
      if (!target || target.claimedAt) return;
      const updated: RewardClaim = { ...target, claimedAt: new Date().toISOString() };
      setRewardClaims((prev) => prev.map((c) => (c.id === claimId ? updated : c)));
      if (newlyUnlockedReward?.id === claimId) {
        setNewlyUnlockedReward(null);
      }
      await upsertRewardClaimInStore(updated);
      await triggerSuccessHaptic(settings.hapticsEnabled);
    },
    [rewardClaims, newlyUnlockedReward, settings.hapticsEnabled]
  );

  const dismissNewlyUnlockedReward = useCallback(() => {
    setNewlyUnlockedReward(null);
  }, []);

  const addFocusSession = useCallback(
    async (sessionInput: Omit<FocusSessionRecord, 'id'>): Promise<FocusSessionRecord> => {
      const session: FocusSessionRecord = {
        ...sessionInput,
        id: `focus-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      setFocusSessions((prev) => [session, ...prev].slice(0, 200));
      await insertFocusSessionInStore(session);
      return session;
    },
    []
  );

  const updateSettings = useCallback(
    async (updatedSettings: Partial<UserSettings>) => {
      const nextSettings = normalizeSettings({
        ...settings,
        ...updatedSettings,
        focusDefaults: {
          ...settings.focusDefaults,
          ...(updatedSettings.focusDefaults ?? {}),
        },
        dailySweepReward: {
          ...settings.dailySweepReward,
          ...(updatedSettings.dailySweepReward ?? {}),
        },
        notifications: {
          ...settings.notifications,
          ...(updatedSettings.notifications ?? {}),
        },
        profile: {
          ...settings.profile,
          ...(updatedSettings.profile ?? {}),
        },
      });
      setSettings(nextSettings);
      await saveSettingsToStore(nextSettings);

      if (updatedSettings.shortsAllowanceLimit !== undefined && nextSettings.shortsAllowanceLimit > 0) {
        await setNoShortsAllowance(nextSettings.shortsAllowanceLimit);
      } else if (updatedSettings.noShortsEnabled !== undefined) {
        await syncNoShortsEnabled(nextSettings.noShortsEnabled);
      }

      if (updatedSettings.notifications) {
        if (!nextSettings.notifications.reminders) {
          await cancelAllNotifications();
          const cleared = habits.map((h) => ({ ...h, scheduledNotificationIds: [] }));
          setHabits(cleared);
          await saveHabitsToStore(cleared);
        } else if (updatedSettings.notifications.reminders !== settings.notifications.reminders) {
          const rescheduled = await Promise.all(
            habits.map(async (h) => {
              if (!h.reminderEnabled || h.isArchived) {
                return { ...h, scheduledNotificationIds: [] };
              }
              const notifIds = await scheduleHabitNotification(
                h.id,
                h.name,
                h.reminderTime,
                h.frequency,
                h.reminderEnabled
              );
              return { ...h, scheduledNotificationIds: notifIds };
            })
          );
          setHabits(rescheduled);
          await saveHabitsToStore(rescheduled);
        }
      }

      if (updatedSettings.dayCutoffHour !== undefined) {
        const nextToday = getEffectiveTodayString(nextSettings.dayCutoffHour);
        const recomputed = habits.map((h) => recomputeHabitMetrics(h, nextToday));
        setHabits(recomputed);
      }
    },
    [settings, habits]
  );

  const getActiveRuleForTrigger = useCallback(
    (trigger: InterventionTrigger): InterventionRule | null => {
      if (!settings.frictionGuardEnabled) return null;
      const rule = settings.interventionRules.find((r) => r.trigger === trigger && r.enabled);
      if (!rule) return null;

      const lastAt = settings.lastInterventionAt[rule.id];
      if (lastAt && rule.cooldownMinutes > 0) {
        const elapsedMs = Date.now() - new Date(lastAt).getTime();
        if (elapsedMs < rule.cooldownMinutes * 60_000) {
          return null;
        }
      }
      return rule;
    },
    [settings.frictionGuardEnabled, settings.interventionRules, settings.lastInterventionAt]
  );

  const recordInterventionTrigger = useCallback(
    async (ruleId: string) => {
      await updateSettings({
        lastInterventionAt: {
          ...settings.lastInterventionAt,
          [ruleId]: new Date().toISOString(),
        },
      });
    },
    [settings.lastInterventionAt, updateSettings]
  );

  const updateInterventionRule = useCallback(
    async (rule: InterventionRule) => {
      const exists = settings.interventionRules.some((r) => r.id === rule.id);
      const nextRules = exists
        ? settings.interventionRules.map((r) => (r.id === rule.id ? rule : r))
        : [...settings.interventionRules, rule];
      await updateSettings({ interventionRules: nextRules });
    },
    [settings.interventionRules, updateSettings]
  );

  const addInterventionRule = useCallback(
    async (ruleInput: Omit<InterventionRule, 'id'>) => {
      const newRule: InterventionRule = {
        ...ruleInput,
        id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      await updateSettings({
        interventionRules: [...settings.interventionRules, newRule],
      });
    },
    [settings.interventionRules, updateSettings]
  );

  const deleteInterventionRule = useCallback(
    async (ruleId: string) => {
      await updateSettings({
        interventionRules: settings.interventionRules.filter((r) => r.id !== ruleId),
      });
    },
    [settings.interventionRules, updateSettings]
  );

  const updateProfile = useCallback(
    async (profileData: Partial<UserProfile>) => {
      await updateSettings({
        profile: {
          ...settings.profile,
          ...profileData,
        },
      });
    },
    [settings.profile, updateSettings]
  );

  const restoreBackupData = useCallback(
    async (
      restoredHabits: Habit[],
      restoredSettings: UserSettings,
      restoredClaims: RewardClaim[] = [],
      restoredSessions: FocusSessionRecord[] = []
    ) => {
      await cancelAllNotifications();
      const normalizedSettings = normalizeSettings(restoredSettings);
      const todayStr = getEffectiveTodayString(normalizedSettings.dayCutoffHour);

      const withNotifications = await Promise.all(
        restoredHabits.map(async (raw, idx) => {
          const h = normalizeHabit(raw, todayStr, idx);
          if (normalizedSettings.notifications.reminders && h.reminderEnabled && !h.isArchived) {
            const ids = await scheduleHabitNotification(
              h.id,
              h.name,
              h.reminderTime,
              h.frequency,
              h.reminderEnabled
            );
            return { ...h, scheduledNotificationIds: ids };
          }
          return { ...h, scheduledNotificationIds: [] };
        })
      );

      setSettings(normalizedSettings);
      setHabits(withNotifications);
      setRewardClaims(restoredClaims);
      setFocusSessions(restoredSessions);
      await saveSettingsToStore(normalizedSettings);
      await saveHabitsToStore(withNotifications);
      await saveRewardClaimsToStore(restoredClaims);
      await saveFocusSessionsToStore(restoredSessions);
      await triggerSuccessHaptic(normalizedSettings.hapticsEnabled);
    },
    []
  );

  const resetAllData = useCallback(async () => {
    await cancelAllNotifications();
    const freshSettings = normalizeSettings(DEFAULT_USER_SETTINGS);
    setHabits([]);
    setSettings(freshSettings);
    setRewardClaims([]);
    setFocusSessions([]);
    setNewlyUnlockedReward(null);
    await saveHabitsToStore([]);
    await saveSettingsToStore(freshSettings);
    await saveRewardClaimsToStore([]);
    await saveFocusSessionsToStore([]);
  }, []);

  const refreshStreaks = useCallback(() => {
    setHabits((prev) => prev.map((h) => recomputeHabitMetrics(h, effectiveTodayStr)));
  }, [effectiveTodayStr]);

  const activeHabits = useMemo(() => habits.filter((h) => !h.isArchived), [habits]);
  const archivedHabits = useMemo(() => habits.filter((h) => h.isArchived), [habits]);
  const readyRewards = useMemo(() => rewardClaims.filter((c) => !c.claimedAt), [rewardClaims]);
  const claimedRewards = useMemo(
    () =>
      rewardClaims
        .filter((c) => Boolean(c.claimedAt))
        .sort((a, b) => (b.claimedAt || '').localeCompare(a.claimedAt || '')),
    [rewardClaims]
  );

  return (
    <HabitsContext.Provider
      value={{
        habits,
        activeHabits,
        archivedHabits,
        settings,
        rewardClaims,
        readyRewards,
        claimedRewards,
        newlyUnlockedReward,
        focusSessions,
        effectiveTodayStr,
        storageBackend,
        isLoading,
        addHabit,
        addHabitsBatch,
        updateHabit,
        deleteHabit,
        archiveHabit,
        reorderHabits,
        updateHabitProgress,
        toggleHabitComplete,
        skipHabitDay,
        logHabitSlip,
        updateDayNote,
        clearHabitLog,
        claimReward,
        dismissNewlyUnlockedReward,
        addFocusSession,
        getActiveRuleForTrigger,
        recordInterventionTrigger,
        updateInterventionRule,
        addInterventionRule,
        deleteInterventionRule,
        updateSettings,
        updateProfile,
        restoreBackupData,
        resetAllData,
        refreshStreaks,
      }}
    >
      {children}
    </HabitsContext.Provider>
  );
}

export function useHabits() {
  const context = useContext(HabitsContext);
  if (context === undefined) {
    throw new Error('useHabits must be used within a HabitsProvider');
  }
  return context;
}
