/// <reference types="node" />
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  addDays,
  diffDays,
  formatLocalDate,
  getEffectiveTodayString,
  isHabitScheduledOnFrequency,
  parseLocalDate,
} from '../date';
import {
  calculateHabitStrength,
  calculateStreakDetails,
  isRecordCompleted,
} from '../scoring';
import type { Habit } from '../../types/habit';

function makeHabit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: 'test-1',
    name: 'Test Habit',
    icon: '💧',
    color: '#0ea5e9',
    habitType: 'boolean',
    goalOperator: 'at_least',
    frequency: 'daily',
    timeOfDay: 'anytime',
    reminderEnabled: false,
    reminderTime: '09:00 AM',
    progressTarget: 1,
    progressUnit: 'time',
    history: {},
    scheduledNotificationIds: [],
    streakCount: 0,
    longestStreak: 0,
    streakUnit: 'days',
    habitStrength: 0,
    lastCompletedDate: null,
    isArchived: false,
    sortOrder: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('date utilities', () => {
  it('parses and formats YYYY-MM-DD in local time without off-by-one shift', () => {
    const parsed = parseLocalDate('2026-06-15');
    assert.equal(parsed.getFullYear(), 2026);
    assert.equal(parsed.getMonth(), 5);
    assert.equal(parsed.getDate(), 15);
    assert.equal(formatLocalDate(parsed), '2026-06-15');
  });

  it('applies night-owl dayCutoffHour correctly', () => {
    const lateNight = new Date(2026, 5, 15, 2, 30, 0); // 2:30 AM on June 15
    assert.equal(getEffectiveTodayString(0, lateNight), '2026-06-15');
    assert.equal(getEffectiveTodayString(4, lateNight), '2026-06-14');

    const morning = new Date(2026, 5, 15, 7, 0, 0);
    assert.equal(getEffectiveTodayString(4, morning), '2026-06-15');
  });

  it('evaluates interval and weekday frequencies accurately', () => {
    const sat = parseLocalDate('2026-06-13'); // Saturday
    const mon = parseLocalDate('2026-06-15'); // Monday
    assert.equal(isHabitScheduledOnFrequency('weekdays', sat), false);
    assert.equal(isHabitScheduledOnFrequency('weekdays', mon), true);

    const interval = { type: 'interval' as const, everyDays: 3, anchorDate: '2026-06-01' };
    assert.equal(isHabitScheduledOnFrequency(interval, parseLocalDate('2026-06-01')), true);
    assert.equal(isHabitScheduledOnFrequency(interval, parseLocalDate('2026-06-02')), false);
    assert.equal(isHabitScheduledOnFrequency(interval, parseLocalDate('2026-06-04')), true);
  });

  it('computes calendar day diffs across month boundaries', () => {
    assert.equal(diffDays('2026-02-27', '2026-03-02'), 3);
    assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  });
});

describe('streak & habit strength scoring', () => {
  it('preserves streak across skipped days without inflating count', () => {
    const today = '2026-06-10';
    const habit = makeHabit({
      createdAt: '2026-06-01T00:00:00.000Z',
      history: {
        '2026-06-07': { progress: 1, completed: true, status: 'completed' },
        '2026-06-08': { progress: 0, completed: false, status: 'skipped' },
        '2026-06-09': { progress: 1, completed: true, status: 'completed' },
        '2026-06-10': { progress: 1, completed: true, status: 'completed' },
      },
    });

    const streak = calculateStreakDetails(habit, today);
    assert.equal(streak.currentStreak, 3);
    assert.equal(streak.longestStreak, 3);
    assert.equal(streak.streakUnit, 'days');
  });

  it('calculates weekly streaks for times_per_week habits', () => {
    const today = '2026-06-17'; // Wednesday
    const habit = makeHabit({
      frequency: { type: 'times_per_week', count: 2 },
      createdAt: '2026-06-01T00:00:00.000Z',
      history: {
        // Week of June 1
        '2026-06-02': { progress: 1, completed: true, status: 'completed' },
        '2026-06-05': { progress: 1, completed: true, status: 'completed' },
        // Week of June 8
        '2026-06-09': { progress: 1, completed: true, status: 'completed' },
        '2026-06-11': { progress: 1, completed: true, status: 'completed' },
        // Current week of June 15 (only 1 so far — shouldn't break prior 2-week streak)
        '2026-06-16': { progress: 1, completed: true, status: 'completed' },
      },
    });

    const streak = calculateStreakDetails(habit, today);
    assert.equal(streak.streakUnit, 'weeks');
    assert.equal(streak.currentStreak, 2);
  });

  it('evaluates quit at_most limits correctly', () => {
    const habit = makeHabit({
      habitType: 'quit',
      goalOperator: 'at_most',
      progressTarget: 2,
      progressUnit: 'coffees',
    });

    assert.equal(
      isRecordCompleted(habit, { progress: 2, completed: true, status: 'completed' }),
      true
    );
    assert.equal(
      isRecordCompleted(habit, { progress: 3, completed: false, status: 'failed' }),
      false
    );
  });

  it('computes EMA Habit Strength (~80% at 30 days) and decays gently on a miss', () => {
    const today = '2026-06-30';
    const history: Habit['history'] = {};
    for (let i = 29; i >= 0; i--) {
      const d = addDays(today, -i);
      history[d] = { progress: 1, completed: true, status: 'completed' };
    }
    const perfectHabit = makeHabit({
      createdAt: '2026-06-01T00:00:00.000Z',
      history,
    });
    const perfectStrength = calculateHabitStrength(perfectHabit, today);
    assert.ok(perfectStrength >= 75 && perfectStrength <= 85, `Expected ~80%, got ${perfectStrength}`);

    // Missing one day in the middle should reduce score slightly, not reset to 0
    const withOneMiss = { ...history };
    delete withOneMiss['2026-06-29'];
    const missedHabit = makeHabit({
      createdAt: '2026-06-01T00:00:00.000Z',
      history: withOneMiss,
    });
    const missedStrength = calculateHabitStrength(missedHabit, today);
    assert.ok(missedStrength > 65 && missedStrength < perfectStrength, `Expected gentle decay, got ${missedStrength}`);
  });
});
