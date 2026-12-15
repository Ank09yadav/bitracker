import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { Platform } from 'react-native';

import type {
  Habit,
  HabitProgress,
  LogStatus,
  NewHabitInput,
  UserProfile,
  UserSettings,
} from '@/types/habit';
import {
  DEFAULT_USER_SETTINGS,
  deleteHabitFromStore,
  loadAllData,
  normalizeHabit,
  normalizeSettings,
  saveHabitsToStore,
  saveSettingsToStore,
  upsertHabitInStore,
  upsertHabitLogInStore,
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
  GoalOperator,
  TimeOfDay,
  LogStatus,
  FrequencyConfig,
  NewHabitInput,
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
  updateSettings: (updatedSettings: Partial<UserSettings>) => Promise<void>;
  updateProfile: (profile: Partial<UserProfile>) => Promise<void>;
  restoreBackupData: (habits: Habit[], settings: UserSettings) => Promise<void>;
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
  const [storageBackend, setStorageBackend] = useState<'sqlite' | 'async-storage'>('async-storage');
  const [isLoading, setIsLoading] = useState(true);

  const effectiveTodayStr = useMemo(
    () => getEffectiveTodayString(settings.dayCutoffHour),
    [settings.dayCutoffHour]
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
          const backedUp = await writeRollingAutoBackup(data.habits, data.settings, todayStr);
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

  // Sync morning daily summary & evening streak alerts whenever active habits or settings change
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
  }, [habits, settings, isLoading]);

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

  const reorderHabits = useCallback(
    async (orderedIds: string[]) => {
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
    },
    []
  );

  const applyLogUpdate = useCallback(
    async (id: string, dateStr: string, nextRecord: HabitProgress | null) => {
      let didComplete = false;
      setHabits((prev) =>
        prev.map((habit) => {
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
        })
      );
      await upsertHabitLogInStore(id, dateStr, nextRecord);
      if (didComplete) {
        await triggerSuccessHaptic(settings.hapticsEnabled);
      } else {
        await triggerLightHaptic(settings.hapticsEnabled);
      }
    },
    [effectiveTodayStr, settings.hapticsEnabled]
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
          status = newProgress > 0 ? 'partial' : 'partial';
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

  const updateSettings = useCallback(
    async (updatedSettings: Partial<UserSettings>) => {
      const nextSettings = normalizeSettings({
        ...settings,
        ...updatedSettings,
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
    async (restoredHabits: Habit[], restoredSettings: UserSettings) => {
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
      await saveSettingsToStore(normalizedSettings);
      await saveHabitsToStore(withNotifications);
      await triggerSuccessHaptic(normalizedSettings.hapticsEnabled);
    },
    []
  );

  const resetAllData = useCallback(async () => {
    await cancelAllNotifications();
    const freshSettings = normalizeSettings(DEFAULT_USER_SETTINGS);
    setHabits([]);
    setSettings(freshSettings);
    await saveHabitsToStore([]);
    await saveSettingsToStore(freshSettings);
  }, []);

  const refreshStreaks = useCallback(() => {
    setHabits((prev) => prev.map((h) => recomputeHabitMetrics(h, effectiveTodayStr)));
  }, [effectiveTodayStr]);

  const activeHabits = useMemo(() => habits.filter((h) => !h.isArchived), [habits]);
  const archivedHabits = useMemo(() => habits.filter((h) => h.isArchived), [habits]);

  return (
    <HabitsContext.Provider
      value={{
        habits,
        activeHabits,
        archivedHabits,
        settings,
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
