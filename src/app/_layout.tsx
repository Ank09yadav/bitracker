import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { isRunningInExpoGo } from 'expo';
import React, { useEffect } from 'react';
import { Platform } from 'react-native';
import { useRouter } from 'expo-router';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { BiometricGate } from '@/components/biometric-gate';
import { RewardUnlockModal } from '@/components/reward-unlock-modal';
import { ToastProvider, useToast } from '@/components/ui/toast-banner';
import { HabitsProvider, useHabits } from '@/context/habits-context';
import { useActiveColorScheme } from '@/hooks/use-theme';
import {
  ACTION_MARK_DONE,
  ACTION_SKIP_TODAY,
  ACTION_SNOOZE_1H,
  scheduleSnoozeNotification,
} from '@/services/notifications';

function NotificationHandler() {
  const router = useRouter();
  const { toggleHabitComplete, skipHabitDay, effectiveTodayStr, habits } = useHabits();

  useEffect(() => {
    if (Platform.OS === 'web' || (Platform.OS === 'android' && isRunningInExpoGo())) return;

    let subscription: any = null;

    const handleNotificationResponse = async (response: any) => {
      const actionId = response?.actionIdentifier;
      const data = response?.notification?.request?.content?.data;
      const kind = data?.kind;

      if (kind === 'intervention-followup' || kind === 'intervention-scheduled') {
        router.navigate('/focus' as any);
        return;
      }

      const habitId: string | undefined = data?.habitId;
      if (!habitId) return;

      if (actionId === ACTION_MARK_DONE) {
        const habit = habits.find((h) => h.id === habitId);
        const alreadyDone = habit?.history[effectiveTodayStr]?.completed;
        if (!alreadyDone) {
          await toggleHabitComplete(habitId, effectiveTodayStr);
        }
        return;
      }

      if (actionId === ACTION_SKIP_TODAY) {
        await skipHabitDay(habitId, effectiveTodayStr, 'Skipped from notification');
        return;
      }

      if (actionId === ACTION_SNOOZE_1H) {
        const habitName = data?.habitName || 'Habit';
        await scheduleSnoozeNotification(habitId, habitName, 60);
        return;
      }

      router.navigate(`/habit/${habitId}` as any);
    };

    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Notifications = require('expo-notifications');

      subscription = Notifications.addNotificationResponseReceivedListener((response: any) => {
        handleNotificationResponse(response).catch((err) =>
          console.warn('Error handling notification action:', err)
        );
      });

      Notifications.getLastNotificationResponseAsync().then((response: any) => {
        if (response) {
          handleNotificationResponse(response).catch((err) =>
            console.warn('Error handling initial notification:', err)
          );
        }
      });
    } catch (error) {
      console.warn('expo-notifications failed to initialize in layout:', error);
    }

    return () => {
      if (subscription) {
        subscription.remove();
      }
    };
  }, [router, toggleHabitComplete, skipHabitDay, effectiveTodayStr, habits]);

  return null;
}

function GlobalRewardUnlockOverlay() {
  const { newlyUnlockedReward, claimReward, dismissNewlyUnlockedReward } = useHabits();
  const { showToast } = useToast();

  return (
    <RewardUnlockModal
      claim={newlyUnlockedReward}
      onClaimNow={async (claimId) => {
        const title = newlyUnlockedReward?.rewardTitle || 'Reward';
        await claimReward(claimId);
        showToast({ message: `Claimed "${title}"`, tone: 'success' });
      }}
      onSaveForLater={() => {
        dismissNewlyUnlockedReward();
        showToast({ message: 'Saved in your Treat Vault', tone: 'info' });
      }}
    />
  );
}

function AppContent() {
  const scheme = useActiveColorScheme();
  const { settings } = useHabits();
  const theme = scheme === 'dark' ? DarkTheme : DefaultTheme;

  return (
    <ThemeProvider value={theme}>
      <ToastProvider>
        <AnimatedSplashOverlay />
        <BiometricGate enabled={settings.biometricLockEnabled}>
          <NotificationHandler />
          <AppTabs />
          <GlobalRewardUnlockOverlay />
        </BiometricGate>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default function TabLayout() {
  return (
    <HabitsProvider>
      <AppContent />
    </HabitsProvider>
  );
}
