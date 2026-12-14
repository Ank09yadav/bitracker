import type { FrequencyConfig } from '../types/habit';

/**
 * Parses a YYYY-MM-DD string strictly in local timezone (avoiding UTC midnight shift).
 */
export function parseLocalDate(dateStr: string): Date {
  const parts = dateStr.split('-').map((p) => parseInt(p, 10));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return new Date();
  }
  const [year, month, day] = parts;
  return new Date(year, month - 1, day, 0, 0, 0, 0);
}

/**
 * Formats a Date object as YYYY-MM-DD in local time.
 */
export function formatLocalDate(date: Date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Returns the logical "today" Date accounting for a late-night cutoff hour (e.g. 3 AM).
 */
export function getEffectiveToday(dayCutoffHour: number = 0, now: Date = new Date()): Date {
  const effective = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  if (dayCutoffHour > 0 && now.getHours() < dayCutoffHour) {
    effective.setDate(effective.getDate() - 1);
  }
  return effective;
}

/**
 * Returns the logical "today" as YYYY-MM-DD accounting for dayCutoffHour.
 */
export function getEffectiveTodayString(dayCutoffHour: number = 0, now: Date = new Date()): string {
  return formatLocalDate(getEffectiveToday(dayCutoffHour, now));
}

/**
 * Adds delta days to a YYYY-MM-DD string and returns a new YYYY-MM-DD string.
 */
export function addDays(dateStr: string, delta: number): string {
  const d = parseLocalDate(dateStr);
  d.setDate(d.getDate() + delta);
  return formatLocalDate(d);
}

/**
 * Returns whole calendar days between two YYYY-MM-DD strings (toStr - fromStr).
 */
export function diffDays(fromStr: string, toStr: string): number {
  const from = parseLocalDate(fromStr);
  const to = parseLocalDate(toStr);
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((to.getTime() - from.getTime()) / msPerDay);
}

/**
 * Returns the Monday (YYYY-MM-DD) of the ISO week containing dateStr.
 */
export function getWeekStartMonday(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  const day = d.getDay(); // 0=Sun .. 6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diffToMonday);
  return formatLocalDate(d);
}

/**
 * Returns an array of n YYYY-MM-DD strings ending on endDateStr (oldest first).
 */
export function getPastNDays(endDateStr: string, n: number): string[] {
  const result: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    result.push(addDays(endDateStr, -i));
  }
  return result;
}

/**
 * Checks if a habit is scheduled on a given local Date.
 */
export function isHabitScheduledOnFrequency(
  frequency: FrequencyConfig,
  date: Date,
  createdAt?: string
): boolean {
  const day = date.getDay(); // 0=Sun .. 6=Sat
  if (frequency === 'daily') return true;
  if (frequency === 'weekdays') return day >= 1 && day <= 5;
  if (Array.isArray(frequency)) return frequency.includes(day);
  if (typeof frequency === 'object' && frequency !== null) {
    if (frequency.type === 'times_per_week') {
      return true; // Flexible weekly goals can be logged any day
    }
    if (frequency.type === 'interval') {
      const every = Math.max(1, frequency.everyDays || 1);
      const anchorStr = frequency.anchorDate || (createdAt ? createdAt.slice(0, 10) : formatLocalDate(date));
      const targetStr = formatLocalDate(date);
      const delta = diffDays(anchorStr, targetStr);
      return delta >= 0 && delta % every === 0;
    }
  }
  return true;
}

const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Human-readable frequency label.
 */
export function formatFrequencyLabel(frequency: FrequencyConfig): string {
  if (frequency === 'daily') return 'Daily';
  if (frequency === 'weekdays') return 'Mon–Fri';
  if (Array.isArray(frequency)) {
    if (frequency.length === 0) return 'Custom';
    return frequency.map((d) => DAYS_SHORT[d]).join(', ');
  }
  if (typeof frequency === 'object' && frequency !== null) {
    if (frequency.type === 'times_per_week') {
      return `${frequency.count}x / week`;
    }
    if (frequency.type === 'interval') {
      return frequency.everyDays === 2 ? 'Every other day' : `Every ${frequency.everyDays} days`;
    }
  }
  return 'Daily';
}
