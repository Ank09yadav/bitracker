import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  AppState,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { isRunningInExpoGo } from 'expo';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { AvatarBadge } from '@/components/avatar-badge';
import { GuardrailRulesModal } from '@/components/guardrail-rules-modal';
import { RewardVaultModal } from '@/components/reward-vault-modal';
import { AppBottomSheet } from '@/components/ui/app-bottom-sheet';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppInput } from '@/components/ui/app-input';
import { StatusPill } from '@/components/ui/status-pill';
import { useToast } from '@/components/ui/toast-banner';
import { LOCAL_AVATAR_PRESETS } from '@/constants/presets';
import {
  BottomTabInset,
  MaxContentWidth,
  Radius,
  Spacing,
  Typography,
} from '@/constants/theme';
import { useHabits, type Salutation } from '@/context/habits-context';
import { useTheme } from '@/hooks/use-theme';
import {
  exportBackupFile,
  listAutoBackups,
  pickAndParseBackupFile,
  restoreFromLocalUri,
} from '@/services/backup';
import { getFocusDndStatus, isFocusDndNativeSupported } from '@/services/focus-dnd';
import { isNoShortsAccessibilityActive, isNoShortsNativeSupported } from '@/services/no-shorts';
import {
  formatReminderTime,
  parseReminderTime,
  requestNotificationPermissions,
} from '@/services/notifications';
import { pickProfileImageFromGallery } from '@/services/profile-image';
import { addDays, isHabitScheduledOnFrequency, parseLocalDate } from '@/utils/date';

const CUTOFF_HOURS = [0, 1, 2, 3, 4];
const SALUTATIONS: { id: Salutation; label: string }[] = [
  { id: '', label: 'None' },
  { id: 'Mr.', label: 'Mr.' },
  { id: 'Ms.', label: 'Ms.' },
];

let DateTimePicker: any = null;
if (Platform.OS !== 'web') {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    DateTimePicker = require('@react-native-community/datetimepicker').default;
  } catch {
    DateTimePicker = null;
  }
}

