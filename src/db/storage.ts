import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import type {
  FocusSessionRecord,
  FrequencyConfig,
  Habit,
  HabitProgress,
  HabitReward,
  InterventionRule,
  RewardClaim,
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
export const STORAGE_KEY_REWARD_CLAIMS = '@bitracker_reward_claims';
export const STORAGE_KEY_FOCUS_SESSIONS = '@bitracker_focus_sessions';
const SQLITE_MIGRATION_FLAG_KEY = '@bitracker_sqlite_migrated_v1';

export const DEFAULT_INTERVENTION_RULES: InterventionRule[] = [
  {
    id: 'rule-no-shorts-off',
    trigger: 'no_shorts_off',
    enabled: true,
    title: 'Pause before turning off Shield',
    message:
      'You are about to open short-form feeds again. What if you protected the next 20 minutes for something you genuinely enjoy?',
    alternatives: [
      'Watch a favorite movie or show instead',
      'Start a 15m Focus session',
      'Drink a glass of water & stretch',
    ],
    cooldownMinutes: 5,
    requireHoldSeconds: 5,
    followUpDelayMinutes: 10,
  },
  {
    id: 'rule-allowance',
    trigger: 'allowance_request',
    enabled: true,
    title: 'Mindful Allowance Check-In',
    message:
      'Before starting a short-form allowance, decide how you want to feel afterward—and remember your bigger goals today.',
    alternatives: [
      'Keep Shield On & stay locked in',
      'Watch your saved movie instead',
      'Check off an open habit',
    ],
    cooldownMinutes: 5,
    requireHoldSeconds: 3,
    followUpDelayMinutes: 15,
  },
  {
    id: 'rule-focus-early',
    trigger: 'focus_end_early',
    enabled: true,
    title: 'Stay with your focus block',
    message:
      'You still have time left in this session. Even a few more quiet minutes build real momentum.',
    alternatives: [
      'Keep focusing until the bell',
      'Pause briefly & stretch',
    ],
    cooldownMinutes: 0,
    requireHoldSeconds: 0,
  },
  {
    id: 'rule-quit-slip',
    trigger: 'quit_slip',
    enabled: true,
    title: 'Reset without guilt',
    message:
      'One slip does not erase your progress. Pause, reset your environment, and pick one small win right now.',
    alternatives: [
      'Turn on Strict Shorts Shield',
      'Log a quick check-in note',
      'Take 5 deep breaths',
    ],
    cooldownMinutes: 10,
    requireHoldSeconds: 0,
  },
  {
    id: 'rule-evening-doomscroll',
    trigger: 'scheduled_checkin',
    enabled: false,
    title: 'Evening Wind-Down Check',
    message:
      'Late-night scrolling steals tomorrow’s energy. Put your phone down or switch to something relaxing.',
    alternatives: [
      'Watch a movie or read 10 pages',
      'Enable Do Not Disturb',
    ],
    cooldownMinutes: 60,
    requireHoldSeconds: 0,
    scheduleTime: '10:30 PM',
    scheduleDays: [0, 1, 2, 3, 4, 5, 6],
  },
];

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
  focusDefaults: {
    durationMinutes: 25,
    enableDnd: true,
    enableNoShorts: true,
  },
  frictionGuardEnabled: true,
  interventionRules: DEFAULT_INTERVENTION_RULES,
  lastInterventionAt: {},
  dailySweepReward: {
    enabled: false,
    title: 'Watch a favorite movie guilt-free',
    icon: '🎬',
  },
  notifications: {
    reminders: true,
    dailySummary: true,
    dailySummaryTime: '08:00 AM',
    streakAlerts: false,
    streakAlertTime: '08:30 PM',
  },
  profile: {
    name: '',
    salutation: '',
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

  const rawRules = Array.isArray(raw.interventionRules) && raw.interventionRules.length > 0
    ? raw.interventionRules
    : base.interventionRules;

  return {
    ...base,
    ...raw,
    focusDefaults: {
      ...base.focusDefaults,
      ...(raw.focusDefaults ?? {}),
    },
    interventionRules: rawRules.map((r) => ({
      ...r,
      alternatives: Array.isArray(r.alternatives) ? r.alternatives.slice(0, 3) : [],
      cooldownMinutes: typeof r.cooldownMinutes === 'number' ? r.cooldownMinutes : 5,
      requireHoldSeconds: typeof r.requireHoldSeconds === 'number' ? r.requireHoldSeconds : 0,
    })),
    lastInterventionAt:
      raw.lastInterventionAt && typeof raw.lastInterventionAt === 'object'
        ? raw.lastInterventionAt
        : {},
    dailySweepReward: {
      ...base.dailySweepReward,
      ...(raw.dailySweepReward ?? {}),
    },
    notifications: {
      ...base.notifications,
      ...(raw.notifications ?? {}),
    },
    profile: {
      ...base.profile,
      ...(raw.profile ?? {}),
      salutation: raw.profile?.salutation ?? '',
      avatar,
    },
  };
}

function normalizeHabitReward(raw: any): HabitReward | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (!title) return undefined;
  return {
    title,
    icon: typeof raw.icon === 'string' && raw.icon.trim() ? raw.icon.trim() : '🎁',
    trigger: raw.trigger === 'streak' ? 'streak' : 'daily',
    streakMilestone:
      raw.trigger === 'streak'
        ? Math.max(1, Number(raw.streakMilestone ?? 7))
        : undefined,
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
    description: typeof raw.description === 'string' && raw.description.trim()
      ? raw.description.trim()
      : undefined,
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
    reward: normalizeHabitReward(raw.reward),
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

function ensureColumnExists(db: any, table: string, column: string, definition: string): void {
  const cols = db.getAllSync(`PRAGMA table_info(${table})`) as { name: string }[];
  if (!cols.some((c) => c.name === column)) {
    db.execSync(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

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
        description TEXT,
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
        reward_json TEXT,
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
      CREATE TABLE IF NOT EXISTS reward_claims (
        id TEXT PRIMARY KEY NOT NULL,
        habit_id TEXT NOT NULL,
        habit_name TEXT NOT NULL,
        reward_title TEXT NOT NULL,
        reward_icon TEXT NOT NULL,
        trigger_type TEXT NOT NULL,
        earned_date TEXT NOT NULL,
        milestone_value INTEGER,
        claimed_at TEXT
      );
      CREATE TABLE IF NOT EXISTS focus_sessions (
        id TEXT PRIMARY KEY NOT NULL,
        habit_id TEXT,
        habit_name TEXT,
        duration_minutes INTEGER NOT NULL,
        duration_seconds INTEGER NOT NULL,
        dnd_enabled INTEGER NOT NULL DEFAULT 0,
        no_shorts_locked INTEGER NOT NULL DEFAULT 0,
        completed INTEGER NOT NULL DEFAULT 1,
        started_at TEXT NOT NULL,
        ended_at TEXT NOT NULL
      );
    `);
    ensureColumnExists(db, 'habits', 'description', 'TEXT');
    ensureColumnExists(db, 'habits', 'reward_json', 'TEXT');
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
      id, name, description, icon, color, habit_type, goal_operator, frequency_json,
      time_of_day, reminder_enabled, reminder_time, progress_target,
      progress_unit, quick_step, reward_json, scheduled_notification_ids_json,
      is_archived, sort_order, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      habit.id,
      habit.name,
      habit.description ?? null,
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
      habit.reward ? JSON.stringify(habit.reward) : null,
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
  rewardClaims: RewardClaim[];
  focusSessions: FocusSessionRecord[];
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
    const claimRows = db.getAllSync(
      'SELECT * FROM reward_claims ORDER BY earned_date DESC, id DESC'
    ) as any[];
    const sessionRows = db.getAllSync(
      'SELECT * FROM focus_sessions ORDER BY ended_at DESC LIMIT 200'
    ) as any[];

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
          description: row.description ?? undefined,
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
          reward: row.reward_json ? JSON.parse(row.reward_json) : undefined,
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

    const rewardClaims: RewardClaim[] = claimRows.map((row) => ({
      id: String(row.id),
      habitId: String(row.habit_id),
      habitName: String(row.habit_name),
      rewardTitle: String(row.reward_title),
      rewardIcon: String(row.reward_icon),
      trigger: row.trigger_type,
      earnedDate: String(row.earned_date),
      milestoneValue:
        row.milestone_value !== null && row.milestone_value !== undefined
          ? Number(row.milestone_value)
          : undefined,
      claimedAt: row.claimed_at ?? undefined,
    }));

    const focusSessions: FocusSessionRecord[] = sessionRows.map((row) => ({
      id: String(row.id),
      habitId: row.habit_id ?? undefined,
      habitName: row.habit_name ?? undefined,
      durationMinutes: Number(row.duration_minutes ?? 0),
      durationSeconds: Number(row.duration_seconds ?? 0),
      dndEnabled: Boolean(row.dnd_enabled),
      noShortsLocked: Boolean(row.no_shorts_locked),
      completed: Boolean(row.completed),
      startedAt: String(row.started_at),
      endedAt: String(row.ended_at),
    }));

    return { habits, settings, rewardClaims, focusSessions, storageBackend: 'sqlite' };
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

  const storedClaims = await AsyncStorage.getItem(STORAGE_KEY_REWARD_CLAIMS);
  const rewardClaims: RewardClaim[] = storedClaims ? JSON.parse(storedClaims) : [];

  const storedSessions = await AsyncStorage.getItem(STORAGE_KEY_FOCUS_SESSIONS);
  const focusSessions: FocusSessionRecord[] = storedSessions ? JSON.parse(storedSessions) : [];

  return { habits, settings, rewardClaims, focusSessions, storageBackend: 'async-storage' };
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

export async function saveRewardClaimsToStore(claims: RewardClaim[]): Promise<void> {
  const db = getSQLiteDatabase();
  if (db) {
    db.withTransactionSync(() => {
      db.runSync('DELETE FROM reward_claims');
      for (const c of claims) {
        db.runSync(
          `INSERT OR REPLACE INTO reward_claims (
            id, habit_id, habit_name, reward_title, reward_icon, trigger_type, earned_date, milestone_value, claimed_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            c.id,
            c.habitId,
            c.habitName,
            c.rewardTitle,
            c.rewardIcon,
            c.trigger,
            c.earnedDate,
            c.milestoneValue ?? null,
            c.claimedAt ?? null,
          ]
        );
      }
    });
    return;
  }
  await AsyncStorage.setItem(STORAGE_KEY_REWARD_CLAIMS, JSON.stringify(claims));
}

