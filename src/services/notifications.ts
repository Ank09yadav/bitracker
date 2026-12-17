import { Platform } from 'react-native';
import { isRunningInExpoGo } from 'expo';

import type { FrequencyConfig, InterventionRule, Salutation } from '@/types/habit';

export const NOTIFICATION_CATEGORY_HABIT = 'bitracker-habit-reminder';
export const ACTION_MARK_DONE = 'MARK_DONE';
export const ACTION_SKIP_TODAY = 'SKIP_TODAY';
export const ACTION_SNOOZE_1H = 'SNOOZE_1H';

const DAILY_SUMMARY_CHANNEL = 'habit-reminders';

let Notifications: any = null;
// Android remote push auto-registration inside expo-notifications throws in Expo Go (SDK 53+).
const isAndroidExpoGo = Platform.OS === 'android' && isRunningInExpoGo();
if (Platform.OS !== 'web' && !isAndroidExpoGo) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    Notifications = require('expo-notifications');
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });

    if (Platform.OS === 'android') {
      Notifications.setNotificationChannelAsync(DAILY_SUMMARY_CHANNEL, {
        name: 'Habit Reminders',
        importance: Notifications.AndroidImportance?.MAX ?? 4,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#10b981',
      }).catch((err: any) => {
        console.warn('Failed to set Android notification channel:', err);
      });
    }

    Notifications.setNotificationCategoryAsync(NOTIFICATION_CATEGORY_HABIT, [
      {
        identifier: ACTION_MARK_DONE,
        buttonTitle: 'Mark Done',
        options: { opensAppToForeground: false },
      },
      {
        identifier: ACTION_SKIP_TODAY,
        buttonTitle: 'Skip Today',
        options: { opensAppToForeground: false },
      },
      {
        identifier: ACTION_SNOOZE_1H,
        buttonTitle: 'Snooze 1h',
        options: { opensAppToForeground: false },
      },
    ]).catch((err: any) => {
      console.warn('Failed to register notification category:', err);
    });
  } catch (error) {
    console.warn('expo-notifications failed to initialize in this environment:', error);
  }
}

export async function requestNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === 'web' || !Notifications) return false;

  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    return finalStatus === 'granted';
  } catch (error) {
    console.warn('Failed to check or request notification permissions:', error);
    return false;
  }
}

/**
 * Parses reminder strings like "09:00 AM" or "21:30" into 24-hour clock.
 */
export function parseReminderTime(timeStr: string): { hour: number; minute: number } {
  try {
    const ampmMatch = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (ampmMatch) {
      let hour = parseInt(ampmMatch[1], 10);
      const minute = parseInt(ampmMatch[2], 10);
      const ampm = ampmMatch[3].toUpperCase();
      if (ampm === 'PM' && hour < 12) hour += 12;
      if (ampm === 'AM' && hour === 12) hour = 0;
      return { hour: Math.min(23, Math.max(0, hour)), minute: Math.min(59, Math.max(0, minute)) };
    }

    const match24 = timeStr.trim().match(/^(\d{1,2}):(\d{2})$/);
    if (match24) {
      return {
        hour: Math.min(23, Math.max(0, parseInt(match24[1], 10))),
        minute: Math.min(59, Math.max(0, parseInt(match24[2], 10))),
      };
    }

    return { hour: 9, minute: 0 };
  } catch {
    return { hour: 9, minute: 0 };
  }
}