export default function ProfileScreen() {
  const {
    settings,
    updateSettings,
    updateProfile,
    activeHabits,
    habits,
    rewardClaims,
    readyRewards,
    focusSessions,
    effectiveTodayStr,
    storageBackend,
    restoreBackupData,
    resetAllData,
  } = useHabits();
  const theme = useTheme();
  const router = useRouter();
  const { showToast } = useToast();

  const [profileModalVisible, setProfileModalVisible] = useState(false);
  const [tempName, setTempName] = useState(settings.profile.name);
  const [tempSalutation, setTempSalutation] = useState<Salutation>(settings.profile.salutation || '');
  const [tempAvatar, setTempAvatar] = useState(settings.profile.avatar);

  const [goalsModalVisible, setGoalsModalVisible] = useState(false);
  const [tempDailyGoal, setTempDailyGoal] = useState(String(settings.dailyGoalTarget));
  const [tempWeeklyObj, setTempWeeklyObj] = useState(String(settings.weeklyObjective));

  const [editingTimeKind, setEditingTimeKind] = useState<'dailySummary' | 'streakAlerts' | null>(null);
  const [tempNotifTime, setTempNotifTime] = useState('08:00 AM');
  const [showTimePicker, setShowTimePicker] = useState(false);

  const [rulesModalVisible, setRulesModalVisible] = useState(false);
  const [vaultModalVisible, setVaultModalVisible] = useState(false);
  const [autoBackups, setAutoBackups] = useState<{ name: string; uri: string; date: string }[]>([]);
  const [accessibilityActive, setAccessibilityActive] = useState(false);
  const [dndGranted, setDndGranted] = useState(false);

  const refreshPermissions = useCallback(async () => {
    if (isNoShortsNativeSupported() && !isRunningInExpoGo()) {
      setAccessibilityActive(await isNoShortsAccessibilityActive());
    }
    if (isFocusDndNativeSupported() && !isRunningInExpoGo()) {
      const dnd = await getFocusDndStatus();
      setDndGranted(dnd.granted);
    }
  }, []);

  useEffect(() => {
    listAutoBackups().then(setAutoBackups).catch(() => {});
  }, [habits.length, settings.lastAutoBackupDate]);

  useEffect(() => {
    const timer = setTimeout(() => {
      refreshPermissions();
    }, 0);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshPermissions();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [refreshPermissions]);

  const bestStreak = useMemo(
    () => activeHabits.reduce((max, h) => Math.max(max, h.longestStreak), 0),
    [activeHabits]
  );

  const scheduledTodayCount = useMemo(() => {
    const todayDate = parseLocalDate(effectiveTodayStr);
    return activeHabits.filter((h) =>
      isHabitScheduledOnFrequency(h.frequency, todayDate, h.createdAt)
    ).length;
  }, [activeHabits, effectiveTodayStr]);

  const scheduledWeekCount = useMemo(() => {
    let total = 0;
    for (let i = 0; i < 7; i++) {
      const d = parseLocalDate(addDays(effectiveTodayStr, -i));
      activeHabits.forEach((h) => {
        if (isHabitScheduledOnFrequency(h.frequency, d, h.createdAt)) total++;
      });
    }
    return total;
  }, [activeHabits, effectiveTodayStr]);

  const handleGoBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  const handlePickProfileImage = async () => {
    try {
      const savedUri = await pickProfileImageFromGallery(tempAvatar);
      if (savedUri) setTempAvatar(savedUri);
    } catch (error: any) {
      showToast({
        message: error?.message || 'Unable to select image from gallery.',
        tone: 'danger',
      });
    }
  };

  const handleSaveProfile = () => {
    updateProfile({
      name: tempName.trim(),
      salutation: tempSalutation,
      avatar: tempAvatar.trim() || 'preset:spark',
    });
    setProfileModalVisible(false);
    showToast({ message: 'Profile updated', tone: 'success' });
  };

  const handleSaveGoals = () => {
    const daily = parseInt(tempDailyGoal, 10);
    const weekly = parseInt(tempWeeklyObj, 10);
    updateSettings({
      dailyGoalTarget: !Number.isNaN(daily) && daily >= 0 ? daily : settings.dailyGoalTarget,
      weeklyObjective: !Number.isNaN(weekly) && weekly >= 0 ? weekly : settings.weeklyObjective,
    });
    setGoalsModalVisible(false);
    showToast({ message: 'Targets updated', tone: 'success' });
  };

  const handleToggleTheme = () => {
    const nextTheme =
      settings.theme === 'light' ? 'dark' : settings.theme === 'dark' ? 'system' : 'light';
    updateSettings({ theme: nextTheme });
  };

  const handleCycleCutoff = () => {
    const idx = CUTOFF_HOURS.indexOf(settings.dayCutoffHour);
    const next = CUTOFF_HOURS[(idx + 1) % CUTOFF_HOURS.length];
    updateSettings({ dayCutoffHour: next });
  };

  const handleToggleNotifications = (key: 'reminders' | 'dailySummary' | 'streakAlerts') => {
    updateSettings({
      notifications: {
        ...settings.notifications,
        [key]: !settings.notifications[key],
      },
    });
  };

  const openTimeEditor = (kind: 'dailySummary' | 'streakAlerts') => {
    setEditingTimeKind(kind);
    setTempNotifTime(
      kind === 'dailySummary'
        ? settings.notifications.dailySummaryTime
        : settings.notifications.streakAlertTime
    );
    setShowTimePicker(false);
  };

  const handleSaveNotifTime = async () => {
    if (!editingTimeKind) return;
    await updateSettings({
      notifications: {
        ...settings.notifications,
        ...(editingTimeKind === 'dailySummary'
          ? { dailySummaryTime: tempNotifTime }
          : { streakAlertTime: tempNotifTime }),
      },
    });
    setEditingTimeKind(null);
    showToast({ message: 'Notification schedule updated', tone: 'success' });
  };

  const handleExport = async (format: 'json' | 'csv') => {
    try {
      const res = await exportBackupFile(
        habits,
        settings,
        format,
        rewardClaims,
        focusSessions
      );
      showToast({ message: res.message, tone: res.success ? 'success' : 'warning' });
    } catch (error: any) {
      showToast({ message: error?.message || 'Export failed', tone: 'danger' });
    }
  };

  const handleImportFile = async () => {
    try {
      const parsed = await pickAndParseBackupFile(effectiveTodayStr);
      if (!parsed) return;
      await restoreBackupData(
        parsed.habits,
        parsed.settings,
        parsed.rewardClaims,
        parsed.focusSessions
      );
      showToast({
        message: `Restored ${parsed.habits.length} habits offline`,
        tone: 'success',
      });
    } catch (error: any) {
      showToast({ message: error?.message || 'Invalid backup file', tone: 'danger' });
    }
  };

  const handleRestoreSnapshot = async (uri: string, date: string) => {
    const runRestore = async () => {
      try {
        const parsed = await restoreFromLocalUri(uri, effectiveTodayStr);
        await restoreBackupData(
          parsed.habits,
          parsed.settings,
          parsed.rewardClaims,
          parsed.focusSessions
        );
        showToast({ message: `Restored snapshot from ${date}`, tone: 'success' });
      } catch (error: any) {
        showToast({ message: error?.message || 'Could not read snapshot', tone: 'danger' });
      }
    };

    if (Platform.OS === 'web') {
      await runRestore();
    } else {
      Alert.alert(
        'Restore Local Snapshot',
        `Restore your habits from auto-backup (${date})?`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Restore', onPress: runRestore },
        ]
      );
    }
  };

  const handleResetAll = () => {
    const performReset = async () => {
      await resetAllData();
      showToast({ message: 'All local habits and logs cleared', tone: 'info' });
    };

    if (Platform.OS === 'web') {
      if (confirm('Erase all local habits and history? This cannot be undone.')) {
        performReset();
      }
    } else {
      Alert.alert(
        'Reset All Local Data',
        'This will permanently delete all habits, history, rewards, and notes stored on this device.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Erase Everything', style: 'destructive', onPress: performReset },
        ]
      );
    }
  };

  const renderNavRow = (
    title: string,
    subtitle: string,
    onPress: () => void,
    rightText?: string,
    icon?: keyof typeof Ionicons.glyphMap,
    iconColor?: string
  ) => (
    <TouchableOpacity activeOpacity={0.75} onPress={onPress} style={styles.rowItem}>
      {icon ? (
        <View style={[styles.rowIcon, { backgroundColor: (iconColor || theme.textPrimary) + '14' }]}>
          <Ionicons name={icon} size={17} color={iconColor || theme.textPrimary} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={[Typography.cardTitle, { fontSize: 15, color: theme.textPrimary }]}>
          {title}
        </Text>
        <Text style={[Typography.micro, { color: theme.textSecondary }]} numberOfLines={2}>
          {subtitle}
        </Text>
      </View>
      {rightText ? (
        <Text style={[Typography.micro, { color: theme.textSecondary }]}>{rightText}</Text>
      ) : null}
      <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
    </TouchableOpacity>
  );

  const displayFullName = settings.profile.name.trim()
    ? settings.profile.salutation
      ? `${settings.profile.salutation} ${settings.profile.name.trim()}`
      : settings.profile.name.trim()
    : 'Your Profile';

  return (
    <View style={[styles.container, { backgroundColor: theme.canvas }]}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        {/* Header */}
        <View style={styles.topBar}>
          <TouchableOpacity
            onPress={handleGoBack}
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={[styles.backBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <Ionicons name="chevron-back" size={20} color={theme.textPrimary} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={[Typography.sectionTitle, { color: theme.textPrimary }]}>
              Profile & Settings
            </Text>
            <Text style={[Typography.micro, { color: theme.textSecondary }]}>
              100% on-device ({storageBackend === 'sqlite' ? 'SQLite' : 'Local Store'})
            </Text>
          </View>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: BottomTabInset + Spacing.xl },
          ]}
        >
          {/* 1. Identity & Salutation */}
          <AppCard style={styles.groupCard}>
            <View style={styles.profileRow}>
              <TouchableOpacity
                onPress={() => {
                  setTempName(settings.profile.name);
                  setTempSalutation(settings.profile.salutation || '');
                  setTempAvatar(settings.profile.avatar);
                  setProfileModalVisible(true);
                }}
              >
                <AvatarBadge
                  avatar={settings.profile.avatar}
                  name={settings.profile.name}
                  size={60}
                />
              </TouchableOpacity>

              <View style={{ flex: 1 }}>
                <Text style={[Typography.sectionTitle, { color: theme.textPrimary }]}>
                  {displayFullName}
                </Text>
                <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                  Since {settings.profile.memberSince} · Zero cloud sync
                </Text>
              </View>

              <AppButton
                label="Edit"
                variant="secondary"
                compact
                onPress={() => {
                  setTempName(settings.profile.name);
                  setTempSalutation(settings.profile.salutation || '');
                  setTempAvatar(settings.profile.avatar);
                  setProfileModalVisible(true);
                }}
              />
            </View>

            <View style={styles.quickMetrics}>
              <View style={[styles.quickCol, { backgroundColor: theme.subtle }]}>
                <Text style={[Typography.micro, { color: theme.textSecondary }]}>Active Habits</Text>
                <Text style={[Typography.sectionTitle, Typography.tabular, { color: theme.textPrimary }]}>
                  {activeHabits.length}
                </Text>
              </View>
              <View style={[styles.quickCol, { backgroundColor: theme.subtle }]}>
                <Text style={[Typography.micro, { color: theme.textSecondary }]}>Best Streak</Text>
                <Text style={[Typography.sectionTitle, Typography.tabular, { color: theme.textPrimary }]}>
                  {bestStreak}
                </Text>
              </View>
              <View style={[styles.quickCol, { backgroundColor: theme.subtle }]}>
                <Text style={[Typography.micro, { color: theme.textSecondary }]}>Rewards Ready</Text>
                <Text style={[Typography.sectionTitle, Typography.tabular, { color: theme.reward }]}>
                  {readyRewards.length}
                </Text>
              </View>
            </View>
          </AppCard>

          {/* 2. Targets & Rewards */}
          <Text style={[Typography.meta, styles.sectionLabel, { color: theme.textSecondary }]}>
            Targets & Rewards
          </Text>
          <AppCard padding={0} style={styles.groupedList}>
            {renderNavRow(
              'Daily & Weekly Targets',
              `${settings.dailyGoalTarget > 0 ? `${settings.dailyGoalTarget}/day` : `Auto (${scheduledTodayCount}/day)`} · ${settings.weeklyObjective > 0 ? `${settings.weeklyObjective}/week` : `Auto (${scheduledWeekCount}/week)`}`,
              () => {
                setTempDailyGoal(String(settings.dailyGoalTarget));
                setTempWeeklyObj(String(settings.weeklyObjective));
                setGoalsModalVisible(true);
              },
              undefined,
              'flag-outline',
              theme.primary
            )}
            <View style={[styles.divider, { backgroundColor: theme.border }]} />
            {renderNavRow(
              'Treat Vault & Daily Sweep',
              `${readyRewards.length} ready to claim`,
              () => setVaultModalVisible(true),
              undefined,
              'gift-outline',
              theme.reward
            )}
          </AppCard>

          {/* 3. Notifications & Reminders */}
          <Text style={[Typography.meta, styles.sectionLabel, { color: theme.textSecondary }]}>
            Actionable Notifications
          </Text>
          <AppCard padding={0} style={styles.groupedList}>
            <View style={styles.rowItem}>
              <View style={{ flex: 1 }}>
                <Text style={[Typography.cardTitle, { fontSize: 15, color: theme.textPrimary }]}>
                  Habit reminders
                </Text>
                <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                  Supports Mark Done, Skip Today & Snooze 1h
                </Text>
              </View>
              <Switch
                value={settings.notifications.reminders}
                onValueChange={() => handleToggleNotifications('reminders')}
                trackColor={{ false: theme.border, true: theme.primary }}
              />
            </View>

            <View style={[styles.divider, { backgroundColor: theme.border }]} />
            <View style={styles.rowItem}>
              <TouchableOpacity
                onPress={() => openTimeEditor('dailySummary')}
                style={{ flex: 1 }}
              >
                <Text style={[Typography.cardTitle, { fontSize: 15, color: theme.textPrimary }]}>
                  Morning Briefing
                </Text>
                <Text style={[Typography.micro, { color: theme.focus }]}>
                  {settings.notifications.dailySummaryTime} · Tap to change time
                </Text>
              </TouchableOpacity>
              <Switch
                value={settings.notifications.dailySummary}
                onValueChange={() => handleToggleNotifications('dailySummary')}
                trackColor={{ false: theme.border, true: theme.primary }}
              />
            </View>

            <View style={[styles.divider, { backgroundColor: theme.border }]} />
            <View style={styles.rowItem}>
              <TouchableOpacity
                onPress={() => openTimeEditor('streakAlerts')}
                style={{ flex: 1 }}
              >
                <Text style={[Typography.cardTitle, { fontSize: 15, color: theme.textPrimary }]}>
                  Streak Saver Alert
                </Text>
                <Text style={[Typography.micro, { color: theme.focus }]}>
                  {settings.notifications.streakAlertTime} · Tap to change time
                </Text>
              </TouchableOpacity>
              <Switch
                value={settings.notifications.streakAlerts}
                onValueChange={() => handleToggleNotifications('streakAlerts')}
                trackColor={{ false: theme.border, true: theme.primary }}
              />
            </View>

            {Platform.OS !== 'web' && (
              <>
                <View style={[styles.divider, { backgroundColor: theme.border }]} />
                {renderNavRow(
                  'Check Notification Permission',
                  'Verify Android/iOS notification access',
                  async () => {
                    const ok = await requestNotificationPermissions();
                    showToast({
                      message: ok
                        ? 'Notifications permission is active'
                        : 'Enable notifications in Phone Settings',
                      tone: ok ? 'success' : 'warning',
                    });
                  },
                  undefined,
                  'notifications-outline',
                  theme.focus
                )}
              </>
            )}
          </AppCard>

          {/* 4. Focus & Digital Detox */}
          <Text style={[Typography.meta, styles.sectionLabel, { color: theme.textSecondary }]}>
            Focus & Digital Detox
          </Text>
          <AppCard padding={0} style={styles.groupedList}>
            {renderNavRow(
              'Open Focus & Detox Hub',
              `Accessibility: ${accessibilityActive ? 'Active' : 'Setup needed'} · DND: ${dndGranted ? 'Granted' : 'Optional'}`,
              () => router.navigate('/focus' as any),
              settings.noShortsEnabled ? 'Shield On' : 'Shield Off',
              'shield-checkmark-outline',
              theme.detox
            )}
            <View style={[styles.divider, { backgroundColor: theme.border }]} />
            {renderNavRow(
              'Friction Guard Rules',
              `${settings.interventionRules.filter((r) => r.enabled).length} active rules & check-ins`,
              () => setRulesModalVisible(true),
              undefined,
              'hand-left-outline',
              theme.detox
            )}
          </AppCard>

          {/* 5. Experience & Privacy */}
          <Text style={[Typography.meta, styles.sectionLabel, { color: theme.textSecondary }]}>
            Experience & Privacy
          </Text>
          <AppCard padding={0} style={styles.groupedList}>
            {renderNavRow(
              'Theme',
              settings.theme === 'light'
                ? 'Light mode'
                : settings.theme === 'dark'
                  ? 'Dark mode'
                  : 'System default',
              handleToggleTheme,
              undefined,
              'contrast-outline',
              theme.textPrimary
            )}
            <View style={[styles.divider, { backgroundColor: theme.border }]} />
            {renderNavRow(
              'Night-Owl Day Cutoff',
              settings.dayCutoffHour === 0
                ? 'Midnight (12:00 AM)'
                : `Logs before ${settings.dayCutoffHour}:00 AM count toward yesterday`,
              handleCycleCutoff,
              undefined,
              'moon-outline',
              theme.focus
            )}
            <View style={[styles.divider, { backgroundColor: theme.border }]} />
            <View style={styles.rowItem}>
              <View style={{ flex: 1 }}>
                <Text style={[Typography.cardTitle, { fontSize: 15, color: theme.textPrimary }]}>
                  Haptic Feedback
                </Text>
                <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                  Tactile vibration on completions & rewards
                </Text>
              </View>
              <Switch
                value={settings.hapticsEnabled}
                onValueChange={(hapticsEnabled) => updateSettings({ hapticsEnabled })}
                trackColor={{ false: theme.border, true: theme.primary }}
              />
            </View>
            {Platform.OS !== 'web' && (
              <>
                <View style={[styles.divider, { backgroundColor: theme.border }]} />
                <View style={styles.rowItem}>
                  <View style={{ flex: 1 }}>
                    <Text style={[Typography.cardTitle, { fontSize: 15, color: theme.textPrimary }]}>
                      Biometric / Device Lock
                    </Text>
                    <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                      Require Face ID / Fingerprint on launch
                    </Text>
                  </View>
                  <Switch
                    value={settings.biometricLockEnabled}
                    onValueChange={(biometricLockEnabled) =>
                      updateSettings({ biometricLockEnabled })
                    }
                    trackColor={{ false: theme.border, true: theme.primary }}
                  />
                </View>
              </>
            )}
          </AppCard>

          {/* 6. Offline Data & Backups */}
          <Text style={[Typography.meta, styles.sectionLabel, { color: theme.textSecondary }]}>
            Offline Data & Backups
          </Text>
          <AppCard padding={0} style={styles.groupedList}>
            {renderNavRow(
              'Export Full Backup (JSON)',
              'Saves habits, logs, rewards, focus sessions & settings',
              () => handleExport('json'),
              undefined,
              'download-outline',
              theme.primary
            )}
            <View style={[styles.divider, { backgroundColor: theme.border }]} />
            {renderNavRow(
              'Export Spreadsheet (CSV)',
              'Open completion history in Excel or Sheets',
              () => handleExport('csv'),
              undefined,
              'document-text-outline',
              theme.focus
            )}
            <View style={[styles.divider, { backgroundColor: theme.border }]} />
            {renderNavRow(
              'Restore from Backup File',
              'Supports schema v2 & v3 Bitracker .json files',
              handleImportFile,
              undefined,
              'push-outline',
              theme.textPrimary
            )}

            {autoBackups.length > 0 && (
              <>
                <View style={[styles.divider, { backgroundColor: theme.border }]} />
                <View style={styles.snapshotsBox}>
                  <Text style={[Typography.cardTitle, { fontSize: 15, color: theme.textPrimary }]}>
                    Daily Local Snapshots
                  </Text>
                  <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                    Automatic 7-day rolling snapshots on this device
                  </Text>
                  <View style={styles.snapshotChips}>
                    {autoBackups.slice(0, 4).map((snap) => (
                      <TouchableOpacity
                        key={snap.name}
                        onPress={() => handleRestoreSnapshot(snap.uri, snap.date)}
                        style={[styles.snapChip, { backgroundColor: theme.subtle }]}
                      >
                        <Text style={[Typography.micro, Typography.tabular, { color: theme.textPrimary }]}>
                          {snap.date}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              </>
            )}
          </AppCard>

          {/* Danger Zone */}
          <AppCard
            style={[
              styles.dangerCard,
              { backgroundColor: theme.dangerSoft, borderColor: theme.danger + '33' },
            ]}
          >
            <StatusPill label="Danger Zone" tone="danger" style={{ alignSelf: 'flex-start' }} />
            <Text style={[Typography.meta, { color: theme.textSecondary }]}>
              Permanently erases all local habits, history, rewards, and settings from this device.
            </Text>
            <AppButton
              label="Reset All Local Data"
              variant="destructive"
              onPress={handleResetAll}
            />
          </AppCard>
        </ScrollView>
      </SafeAreaView>

      {/* Edit Profile & Salutation Bottom Sheet */}
      <AppBottomSheet
        visible={profileModalVisible}
        onClose={() => setProfileModalVisible(false)}
        title="Identity & Salutation"
        subtitle="Used locally for greetings & personal Friction Guard reminders"
        footer={
          <AppButton label="Save Profile" variant="primary" onPress={handleSaveProfile} />
        }
      >
        <View style={{ gap: Spacing.base }}>
          <View style={styles.avatarRow}>
            <AvatarBadge avatar={tempAvatar} name={tempName || 'You'} size={68} />
            <View style={{ flex: 1, gap: Spacing.xs }}>
              <AppButton
                label="Choose from Gallery"
                variant="secondary"
                compact
                icon={<Ionicons name="images-outline" size={16} color={theme.textPrimary} />}
                onPress={handlePickProfileImage}
              />
              {!tempAvatar.startsWith('preset:') && (
                <TouchableOpacity onPress={() => setTempAvatar('preset:spark')}>
                  <Text style={[Typography.micro, { color: theme.detox }]}>
                    Use offline preset instead
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          <AppInput
            label="Display Name"
            placeholder="Your name"
            value={tempName}
            onChangeText={setTempName}
          />

          <View style={{ gap: Spacing.xs }}>
            <Text style={[Typography.meta, { color: theme.textPrimary }]}>
              Preferred Salutation (optional)
            </Text>
            <View style={styles.salutationRow}>
              {SALUTATIONS.map((item) => {
                const active = tempSalutation === item.id;
                return (
                  <TouchableOpacity
                    key={item.label}
                    onPress={() => setTempSalutation(item.id)}
                    style={[
                      styles.salChip,
                      {
                        backgroundColor: active ? theme.textPrimary : theme.subtle,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        Typography.meta,
                        { color: active ? theme.canvas : theme.textSecondary },
                      ]}
                    >
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={{ gap: Spacing.xs }}>
            <Text style={[Typography.meta, { color: theme.textPrimary }]}>Offline Avatar</Text>
            <View style={styles.avatarPresets}>
              {LOCAL_AVATAR_PRESETS.map((preset) => {
                const selected = tempAvatar === preset.id;
                return (
                  <TouchableOpacity
                    key={preset.id}
                    onPress={() => setTempAvatar(preset.id)}
                    style={[
                      styles.avatarChoice,
                      selected && { borderColor: preset.bgColor, borderWidth: 2 },
                    ]}
                  >
                    <AvatarBadge avatar={preset.id} size={42} />
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </AppBottomSheet>

      {/* Targets Sheet */}
      <AppBottomSheet
        visible={goalsModalVisible}
        onClose={() => setGoalsModalVisible(false)}
        title="Daily & Weekly Targets"
        subtitle="Displayed on Today and Stats (0 = auto-match scheduled habits)"
        footer={
          <AppButton label="Save Targets" variant="primary" onPress={handleSaveGoals} />
        }
      >
        <View style={{ gap: Spacing.base }}>
          <AppInput
            label="Daily Goal (habits/day)"
            keyboardType="number-pad"
            value={tempDailyGoal}
            onChangeText={setTempDailyGoal}
          />
          <AppInput
            label="Weekly Objective (completions/week)"
            keyboardType="number-pad"
            value={tempWeeklyObj}
            onChangeText={setTempWeeklyObj}
          />
        </View>
      </AppBottomSheet>

      {/* Editable Morning / Streak Alert Time Sheet */}
      <AppBottomSheet
        visible={Boolean(editingTimeKind)}
        onClose={() => setEditingTimeKind(null)}
        title={
          editingTimeKind === 'dailySummary'
            ? 'Morning Briefing Time'
            : 'Streak Saver Alert Time'
        }
        footer={
          <AppButton label="Save Time" variant="primary" onPress={handleSaveNotifTime} />
        }
      >
        <View style={{ gap: Spacing.base }}>
          <View style={styles.timeRow}>
            <AppInput
              label="Time (e.g. 08:00 AM)"
              value={tempNotifTime}
              onChangeText={setTempNotifTime}
              containerStyle={{ flex: 1 }}
            />
            {DateTimePicker && (
              <AppButton
                label="Pick"
                variant="secondary"
                compact
                onPress={() => setShowTimePicker((v) => !v)}
              />
            )}
          </View>
          {showTimePicker && DateTimePicker && (() => {
            const { hour, minute } = parseReminderTime(tempNotifTime);
            const dt = new Date();
            dt.setHours(hour, minute, 0, 0);
            return (
              <DateTimePicker
                value={dt}
                mode="time"
                is24Hour={false}
                onChange={(_e: any, selected?: Date) => {
                  if (Platform.OS === 'android') setShowTimePicker(false);
                  if (selected) {
                    setTempNotifTime(
                      formatReminderTime(selected.getHours(), selected.getMinutes())
                    );
                  }
                }}
              />
            );
          })()}
        </View>
      </AppBottomSheet>

      <GuardrailRulesModal
        visible={rulesModalVisible}
        onClose={() => setRulesModalVisible(false)}
      />

      <RewardVaultModal
        visible={vaultModalVisible}
        onClose={() => setVaultModalVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
    gap: Spacing.md,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.base,
  },
  groupCard: {
    gap: Spacing.base,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  quickMetrics: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  quickCol: {
    flex: 1,
    borderRadius: Radius.md,
    padding: Spacing.md,
    alignItems: 'center',
    gap: 2,
  },
  sectionLabel: {
    marginTop: Spacing.xs,
    marginBottom: -Spacing.sm,
    paddingHorizontal: 4,
  },
  groupedList: {
    overflow: 'hidden',
  },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md + 2,
    gap: Spacing.md,
    minHeight: 60,
  },
  rowIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: {
    height: 1,
    marginLeft: Spacing.base,
  },
  snapshotsBox: {
    padding: Spacing.base,
    gap: Spacing.xs,
  },
  snapshotChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  snapChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderRadius: Radius.sm,
  },
  dangerCard: {
    gap: Spacing.md,
    marginTop: Spacing.xs,
  },
  avatarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.base,
  },
  salutationRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  salChip: {
    flex: 1,
    paddingVertical: Spacing.sm + 2,
    borderRadius: Radius.md,
    alignItems: 'center',
  },
  avatarPresets: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  avatarChoice: {
    padding: 3,
    borderRadius: 999,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
});
