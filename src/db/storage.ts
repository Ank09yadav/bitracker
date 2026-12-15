import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import type {
  FrequencyConfig,
  Habit,
  HabitProgress,
  UserSettings,
} from '@/types/habit';
import { getEffectiveTodayString } from '@/utils/date';
import {
  calculateHabitStrength,
  calculateStreakDetails,
  getLastCompletedDate,
} from '@/utils/scoring';

export const LEGACY_STORAGE_KEY_HABITS = '@bitracker_habits';
export const LEGACY_STORAGE_KEY_SETTINGS = '@bitracker_settings';
const SQLITE_MIGRATION_FLAG_KEY = '@bitracker_sqlite_migrated_v1';

export const DEFAULT_USER_SETTINGS: UserSettings = {
  theme: 'light',
  units: 'metric',
  language: 'English',
  dailyGoalTarget: 0, // 0 = auto-match scheduled habits for the day
  weeklyObjective: 0, // 0 = auto-match scheduled habits for the week
  dayCutoffHour: 0,
  hapticsEnabled: true,
  soundEnabled: true,
  biometricLockEnabled: false,
  noShortsEnabled: false,
  shortsAllowanceLimit: 0,
  shortsWatchedCount: 0,
  lastAutoBackupDate: null,
  notifications: {
    reminders: true,
    dailySummary: true,
    dailySummaryTime: '08:00 AM',
    streakAlerts: false,
    streakAlertTime: '08:30 PM',
  },
  profile: {
    name: '',
    avatar: 'preset:spark',
    memberSince: new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
  },
};

export function normalizeSettings(raw: Partial<UserSettings> | null | undefined): UserSettings {
  const base = DEFAULT_USER_SETTINGS;
  if (!raw) return base;

  // Replace any legacy remote Unsplash URL with local preset so app stays 100% offline
  let avatar = raw.profile?.avatar ?? base.profile.avatar;
  if (typeof avatar === 'string' && avatar.includes('images.unsplash.com')) {
    avatar = base.profile.avatar;
  }

  return {
    ...base,
    ...raw,
    notifications: {
      ...base.notifications,
      ...(raw.notifications ?? {}),
    },
    profile: {
      ...base.profile,
      ...(raw.profile ?? {}),
      avatar,
    },
  };
}

export function normalizeHabit(raw: any, todayStr: string, fallbackSortOrder: number = 0): Habit {
  let scheduledIds: string[] = Array.isArray(raw.scheduledNotificationIds)
    ? raw.scheduledNotificationIds
    : [];
  if (scheduledIds.length === 0 && typeof raw.notificationId === 'string') {
    scheduledIds = raw.notificationId.split(',').filter(Boolean);
  }

  const target = Math.max(0, Number(raw.progressTarget ?? 1));
  const habitType: Habit['habitType'] =
    raw.habitType ?? (target > 1 ? 'quantity' : 'boolean');
  const goalOperator: Habit['goalOperator'] =
    raw.goalOperator ?? (habitType === 'quit' ? 'at_most' : 'at_least');
  const frequency: FrequencyConfig = raw.frequency ?? 'daily';
  const history: Record<string, HabitProgress> = raw.history ?? {};

  const draft = {
    frequency,
    history,
    createdAt: raw.createdAt || new Date().toISOString(),
    habitType,
    goalOperator,
    progressTarget: target,
  };

  const streak = calculateStreakDetails(draft, todayStr);
  const strength = calculateHabitStrength(draft, todayStr);
  const lastCompleted = getLastCompletedDate(draft);

  return {
    id: String(raw.id),
    name: String(raw.name ?? 'Untitled Habit'),
    icon: String(raw.icon ?? '✨'),
    color: String(raw.color ?? '#0ea5e9'),
    habitType,
    goalOperator,
    frequency,
    timeOfDay: raw.timeOfDay ?? 'anytime',
    reminderEnabled: raw.reminderEnabled !== undefined ? Boolean(raw.reminderEnabled) : true,
    reminderTime: String(raw.reminderTime ?? '09:00 AM'),
    progressTarget: target,
    progressUnit: String(raw.progressUnit ?? 'times'),
    quickStep: raw.quickStep !== undefined ? Number(raw.quickStep) : undefined,
    history,
    scheduledNotificationIds: scheduledIds,
    streakCount: streak.currentStreak,
    longestStreak: streak.longestStreak,
    streakUnit: streak.streakUnit,
    habitStrength: strength,
    lastCompletedDate: lastCompleted,
    isArchived: Boolean(raw.isArchived),
    sortOrder: typeof raw.sortOrder === 'number' ? raw.sortOrder : fallbackSortOrder,
    createdAt: draft.createdAt,
  };
}