export function formatReminderTime(hour24: number, minute: number): string {
  const ampm = hour24 >= 12 ? 'PM' : 'AM';
  const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${ampm}`;
}

export async function scheduleHabitNotification(
  habitId: string,
  habitName: string,
  timeStr: string,
  frequency: FrequencyConfig,
  reminderEnabled: boolean = true
): Promise<string[]> {
  if (Platform.OS === 'web' || !Notifications || !reminderEnabled) return [];

  try {
    const hasPermission = await requestNotificationPermissions();
    if (!hasPermission) return [];

    const { hour, minute } = parseReminderTime(timeStr);
    const notificationIds: string[] = [];

    const baseContent = {
      title: 'Habit Reminder 🌟',
      body: `Time for "${habitName}" — keep your momentum going.`,
      data: { habitId, habitName, kind: 'habit-reminder' },
      categoryIdentifier: NOTIFICATION_CATEGORY_HABIT,
    };

    if (
      frequency === 'daily' ||
      (typeof frequency === 'object' && !Array.isArray(frequency))
    ) {
      const identifier = await Notifications.scheduleNotificationAsync({
        content: baseContent,
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour,
          minute,
          channelId: DAILY_SUMMARY_CHANNEL,
        } as any,
      });
      notificationIds.push(identifier);
    } else if (frequency === 'weekdays') {
      const weekdayIndices = [2, 3, 4, 5, 6];
      for (const weekday of weekdayIndices) {
        const identifier = await Notifications.scheduleNotificationAsync({
          content: baseContent,
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
            weekday,
            hour,
            minute,
            channelId: DAILY_SUMMARY_CHANNEL,
          } as any,
        });
        notificationIds.push(identifier);
      }
    } else if (Array.isArray(frequency)) {
      const weekdayIndices = frequency.map((day) => day + 1);
      for (const weekday of weekdayIndices) {
        const identifier = await Notifications.scheduleNotificationAsync({
          content: baseContent,
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
            weekday,
            hour,
            minute,
            channelId: DAILY_SUMMARY_CHANNEL,
          } as any,
        });
        notificationIds.push(identifier);
      }
    }

    return notificationIds;
  } catch (error) {
    console.error('Failed to schedule notification:', error);
    return [];
  }
}

export async function scheduleSnoozeNotification(
  habitId: string,
  habitName: string,
  delayMinutes: number = 60
): Promise<string | null> {
  if (Platform.OS === 'web' || !Notifications) return null;

  try {
    const hasPermission = await requestNotificationPermissions();
    if (!hasPermission) return null;

    return await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Snoozed Reminder ⏰',
        body: `Ready for "${habitName}"?`,
        data: { habitId, habitName, kind: 'habit-reminder' },
        categoryIdentifier: NOTIFICATION_CATEGORY_HABIT,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: delayMinutes * 60,
        channelId: DAILY_SUMMARY_CHANNEL,
      } as any,
    });
  } catch (error) {
    console.error('Failed to schedule snoozed notification:', error);
    return null;
  }
}

export async function syncSystemSummaryNotifications(options: {
  dailySummaryEnabled: boolean;
  dailySummaryTime: string;
  streakAlertsEnabled: boolean;
  streakAlertTime: string;
  scheduledTodayCount: number;
  incompleteTodayCount: number;
}): Promise<void> {
  if (Platform.OS === 'web' || !Notifications) return;

  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const item of scheduled) {
      const kind = item?.content?.data?.kind;
      if (kind === 'daily-summary' || kind === 'streak-alert') {
        await Notifications.cancelScheduledNotificationAsync(item.identifier);
      }
    }

    const hasPermission = await requestNotificationPermissions();
    if (!hasPermission) return;

    if (options.dailySummaryEnabled && options.scheduledTodayCount > 0) {
      const { hour, minute } = parseReminderTime(options.dailySummaryTime);
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Daily Habit Plan ☀️',
          body: `You have ${options.scheduledTodayCount} habit${options.scheduledTodayCount === 1 ? '' : 's'} lined up today.`,
          data: { kind: 'daily-summary' },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour,
          minute,
          channelId: DAILY_SUMMARY_CHANNEL,
        } as any,
      });
    }

    if (options.streakAlertsEnabled && options.incompleteTodayCount > 0) {
      const { hour, minute } = parseReminderTime(options.streakAlertTime);
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Streak Saver 🔥',
          body: `${options.incompleteTodayCount} habit${options.incompleteTodayCount === 1 ? ' is' : 's are'} still open today—don't let your streak slip.`,
          data: { kind: 'streak-alert' },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour,
          minute,
          channelId: DAILY_SUMMARY_CHANNEL,
        } as any,
      });
    }
  } catch (error) {
    console.warn('Failed to sync system summary notifications:', error);
  }
}

