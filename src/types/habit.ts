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

export interface HabitReward {
  title: string;
  icon: string;
  trigger: 'daily' | 'streak';
  streakMilestone?: number;
}

export interface RewardClaim {
  id: string;
  habitId: string;
  habitName: string;
  rewardTitle: string;
  rewardIcon: string;
  trigger: 'daily' | 'streak' | 'daily_sweep';
  earnedDate: string; // YYYY-MM-DD
  milestoneValue?: number;
  claimedAt?: string; // ISO timestamp when user explicitly claimed
}

export interface FocusDefaults {
  durationMinutes: number;
  enableDnd: boolean;
  enableNoShorts: boolean;
}

export interface FocusSessionRecord {
  id: string;
  habitId?: string;
  habitName?: string;
  durationMinutes: number;
  durationSeconds: number;
  dndEnabled: boolean;
  noShortsLocked: boolean;
  completed: boolean;
  startedAt: string;
  endedAt: string;
}

export type InterventionTrigger =
  | 'no_shorts_off'
  | 'allowance_request'
  | 'quit_slip'
  | 'focus_end_early'
  | 'scheduled_checkin';

export interface InterventionRule {
  id: string;
  trigger: InterventionTrigger;
  enabled: boolean;
  title: string;
  message: string;
  alternatives: string[]; // 1 to 3 positive alternatives
  cooldownMinutes: number;
  requireHoldSeconds: number; // e.g., 0 or 5
  scheduleTime?: string; // e.g., "10:30 PM" for scheduled_checkin
  scheduleDays?: number[]; // 0-6
  followUpDelayMinutes?: number;
}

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
  description?: string;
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
  reward?: HabitReward;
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
  description?: string;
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
  reward?: HabitReward;
};

export type Salutation = 'Mr.' | 'Ms.' | '';

export interface UserProfile {
  name: string;
  salutation: Salutation;
  avatar: string; // Local preset ID ("preset:spark", etc.) or local file URI
  memberSince: string;
}

export interface DailySweepRewardConfig {
  enabled: boolean;
  title: string;
  icon: string;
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
  focusDefaults: FocusDefaults;
  frictionGuardEnabled: boolean;
  interventionRules: InterventionRule[];
  lastInterventionAt: Record<string, string>; // ruleId -> ISO timestamp
  dailySweepReward: DailySweepRewardConfig;
  notifications: {
    reminders: boolean;
    dailySummary: boolean;
    dailySummaryTime: string;
    streakAlerts: boolean;
    streakAlertTime: string;
  };
  profile: UserProfile;
}
