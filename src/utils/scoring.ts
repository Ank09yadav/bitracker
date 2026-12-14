import type { Habit, HabitProgress } from '../types/habit';
import {
  addDays,
  diffDays,
  getWeekStartMonday,
  isHabitScheduledOnFrequency,
  parseLocalDate,
} from './date';

const DAILY_ALPHA = 1 - Math.exp(-Math.LN2 / 13); // ~0.0519 -> ~80% at 30d, ~96% at 60d, ~99% at 90d

export function isRecordCompleted(
  habit: Pick<Habit, 'habitType' | 'goalOperator' | 'progressTarget'>,
  record?: HabitProgress
): boolean {
  if (!record) return false;
  if (record.status === 'skipped' || record.status === 'failed') return false;
  if (record.status === 'completed') return true;
  if (habit.habitType === 'quit' && habit.goalOperator === 'at_most') {
    return record.completed && record.progress <= habit.progressTarget;
  }
  return Boolean(record.completed);
}

export function isRecordSkipped(record?: HabitProgress): boolean {
  return record?.status === 'skipped';
}

export function getLastCompletedDate(
  habit: Pick<Habit, 'history' | 'habitType' | 'goalOperator' | 'progressTarget'>
): string | null {
  const completedDates = Object.keys(habit.history)
    .filter((dateKey) => isRecordCompleted(habit, habit.history[dateKey]))
    .sort();
  return completedDates.length > 0 ? completedDates[completedDates.length - 1] : null;
}

export interface StreakResult {
  currentStreak: number;
  longestStreak: number;
  streakUnit: 'days' | 'weeks';
}

/**
 * Calculates current and longest streaks in local time, honoring skipped days
 * and flexible frequencies (including times_per_week and interval schedules).
 */
export function calculateStreakDetails(
  habit: Pick<Habit, 'frequency' | 'history' | 'createdAt' | 'habitType' | 'goalOperator' | 'progressTarget'>,
  todayStr: string
): StreakResult {
  const isTimesPerWeek =
    typeof habit.frequency === 'object' &&
    habit.frequency !== null &&
    !Array.isArray(habit.frequency) &&
    habit.frequency.type === 'times_per_week';

  if (isTimesPerWeek) {
    return calculateWeeklyStreak(habit, todayStr);
  }

  const historyKeys = Object.keys(habit.history).sort();
  if (historyKeys.length === 0) {
    return { currentStreak: 0, longestStreak: 0, streakUnit: 'days' };
  }

  const todayRecord = habit.history[todayStr];
  const todayDone = isRecordCompleted(habit, todayRecord) || isRecordSkipped(todayRecord);
  let scanStr = todayDone ? todayStr : addDays(todayStr, -1);

  // Current streak (scan backwards up to 730 days or until earliest date)
  let currentStreak = 0;
  const earliestAllowed = historyKeys[0];
  for (let i = 0; i < 730; i++) {
    if (scanStr < earliestAllowed) break;
    const d = parseLocalDate(scanStr);
    const scheduled = isHabitScheduledOnFrequency(habit.frequency, d, habit.createdAt);

    if (scheduled) {
      const rec = habit.history[scanStr];
      if (isRecordCompleted(habit, rec)) {
        currentStreak++;
      } else if (isRecordSkipped(rec)) {
        // Skipped days preserve the streak without incrementing it
      } else {
        break;
      }
    }
    scanStr = addDays(scanStr, -1);
  }

  // Longest streak across full recorded span
  let longestStreak = 0;
  let runningStreak = 0;
  const totalDays = Math.min(1825, Math.max(0, diffDays(earliestAllowed, todayStr)));

  for (let offset = 0; offset <= totalDays; offset++) {
    const cursorStr = addDays(earliestAllowed, offset);
    const d = parseLocalDate(cursorStr);
    const scheduled = isHabitScheduledOnFrequency(habit.frequency, d, habit.createdAt);

    if (scheduled) {
      const rec = habit.history[cursorStr];
      if (isRecordCompleted(habit, rec)) {
        runningStreak++;
        if (runningStreak > longestStreak) {
          longestStreak = runningStreak;
        }
      } else if (isRecordSkipped(rec)) {
        // Preserve runningStreak
      } else {
        runningStreak = 0;
      }
    }
  }

  return {
    currentStreak,
    longestStreak: Math.max(longestStreak, currentStreak),
    streakUnit: 'days',
  };
}

function calculateWeeklyStreak(
  habit: Pick<Habit, 'frequency' | 'history' | 'createdAt' | 'habitType' | 'goalOperator' | 'progressTarget'>,
  todayStr: string
): StreakResult {
  const targetCount =
    typeof habit.frequency === 'object' &&
    habit.frequency !== null &&
    !Array.isArray(habit.frequency) &&
    habit.frequency.type === 'times_per_week'
      ? Math.max(1, habit.frequency.count)
      : 1;

  const weekCounts: Record<string, number> = {};
  Object.keys(habit.history).forEach((dateKey) => {
    if (isRecordCompleted(habit, habit.history[dateKey])) {
      const wk = getWeekStartMonday(dateKey);
      weekCounts[wk] = (weekCounts[wk] || 0) + 1;
    }
  });

  const allWeeks = Object.keys(weekCounts).sort();
  if (allWeeks.length === 0) {
    return { currentStreak: 0, longestStreak: 0, streakUnit: 'weeks' };
  }

  const currentWeek = getWeekStartMonday(todayStr);
  const currentWeekMet = (weekCounts[currentWeek] || 0) >= targetCount;
  let cursorWeek = currentWeekMet ? currentWeek : addDays(currentWeek, -7);

  let currentStreak = 0;
  const earliestWeek = allWeeks[0];
  while (cursorWeek >= earliestWeek) {
    if ((weekCounts[cursorWeek] || 0) >= targetCount) {
      currentStreak++;
      cursorWeek = addDays(cursorWeek, -7);
    } else {
      break;
    }
  }

  let longestStreak = 0;
  let running = 0;
  let scanWeek = earliestWeek;
  while (scanWeek <= currentWeek) {
    if ((weekCounts[scanWeek] || 0) >= targetCount) {
      running++;
      if (running > longestStreak) longestStreak = running;
    } else if (scanWeek < currentWeek) {
      running = 0;
    }
    scanWeek = addDays(scanWeek, 7);
  }

  return {
    currentStreak,
    longestStreak: Math.max(longestStreak, currentStreak),
    streakUnit: 'weeks',
  };
}