let sqliteDb: any = null;
let sqliteUnavailable = false;

function getSQLiteDatabase(): any | null {
  if (Platform.OS === 'web' || sqliteUnavailable) {
    return null;
  }
  if (sqliteDb) return sqliteDb;

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const SQLite = require('expo-sqlite');
    const db = SQLite.openDatabaseSync('bitracker.db');
    db.execSync(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS habits (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        icon TEXT NOT NULL,
        color TEXT NOT NULL,
        habit_type TEXT NOT NULL DEFAULT 'boolean',
        goal_operator TEXT NOT NULL DEFAULT 'at_least',
        frequency_json TEXT NOT NULL,
        time_of_day TEXT NOT NULL DEFAULT 'anytime',
        reminder_enabled INTEGER NOT NULL DEFAULT 1,
        reminder_time TEXT NOT NULL DEFAULT '09:00 AM',
        progress_target REAL NOT NULL DEFAULT 1,
        progress_unit TEXT NOT NULL DEFAULT 'times',
        quick_step REAL,
        scheduled_notification_ids_json TEXT NOT NULL DEFAULT '[]',
        is_archived INTEGER NOT NULL DEFAULT 0,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS habit_logs (
        habit_id TEXT NOT NULL,
        date TEXT NOT NULL,
        progress REAL NOT NULL DEFAULT 0,
        completed INTEGER NOT NULL DEFAULT 0,
        status TEXT,
        note TEXT,
        duration_seconds INTEGER,
        updated_at TEXT,
        PRIMARY KEY (habit_id, date),
        FOREIGN KEY (habit_id) REFERENCES habits(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_habit_logs_habit_date ON habit_logs(habit_id, date);
      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY NOT NULL,
        value_json TEXT NOT NULL
      );
    `);
    sqliteDb = db;
    return db;
  } catch (error) {
    console.warn('expo-sqlite unavailable, falling back to AsyncStorage:', error);
    sqliteUnavailable = true;
    return null;
  }
}

async function migrateAsyncStorageToSQLite(db: any): Promise<void> {
  const alreadyMigrated = await AsyncStorage.getItem(SQLITE_MIGRATION_FLAG_KEY);
  if (alreadyMigrated === 'true') return;

  const existingHabitsCountRow = db.getFirstSync('SELECT COUNT(*) as cnt FROM habits');
  const hasExistingSqliteHabits = (existingHabitsCountRow?.cnt ?? 0) > 0;

  if (!hasExistingSqliteHabits) {
    const legacyHabitsRaw = await AsyncStorage.getItem(LEGACY_STORAGE_KEY_HABITS);
    const legacySettingsRaw = await AsyncStorage.getItem(LEGACY_STORAGE_KEY_SETTINGS);

    const parsedSettings = legacySettingsRaw
      ? normalizeSettings(JSON.parse(legacySettingsRaw))
      : DEFAULT_USER_SETTINGS;
    const todayStr = getEffectiveTodayString(parsedSettings.dayCutoffHour);

    db.withTransactionSync(() => {
      db.runSync(
        'INSERT OR REPLACE INTO app_settings (key, value_json) VALUES (?, ?)',
        ['user_settings', JSON.stringify(parsedSettings)]
      );

      if (legacyHabitsRaw) {
        const parsedHabits = JSON.parse(legacyHabitsRaw) as any[];
        parsedHabits.forEach((raw, idx) => {
          const habit = normalizeHabit(raw, todayStr, idx);
          insertOrReplaceHabitRow(db, habit);
        });
      }
    });
  }

  await AsyncStorage.setItem(SQLITE_MIGRATION_FLAG_KEY, 'true');
}

function insertOrReplaceHabitRow(db: any, habit: Habit): void {
  db.runSync(
    `INSERT OR REPLACE INTO habits (
      id, name, icon, color, habit_type, goal_operator, frequency_json,
      time_of_day, reminder_enabled, reminder_time, progress_target,
      progress_unit, quick_step, scheduled_notification_ids_json,
      is_archived, sort_order, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      habit.id,
      habit.name,
      habit.icon,
      habit.color,
      habit.habitType,
      habit.goalOperator,
      JSON.stringify(habit.frequency),
      habit.timeOfDay,
      habit.reminderEnabled ? 1 : 0,
      habit.reminderTime,
      habit.progressTarget,
      habit.progressUnit,
      habit.quickStep ?? null,
      JSON.stringify(habit.scheduledNotificationIds ?? []),
      habit.isArchived ? 1 : 0,
      habit.sortOrder,
      habit.createdAt,
    ]
  );

  Object.entries(habit.history).forEach(([date, rec]) => {
    db.runSync(
      `INSERT OR REPLACE INTO habit_logs (
        habit_id, date, progress, completed, status, note, duration_seconds, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        habit.id,
        date,
        rec.progress ?? 0,
        rec.completed ? 1 : 0,
        rec.status ?? null,
        rec.note ?? null,
        rec.durationSeconds ?? null,
        rec.updatedAt ?? null,
      ]
    );
  });
}

export async function loadAllData(): Promise<{
  habits: Habit[];
  settings: UserSettings;
  storageBackend: 'sqlite' | 'async-storage';
}> {
  const db = getSQLiteDatabase();
  if (db) {
    await migrateAsyncStorageToSQLite(db);

    const settingsRow = db.getFirstSync(
      'SELECT value_json FROM app_settings WHERE key = ?',
      ['user_settings']
    );
    const settings = settingsRow
      ? normalizeSettings(JSON.parse(settingsRow.value_json))
      : DEFAULT_USER_SETTINGS;

    const todayStr = getEffectiveTodayString(settings.dayCutoffHour);
    const habitRows = db.getAllSync(
      'SELECT * FROM habits ORDER BY sort_order ASC, created_at ASC'
    ) as any[];
    const logRows = db.getAllSync('SELECT * FROM habit_logs') as any[];

    const logsByHabit: Record<string, Record<string, HabitProgress>> = {};
    for (const row of logRows) {
      if (!logsByHabit[row.habit_id]) logsByHabit[row.habit_id] = {};
      logsByHabit[row.habit_id][row.date] = {
        progress: Number(row.progress ?? 0),
        completed: Boolean(row.completed),
        status: row.status ?? undefined,
        note: row.note ?? undefined,
        durationSeconds: row.duration_seconds !== null && row.duration_seconds !== undefined
          ? Number(row.duration_seconds)
          : undefined,
        updatedAt: row.updated_at ?? undefined,
      };
    }

    const habits = habitRows.map((row, idx) =>
      normalizeHabit(
        {
          id: row.id,
          name: row.name,
          icon: row.icon,
          color: row.color,
          habitType: row.habit_type,
          goalOperator: row.goal_operator,
          frequency: JSON.parse(row.frequency_json),
          timeOfDay: row.time_of_day,
          reminderEnabled: Boolean(row.reminder_enabled),
          reminderTime: row.reminder_time,
          progressTarget: Number(row.progress_target),
          progressUnit: row.progress_unit,
          quickStep: row.quick_step !== null && row.quick_step !== undefined
            ? Number(row.quick_step)
            : undefined,
          scheduledNotificationIds: JSON.parse(row.scheduled_notification_ids_json || '[]'),
          isArchived: Boolean(row.is_archived),
          sortOrder: Number(row.sort_order ?? idx),
          createdAt: row.created_at,
          history: logsByHabit[row.id] ?? {},
        },
        todayStr,
        idx
      )
    );

    return { habits, settings, storageBackend: 'sqlite' };
  }

  // Fallback for Web
  const storedSettings = await AsyncStorage.getItem(LEGACY_STORAGE_KEY_SETTINGS);
  const settings = storedSettings
    ? normalizeSettings(JSON.parse(storedSettings))
    : DEFAULT_USER_SETTINGS;
  const todayStr = getEffectiveTodayString(settings.dayCutoffHour);

  const storedHabits = await AsyncStorage.getItem(LEGACY_STORAGE_KEY_HABITS);
  const habits = storedHabits
    ? (JSON.parse(storedHabits) as any[]).map((h, idx) => normalizeHabit(h, todayStr, idx))
    : [];

  return { habits, settings, storageBackend: 'async-storage' };
}

export async function saveSettingsToStore(settings: UserSettings): Promise<void> {
  const db = getSQLiteDatabase();
  if (db) {
    db.runSync(
      'INSERT OR REPLACE INTO app_settings (key, value_json) VALUES (?, ?)',
      ['user_settings', JSON.stringify(settings)]
    );
    return;
  }
  await AsyncStorage.setItem(LEGACY_STORAGE_KEY_SETTINGS, JSON.stringify(settings));
}

export async function saveHabitsToStore(habits: Habit[]): Promise<void> {
  const db = getSQLiteDatabase();
  if (db) {
    db.withTransactionSync(() => {
      db.runSync('DELETE FROM habit_logs');
      db.runSync('DELETE FROM habits');
      habits.forEach((habit) => {
        insertOrReplaceHabitRow(db, habit);
      });
    });
    return;
  }
  await AsyncStorage.setItem(LEGACY_STORAGE_KEY_HABITS, JSON.stringify(habits));
}

export async function upsertHabitInStore(habit: Habit): Promise<void> {
  const db = getSQLiteDatabase();
  if (db) {
    db.withTransactionSync(() => {
      db.runSync('DELETE FROM habit_logs WHERE habit_id = ?', [habit.id]);
      insertOrReplaceHabitRow(db, habit);
    });
    return;
  }
  const { habits } = await loadAllData();
  const exists = habits.some((h) => h.id === habit.id);
  const next = exists ? habits.map((h) => (h.id === habit.id ? habit : h)) : [...habits, habit];
  await AsyncStorage.setItem(LEGACY_STORAGE_KEY_HABITS, JSON.stringify(next));
}

export async function upsertHabitLogInStore(
  habitId: string,
  date: string,
  record: HabitProgress | null
): Promise<void> {
  const db = getSQLiteDatabase();
  if (db) {
    if (record === null) {
      db.runSync('DELETE FROM habit_logs WHERE habit_id = ? AND date = ?', [habitId, date]);
    } else {
      db.runSync(
        `INSERT OR REPLACE INTO habit_logs (
          habit_id, date, progress, completed, status, note, duration_seconds, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          habitId,
          date,
          record.progress ?? 0,
          record.completed ? 1 : 0,
          record.status ?? null,
          record.note ?? null,
          record.durationSeconds ?? null,
          record.updatedAt ?? new Date().toISOString(),
        ]
      );
    }
    return;
  }

  const { habits } = await loadAllData();
  const next = habits.map((h) => {
    if (h.id !== habitId) return h;
    const updatedHistory = { ...h.history };
    if (record === null) {
      delete updatedHistory[date];
    } else {
      updatedHistory[date] = record;
    }
    return { ...h, history: updatedHistory };
  });
  await AsyncStorage.setItem(LEGACY_STORAGE_KEY_HABITS, JSON.stringify(next));
}

export async function deleteHabitFromStore(habitId: string): Promise<void> {
  const db = getSQLiteDatabase();
  if (db) {
    db.withTransactionSync(() => {
      db.runSync('DELETE FROM habit_logs WHERE habit_id = ?', [habitId]);
      db.runSync('DELETE FROM habits WHERE id = ?', [habitId]);
    });
    return;
  }
  const { habits } = await loadAllData();
  const next = habits.filter((h) => h.id !== habitId);
  await AsyncStorage.setItem(LEGACY_STORAGE_KEY_HABITS, JSON.stringify(next));
}
