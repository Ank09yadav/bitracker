export type HabitType = 'boolean' | 'quantity' | 'timer' | 'quit';

export type GoalOperator = 'at_least' | 'at_most';

export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'anytime';

export type LogStatus = 'completed' | 'partial' | 'skipped' | 'failed';

export type FrequencyConfig =
  | 'daily'
  | 'weekdays'
  | number[] // 0 (Sun) - 6 (Sat)
  | { type: 'times_per_week'; count: number }
  | { type: 'interval'; everyDays: number; anchorDate?: string };

export interface HabitProgress {
  progress: number;
  completed: boolean;
  status?: LogStatus;
  note?: string;
  durationSeconds?: number;
  updatedAt?: string;
}

export interface Habit {
  id: string;
  name: string;
  icon: string;
  color: string;
  habitType: HabitType;
  goalOperator: GoalOperator;
  frequency: FrequencyConfig;
  timeOfDay: TimeOfDay;
  reminderEnabled: boolean;
  reminderTime: string; // e.g. "09:00 AM"
  progressTarget: number;
  progressUnit: string;
  quickStep?: number;
  history: Record<string, HabitProgress>; // key: YYYY-MM-DD
  scheduledNotificationIds: string[];
  streakCount: number;
  longestStreak: number;
  streakUnit: 'days' | 'weeks';
  habitStrength: number; // 0 - 100
  lastCompletedDate: string | null;
  isArchived: boolean;
  sortOrder: number;
  createdAt: string;
}

export type NewHabitInput = {
  name: string;
  icon: string;
  color: string;
  habitType?: HabitType;
  goalOperator?: GoalOperator;
  frequency: FrequencyConfig;
  timeOfDay?: TimeOfDay;
  reminderEnabled?: boolean;
  reminderTime: string;
  progressTarget: number;
  progressUnit: string;
  quickStep?: number;
};

export interface UserProfile {
  name: string;
  avatar: string; // Local preset ID ("preset:spark", etc.) or local file URI
  memberSince: string;
}

export interface UserSettings {
  theme: 'light' | 'dark' | 'system';
  units: 'metric' | 'imperial';
  language: string;
  dailyGoalTarget: number;
  weeklyObjective: number;
  dayCutoffHour: number; // 0 - 5 AM; hours before cutoff count as previous logical day
  hapticsEnabled: boolean;
  soundEnabled: boolean;
  biometricLockEnabled: boolean;
  noShortsEnabled: boolean;
  shortsAllowanceLimit: number; // 0 = strict block; >0 = allowed shorts before auto re-arm
  shortsWatchedCount: number;
  lastAutoBackupDate: string | null;
  notifications: {
    reminders: boolean;
    dailySummary: boolean;
    dailySummaryTime: string;
    streakAlerts: boolean;
    streakAlertTime: string;
  };
  profile: UserProfile;
}