/**
 * Estimates scheduled days per week for frequency-normalized exponential smoothing.
 */
function getExpectedDaysPerWeek(
  habit: Pick<Habit, 'frequency'>
): number {
  if (habit.frequency === 'daily') return 7;
  if (habit.frequency === 'weekdays') return 5;
  if (Array.isArray(habit.frequency)) return Math.max(1, habit.frequency.length);
  if (typeof habit.frequency === 'object' && habit.frequency !== null) {
    if (habit.frequency.type === 'times_per_week') return Math.max(1, Math.min(7, habit.frequency.count));
    if (habit.frequency.type === 'interval') return 7 / Math.max(1, habit.frequency.everyDays);
  }
  return 7;
}

/**
 * Loop-style Exponential Moving Average (0-100) representing habit strength.
 * Rewards consistency and decays gracefully on occasional misses without resetting to 0.
 */
export function calculateHabitStrength(
  habit: Pick<Habit, 'frequency' | 'history' | 'createdAt' | 'habitType' | 'goalOperator' | 'progressTarget'>,
  todayStr: string
): number {
  const historyKeys = Object.keys(habit.history).sort();
  if (historyKeys.length === 0) return 0;

  const createdDateStr = habit.createdAt ? habit.createdAt.slice(0, 10) : historyKeys[0];
  const startDateStr = historyKeys[0] < createdDateStr ? historyKeys[0] : createdDateStr;
  const spanDays = Math.min(365, Math.max(0, diffDays(startDateStr, todayStr)));
  const evalStart = addDays(todayStr, -spanDays);

  const isTimesPerWeek =
    typeof habit.frequency === 'object' &&
    habit.frequency !== null &&
    !Array.isArray(habit.frequency) &&
    habit.frequency.type === 'times_per_week';

  if (isTimesPerWeek) {
    const targetCount =
      typeof habit.frequency === 'object' &&
      habit.frequency !== null &&
      !Array.isArray(habit.frequency) &&
      habit.frequency.type === 'times_per_week'
        ? Math.max(1, habit.frequency.count)
        : 1;

    const weekCounts: Record<string, number> = {};
    Object.keys(habit.history).forEach((dateKey) => {
      if (isRecordCompleted(habit, habit.history[dateKey])) {
        const wk = getWeekStartMonday(dateKey);
        weekCounts[wk] = (weekCounts[wk] || 0) + 1;
      }
    });

    const alphaWeek = 1 - Math.pow(1 - DAILY_ALPHA, 7);
    const currentWeek = getWeekStartMonday(todayStr);
    let wk = getWeekStartMonday(evalStart);
    let score = 0;

    while (wk <= currentWeek) {
      const done = weekCounts[wk] || 0;
      const ratio = Math.min(1, done / targetCount);
      if (wk === currentWeek) {
        // Don't penalize an in-progress week before it ends; only reward progress already made
        if (ratio > score) {
          score = alphaWeek * ratio + (1 - alphaWeek) * score;
        }
      } else {
        score = alphaWeek * ratio + (1 - alphaWeek) * score;
      }
      wk = addDays(wk, 7);
    }
    return Math.round(score * 100);
  }

  const daysPerWeek = getExpectedDaysPerWeek(habit);
  const alpha = 1 - Math.pow(1 - DAILY_ALPHA, 7 / daysPerWeek);

  let score = 0;
  for (let i = 0; i <= spanDays; i++) {
    const cursorStr = addDays(evalStart, i);
    const d = parseLocalDate(cursorStr);
    if (!isHabitScheduledOnFrequency(habit.frequency, d, habit.createdAt)) {
      continue;
    }

    const rec = habit.history[cursorStr];
    if (isRecordSkipped(rec)) {
      // Skipped days do not change score
      continue;
    }

    let value = 0;
    if (isRecordCompleted(habit, rec)) {
      value = 1;
    } else if (cursorStr === todayStr) {
      // Partial progress today gives proportional boost without penalizing end-of-day yet
      if (rec && habit.progressTarget > 0 && habit.habitType !== 'quit') {
        value = Math.min(1, rec.progress / habit.progressTarget);
        if (value > score) {
          score = alpha * value + (1 - alpha) * score;
        }
      }
      continue;
    } else if (rec && habit.progressTarget > 0 && habit.habitType !== 'quit') {
      value = Math.min(1, rec.progress / habit.progressTarget);
    }

    score = alpha * value + (1 - alpha) * score;
  }

  return Math.round(score * 100);
}