export async function cancelHabitNotification(notificationIds: string[] | string | null): Promise<void> {
  if (Platform.OS === 'web' || !Notifications || !notificationIds) return;

  try {
    const ids = Array.isArray(notificationIds)
      ? notificationIds
      : notificationIds.split(',');

    for (const id of ids) {
      const trimmedId = id?.trim();
      if (trimmedId) {
        await Notifications.cancelScheduledNotificationAsync(trimmedId);
      }
    }
  } catch (error) {
    console.error('Failed to cancel notification:', error);
  }
}

export async function cancelAllNotifications(): Promise<void> {
  if (Platform.OS === 'web' || !Notifications) return;

  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch (error) {
    console.error('Failed to cancel all notifications:', error);
  }
}

export function formatPersonalAddressing(salutation?: Salutation, name?: string): string {
  const cleanName = (name ?? '').trim();
  const cleanSal = (salutation ?? '').trim();
  if (cleanSal && cleanName) return `${cleanSal} ${cleanName}`;
  if (cleanName) return cleanName;
  if (cleanSal) return cleanSal;
  return 'friend';
}

export async function scheduleInterventionFollowUp(options: {
  rule: InterventionRule;
  salutation?: Salutation;
  name?: string;
}): Promise<string | null> {
  if (Platform.OS === 'web' || !Notifications) return null;
  const delayMins = options.rule.followUpDelayMinutes ?? 0;
  if (delayMins <= 0) return null;

  try {
    const hasPermission = await requestNotificationPermissions();
    if (!hasPermission) return null;
    const who = formatPersonalAddressing(options.salutation, options.name);
    const alt = options.rule.alternatives[0]
      ? ` Try instead: ${options.rule.alternatives[0]}.`
      : '';

    return await Notifications.scheduleNotificationAsync({
      content: {
        title: `Quick check-in, ${who}`,
        body: `${options.rule.message}${alt}`,
        data: { kind: 'intervention-followup', ruleId: options.rule.id },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: delayMins * 60,
        channelId: DAILY_SUMMARY_CHANNEL,
      } as any,
    });
  } catch (error) {
    console.warn('Failed to schedule intervention follow-up:', error);
    return null;
  }
}

export async function syncScheduledInterventionNotifications(options: {
  frictionGuardEnabled: boolean;
  rules: InterventionRule[];
  salutation?: Salutation;
  name?: string;
}): Promise<void> {
  if (Platform.OS === 'web' || !Notifications) return;

  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const item of scheduled) {
      if (item?.content?.data?.kind === 'intervention-scheduled') {
        await Notifications.cancelScheduledNotificationAsync(item.identifier);
      }
    }

    if (!options.frictionGuardEnabled) return;
    const scheduledRules = options.rules.filter(
      (r) => r.enabled && r.trigger === 'scheduled_checkin' && r.scheduleTime
    );
    if (scheduledRules.length === 0) return;

    const hasPermission = await requestNotificationPermissions();
    if (!hasPermission) return;

    const who = formatPersonalAddressing(options.salutation, options.name);
    for (const rule of scheduledRules) {
      const { hour, minute } = parseReminderTime(rule.scheduleTime || '10:30 PM');
      const alt = rule.alternatives[0] ? ` Suggested: ${rule.alternatives[0]}.` : '';
      const content = {
        title: `${rule.title} — ${who}`,
        body: `${rule.message}${alt}`,
        data: { kind: 'intervention-scheduled', ruleId: rule.id },
      };

      const days = Array.isArray(rule.scheduleDays) ? rule.scheduleDays : [];
      if (days.length === 0 || days.length === 7) {
        await Notifications.scheduleNotificationAsync({
          content,
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DAILY,
            hour,
            minute,
            channelId: DAILY_SUMMARY_CHANNEL,
          } as any,
        });
      } else {
        for (const d of days) {
          await Notifications.scheduleNotificationAsync({
            content,
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
              weekday: d + 1,
              hour,
              minute,
              channelId: DAILY_SUMMARY_CHANNEL,
            } as any,
          });
        }
      }
    }
  } catch (error) {
    console.warn('Failed to sync scheduled intervention notifications:', error);
  }
}