export async function upsertRewardClaimInStore(claim: RewardClaim): Promise<void> {
  const db = getSQLiteDatabase();
  if (db) {
    db.runSync(
      `INSERT OR REPLACE INTO reward_claims (
        id, habit_id, habit_name, reward_title, reward_icon, trigger_type, earned_date, milestone_value, claimed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        claim.id,
        claim.habitId,
        claim.habitName,
        claim.rewardTitle,
        claim.rewardIcon,
        claim.trigger,
        claim.earnedDate,
        claim.milestoneValue ?? null,
        claim.claimedAt ?? null,
      ]
    );
    return;
  }
  const stored = await AsyncStorage.getItem(STORAGE_KEY_REWARD_CLAIMS);
  const claims: RewardClaim[] = stored ? JSON.parse(stored) : [];
  const exists = claims.some((c) => c.id === claim.id);
  const next = exists ? claims.map((c) => (c.id === claim.id ? claim : c)) : [claim, ...claims];
  await AsyncStorage.setItem(STORAGE_KEY_REWARD_CLAIMS, JSON.stringify(next));
}

export async function saveFocusSessionsToStore(sessions: FocusSessionRecord[]): Promise<void> {
  const db = getSQLiteDatabase();
  if (db) {
    db.withTransactionSync(() => {
      db.runSync('DELETE FROM focus_sessions');
      for (const s of sessions) {
        db.runSync(
          `INSERT OR REPLACE INTO focus_sessions (
            id, habit_id, habit_name, duration_minutes, duration_seconds, dnd_enabled, no_shorts_locked, completed, started_at, ended_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            s.id,
            s.habitId ?? null,
            s.habitName ?? null,
            s.durationMinutes,
            s.durationSeconds,
            s.dndEnabled ? 1 : 0,
            s.noShortsLocked ? 1 : 0,
            s.completed ? 1 : 0,
            s.startedAt,
            s.endedAt,
          ]
        );
      }
    });
    return;
  }
  await AsyncStorage.setItem(STORAGE_KEY_FOCUS_SESSIONS, JSON.stringify(sessions));
}

export async function insertFocusSessionInStore(session: FocusSessionRecord): Promise<void> {
  const db = getSQLiteDatabase();
  if (db) {
    db.runSync(
      `INSERT OR REPLACE INTO focus_sessions (
        id, habit_id, habit_name, duration_minutes, duration_seconds, dnd_enabled, no_shorts_locked, completed, started_at, ended_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        session.id,
        session.habitId ?? null,
        session.habitName ?? null,
        session.durationMinutes,
        session.durationSeconds,
        session.dndEnabled ? 1 : 0,
        session.noShortsLocked ? 1 : 0,
        session.completed ? 1 : 0,
        session.startedAt,
        session.endedAt,
      ]
    );
    return;
  }
  const stored = await AsyncStorage.getItem(STORAGE_KEY_FOCUS_SESSIONS);
  const sessions: FocusSessionRecord[] = stored ? JSON.parse(stored) : [];
  await AsyncStorage.setItem(
    STORAGE_KEY_FOCUS_SESSIONS,
    JSON.stringify([session, ...sessions].slice(0, 200))
  );
}
