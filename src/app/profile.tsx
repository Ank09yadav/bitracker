import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { AvatarBadge } from '@/components/avatar-badge';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { LOCAL_AVATAR_PRESETS } from '@/constants/presets';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useHabits } from '@/context/habits-context';
import { useActiveColorScheme, useTheme } from '@/hooks/use-theme';
import {
  exportBackupFile,
  listAutoBackups,
  pickAndParseBackupFile,
  restoreFromLocalUri,
} from '@/services/backup';

const CUTOFF_HOURS = [0, 1, 2, 3, 4];

export default function ProfileScreen() {
  const {
    settings,
    updateSettings,
    updateProfile,
    activeHabits,
    habits,
    effectiveTodayStr,
    storageBackend,
    restoreBackupData,
    resetAllData,
  } = useHabits();
  const theme = useTheme();
  const scheme = useActiveColorScheme();

  const [profileModalVisible, setProfileModalVisible] = useState(false);
  const [tempName, setTempName] = useState(settings.profile.name);
  const [tempAvatar, setTempAvatar] = useState(settings.profile.avatar);

  const [goalsModalVisible, setGoalsModalVisible] = useState(false);
  const [tempDailyGoal, setTempDailyGoal] = useState(String(settings.dailyGoalTarget));
  const [tempWeeklyObj, setTempWeeklyObj] = useState(String(settings.weeklyObjective));

  const [autoBackups, setAutoBackups] = useState<{ name: string; uri: string; date: string }[]>([]);

  useEffect(() => {
    listAutoBackups().then(setAutoBackups).catch(() => {});
  }, [habits.length, settings.lastAutoBackupDate]);

  const bestStreak = useMemo(
    () => activeHabits.reduce((max, h) => Math.max(max, h.longestStreak), 0),
    [activeHabits]
  );

  const handleSaveProfile = () => {
    updateProfile({
      name: tempName.trim() || 'Focus Builder',
      avatar: tempAvatar.trim() || 'preset:spark',
    });
    setProfileModalVisible(false);
  };

  const handleSaveGoals = () => {
    const daily = parseInt(tempDailyGoal, 10);
    const weekly = parseInt(tempWeeklyObj, 10);
    updateSettings({
      dailyGoalTarget: !Number.isNaN(daily) && daily > 0 ? daily : settings.dailyGoalTarget,
      weeklyObjective: !Number.isNaN(weekly) && weekly > 0 ? weekly : settings.weeklyObjective,
    });
    setGoalsModalVisible(false);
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

  const notifyMessage = (title: string, msg: string) => {
    if (Platform.OS === 'web') {
      alert(`${title}: ${msg}`);
    } else {
      Alert.alert(title, msg);
    }
  };

  const handleExport = async (format: 'json' | 'csv') => {
    try {
      const res = await exportBackupFile(habits, settings, format);
      notifyMessage(res.success ? 'Export Complete' : 'Export Info', res.message);
    } catch (error: any) {
      notifyMessage('Export Failed', error?.message || 'Unable to export data.');
    }
  };

  const handleImportFile = async () => {
    try {
      const parsed = await pickAndParseBackupFile(effectiveTodayStr);
      if (!parsed) return;
      await restoreBackupData(parsed.habits, parsed.settings);
      notifyMessage('Backup Restored', `Restored ${parsed.habits.length} habits offline.`);
    } catch (error: any) {
      notifyMessage('Restore Failed', error?.message || 'Invalid backup file.');
    }
  };

  const handleRestoreSnapshot = async (uri: string, date: string) => {
    const runRestore = async () => {
      try {
        const parsed = await restoreFromLocalUri(uri, effectiveTodayStr);
        await restoreBackupData(parsed.habits, parsed.settings);
        notifyMessage('Snapshot Restored', `Restored snapshot from ${date}.`);
      } catch (error: any) {
        notifyMessage('Restore Failed', error?.message || 'Could not read snapshot.');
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
      notifyMessage('Data Cleared', 'All local habits and logs have been erased.');
    };

    if (Platform.OS === 'web') {
      if (confirm('Erase all local habits and history? This cannot be undone.')) {
        performReset();
      }
    } else {
      Alert.alert(
        'Reset All Local Data',
        'This will permanently delete all habits, history, and notes stored on this device.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Erase Everything', style: 'destructive', onPress: performReset },
        ]
      );
    }
  };

  const rowBg = scheme === 'dark' ? '#1c1d20' : '#f8f9fa';

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {/* Profile Card */}
          <ThemedView type="backgroundElement" style={styles.profileCard}>
            <View style={styles.profileMainRow}>
              <TouchableOpacity
                onPress={() => {
                  setTempName(settings.profile.name);
                  setTempAvatar(settings.profile.avatar);
                  setProfileModalVisible(true);
                }}
              >
                <AvatarBadge
                  avatar={settings.profile.avatar}
                  name={settings.profile.name}
                  size={64}
                />
              </TouchableOpacity>

              <View style={styles.profileMeta}>
                <View style={styles.nameHeaderRow}>
                  <ThemedText style={styles.profileName}>{settings.profile.name}</ThemedText>
                  <TouchableOpacity
                    onPress={() => {
                      setTempName(settings.profile.name);
                      setTempAvatar(settings.profile.avatar);
                      setProfileModalVisible(true);
                    }}
                  >
                    <Ionicons name="create-outline" color={theme.text} size={20} />
                  </TouchableOpacity>
                </View>
                <ThemedText themeColor="textSecondary" style={styles.memberSince}>
                  100% On-Device ({storageBackend === 'sqlite' ? 'SQLite' : 'Local Store'}) • Since {settings.profile.memberSince}
                </ThemedText>
              </View>
            </View>

            <View style={styles.quickStatsGrid}>
              <ThemedView type="backgroundSelected" style={styles.quickStatCol}>
                <ThemedText themeColor="textSecondary" style={styles.quickStatLabel}>
                  ACTIVE HABITS
                </ThemedText>
                <ThemedText style={styles.quickStatValue}>{activeHabits.length}</ThemedText>
              </ThemedView>

              <ThemedView type="backgroundSelected" style={styles.quickStatCol}>
                <ThemedText themeColor="textSecondary" style={styles.quickStatLabel}>
                  ALL-TIME BEST
                </ThemedText>
                <ThemedText style={styles.quickStatValue}>{bestStreak}</ThemedText>
              </ThemedView>
            </View>
          </ThemedView>

          {/* Goals */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="flag-outline" color={theme.text} size={17} />
              <View style={{ marginLeft: Spacing.two }}>
                <ThemedText style={styles.sectionTitle}>Targets</ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.sectionSubTitle}>
                  Personal daily & weekly goals
                </ThemedText>
              </View>
            </View>

            <TouchableOpacity
              onPress={() => {
                setTempDailyGoal(String(settings.dailyGoalTarget));
                setTempWeeklyObj(String(settings.weeklyObjective));
                setGoalsModalVisible(true);
              }}
              style={[styles.optionRow, { backgroundColor: rowBg }]}
            >
              <View style={styles.optionInfo}>
                <ThemedText style={styles.optionLabel}>Daily & weekly targets</ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.optionSubLabel}>
                  {settings.dailyGoalTarget}/day • {settings.weeklyObjective}/week
                </ThemedText>
              </View>
              <Ionicons name="chevron-forward" color={theme.textSecondary} size={16} />
            </TouchableOpacity>
          </View>

          {/* Notifications */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="notifications-outline" color={theme.text} size={17} />
              <View style={{ marginLeft: Spacing.two }}>
                <ThemedText style={styles.sectionTitle}>Actionable Notifications</ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.sectionSubTitle}>
                  Mark Done, Skip, or Snooze from lock screen
                </ThemedText>
              </View>
            </View>

            <View style={[styles.optionRow, { backgroundColor: rowBg }]}>
              <View style={styles.optionInfo}>
                <ThemedText style={styles.optionLabel}>Habit reminders</ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.optionSubLabel}>
                  Per-habit local scheduled alerts
                </ThemedText>
              </View>
              <Switch
                value={settings.notifications.reminders}
                onValueChange={() => handleToggleNotifications('reminders')}
                trackColor={{ false: '#cbd5e1', true: '#10b981' }}
              />
            </View>

            <View style={[styles.optionRow, { backgroundColor: rowBg }]}>
              <View style={styles.optionInfo}>
                <ThemedText style={styles.optionLabel}>Morning briefing</ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.optionSubLabel}>
                  Daily count at {settings.notifications.dailySummaryTime}
                </ThemedText>
              </View>
              <Switch
                value={settings.notifications.dailySummary}
                onValueChange={() => handleToggleNotifications('dailySummary')}
                trackColor={{ false: '#cbd5e1', true: '#10b981' }}
              />
            </View>

            <View style={[styles.optionRow, { backgroundColor: rowBg }]}>
              <View style={styles.optionInfo}>
                <ThemedText style={styles.optionLabel}>Streak saver alert</ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.optionSubLabel}>
                  Evening nudge at {settings.notifications.streakAlertTime} if incomplete
                </ThemedText>
              </View>
              <Switch
                value={settings.notifications.streakAlerts}
                onValueChange={() => handleToggleNotifications('streakAlerts')}
                trackColor={{ false: '#cbd5e1', true: '#10b981' }}
              />
            </View>
          </View>

          {/* Productivity & Privacy */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="options-outline" color={theme.text} size={17} />
              <View style={{ marginLeft: Spacing.two }}>
                <ThemedText style={styles.sectionTitle}>Experience & Privacy</ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.sectionSubTitle}>
                  Tailored for night owls & device privacy
                </ThemedText>
              </View>
            </View>

            <TouchableOpacity
              onPress={handleToggleTheme}
              style={[styles.optionRow, { backgroundColor: rowBg }]}
            >
              <View style={styles.optionInfo}>
                <ThemedText style={styles.optionLabel}>Theme</ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.optionSubLabel}>
                  {settings.theme === 'light'
                    ? 'Light mode'
                    : settings.theme === 'dark'
                      ? 'Dark mode'
                      : 'System default'}
                </ThemedText>
              </View>
              <Ionicons name="chevron-forward" color={theme.textSecondary} size={16} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleCycleCutoff}
              style={[styles.optionRow, { backgroundColor: rowBg }]}
            >
              <View style={styles.optionInfo}>
                <ThemedText style={styles.optionLabel}>Night-Owl Day Cutoff</ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.optionSubLabel}>
                  {settings.dayCutoffHour === 0
                    ? 'Midnight (12:00 AM)'
                    : `Logs before ${settings.dayCutoffHour}:00 AM count toward yesterday`}
                </ThemedText>
              </View>
              <Ionicons name="chevron-forward" color={theme.textSecondary} size={16} />
            </TouchableOpacity>

            <View style={[styles.optionRow, { backgroundColor: rowBg }]}>
              <View style={styles.optionInfo}>
                <ThemedText style={styles.optionLabel}>Haptic Feedback</ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.optionSubLabel}>
                  Tactile vibration on completions
                </ThemedText>
              </View>
              <Switch
                value={settings.hapticsEnabled}
                onValueChange={(v) => updateSettings({ hapticsEnabled: v })}
                trackColor={{ false: '#cbd5e1', true: '#10b981' }}
              />
            </View>

            {Platform.OS !== 'web' && (
              <View style={[styles.optionRow, { backgroundColor: rowBg }]}>
                <View style={styles.optionInfo}>
                  <ThemedText style={styles.optionLabel}>Biometric / Device Lock</ThemedText>
                  <ThemedText themeColor="textSecondary" style={styles.optionSubLabel}>
                    Require Face ID / Fingerprint on open
                  </ThemedText>
                </View>
                <Switch
                  value={settings.biometricLockEnabled}
                  onValueChange={(v) => updateSettings({ biometricLockEnabled: v })}
                  trackColor={{ false: '#cbd5e1', true: '#10b981' }}
                />
              </View>
            )}
          </View>

          {/* Local Backup & Portability */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="shield-checkmark-outline" color={theme.text} size={17} />
              <View style={{ marginLeft: Spacing.two }}>
                <ThemedText style={styles.sectionTitle}>Offline Backup & Data</ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.sectionSubTitle}>
                  Zero cloud servers — you own your files
                </ThemedText>
              </View>
            </View>

            <TouchableOpacity
              onPress={() => handleExport('json')}
              style={[styles.optionRow, { backgroundColor: rowBg }]}
            >
              <View style={styles.optionInfo}>
                <ThemedText style={styles.optionLabel}>Export Full Backup (JSON)</ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.optionSubLabel}>
                  Save all habits, logs, notes & settings
                </ThemedText>
              </View>
              <Ionicons name="download-outline" color="#10b981" size={18} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => handleExport('csv')}
              style={[styles.optionRow, { backgroundColor: rowBg }]}
            >
              <View style={styles.optionInfo}>
                <ThemedText style={styles.optionLabel}>Export Spreadsheet (CSV)</ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.optionSubLabel}>
                  Open completion logs in Excel / Sheets
                </ThemedText>
              </View>
              <Ionicons name="document-text-outline" color="#0ea5e9" size={18} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleImportFile}
              style={[styles.optionRow, { backgroundColor: rowBg }]}
            >
              <View style={styles.optionInfo}>
                <ThemedText style={styles.optionLabel}>Restore from Backup File</ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.optionSubLabel}>
                  Pick a saved bitracker .json backup
                </ThemedText>
              </View>
              <Ionicons name="push-outline" color={theme.text} size={18} />
            </TouchableOpacity>

            {autoBackups.length > 0 && (
              <View style={[styles.autoBackupCard, { backgroundColor: rowBg }]}>
                <ThemedText style={styles.optionLabel}>Daily Local Snapshots</ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.optionSubLabel}>
                  Tap a snapshot to restore automatically
                </ThemedText>
                <View style={styles.snapshotChipsRow}>
                  {autoBackups.slice(0, 4).map((snap) => (
                    <TouchableOpacity
                      key={snap.name}
                      onPress={() => handleRestoreSnapshot(snap.uri, snap.date)}
                      style={[
                        styles.snapshotChip,
                        { backgroundColor: theme.backgroundSelected },
                      ]}
                    >
                      <ThemedText style={styles.snapshotChipText}>{snap.date}</ThemedText>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            <TouchableOpacity
              onPress={handleResetAll}
              style={[
                styles.optionRow,
                styles.dangerRow,
                { backgroundColor: scheme === 'dark' ? 'rgba(239,68,68,0.08)' : '#fff5f5' },
              ]}
            >
              <View style={styles.optionInfo}>
                <ThemedText style={[styles.optionLabel, { color: '#ef4444' }]}>
                  Reset All Local Data
                </ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.optionSubLabel}>
                  Erase all habits and start fresh
                </ThemedText>
              </View>
              <Ionicons name="trash-outline" color="#ef4444" size={18} />
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>

      {/* Edit Profile Modal */}
      <Modal
        visible={profileModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setProfileModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <ThemedView type="background" style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <ThemedText style={styles.modalTitle}>Edit Local Profile</ThemedText>
              <TouchableOpacity onPress={() => setProfileModalVisible(false)}>
                <Ionicons name="close-circle" color={theme.textSecondary} size={24} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              <View style={styles.modalInputWrapper}>
                <ThemedText style={styles.modalInputLabel}>Display Name</ThemedText>
                <TextInput
                  style={[
                    styles.modalTextInput,
                    { color: theme.text, borderColor: theme.backgroundSelected },
                  ]}
                  value={tempName}
                  onChangeText={setTempName}
                />
              </View>

              <View style={styles.modalInputWrapper}>
                <ThemedText style={styles.modalInputLabel}>Offline Avatar</ThemedText>
                <View style={styles.avatarGrid}>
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

              <TouchableOpacity
                style={[styles.saveBtn, { backgroundColor: theme.text }]}
                onPress={handleSaveProfile}
              >
                <ThemedText style={[styles.saveBtnText, { color: theme.background }]}>
                  Save Profile
                </ThemedText>
              </TouchableOpacity>
            </View>
          </ThemedView>
        </View>
      </Modal>

      {/* Edit Goals Modal */}
      <Modal
        visible={goalsModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setGoalsModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <ThemedView type="background" style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <ThemedText style={styles.modalTitle}>Edit Targets</ThemedText>
              <TouchableOpacity onPress={() => setGoalsModalVisible(false)}>
                <Ionicons name="close-circle" color={theme.textSecondary} size={24} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              <View style={styles.modalInputWrapper}>
                <ThemedText style={styles.modalInputLabel}>Daily Goal (habits/day)</ThemedText>
                <TextInput
                  style={[
                    styles.modalTextInput,
                    { color: theme.text, borderColor: theme.backgroundSelected },
                  ]}
                  keyboardType="number-pad"
                  value={tempDailyGoal}
                  onChangeText={setTempDailyGoal}
                />
              </View>

              <View style={styles.modalInputWrapper}>
                <ThemedText style={styles.modalInputLabel}>
                  Weekly Objective (completions/week)
                </ThemedText>
                <TextInput
                  style={[
                    styles.modalTextInput,
                    { color: theme.text, borderColor: theme.backgroundSelected },
                  ]}
                  keyboardType="number-pad"
                  value={tempWeeklyObj}
                  onChangeText={setTempWeeklyObj}
                />
              </View>

              <TouchableOpacity
                style={[styles.saveBtn, { backgroundColor: theme.text }]}
                onPress={handleSaveGoals}
              >
                <ThemedText style={[styles.saveBtnText, { color: theme.background }]}>
                  Save Targets
                </ThemedText>
              </TouchableOpacity>
            </View>
          </ThemedView>
        </View>
      </Modal>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1 },
  scrollContent: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.six,
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    width: '100%',
  },
  profileCard: { borderRadius: 28, padding: Spacing.four, marginBottom: Spacing.four },
  profileMainRow: { flexDirection: 'row', alignItems: 'center' },
  profileMeta: { marginLeft: Spacing.three + 2, flex: 1 },
  nameHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  profileName: { fontSize: 20, fontWeight: '800' },
  memberSince: { fontSize: 11, marginTop: 3, fontWeight: '600' },
  quickStatsGrid: { flexDirection: 'row', gap: Spacing.three, marginTop: Spacing.four },
  quickStatCol: { flex: 1, paddingVertical: Spacing.three, paddingHorizontal: Spacing.four, borderRadius: 16, alignItems: 'center' },
  quickStatLabel: { fontSize: 9, fontWeight: '700', letterSpacing: 0.5, marginBottom: 2 },
  quickStatValue: { fontSize: 18, fontWeight: '800' },
  section: { marginBottom: Spacing.four, gap: Spacing.two },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.one },
  sectionTitle: { fontSize: 14, fontWeight: '800' },
  sectionSubTitle: { fontSize: 11, marginTop: 1, fontWeight: '500' },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.three,
    borderRadius: 18,
    justifyContent: 'space-between',
  },
  optionInfo: { flex: 1, paddingRight: Spacing.two },
  optionLabel: { fontSize: 14, fontWeight: '700' },
  optionSubLabel: { fontSize: 11, marginTop: 2, fontWeight: '500' },
  autoBackupCard: { padding: Spacing.three, borderRadius: 18, gap: Spacing.two },
  snapshotChipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.one + 2 },
  snapshotChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  snapshotChipText: { fontSize: 11, fontWeight: '700' },
  dangerRow: { borderWidth: 1, borderColor: 'rgba(239, 68, 68, 0.25)' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: Spacing.four, paddingBottom: Spacing.five },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.four },
  modalTitle: { fontSize: 18, fontWeight: '800' },
  modalBody: { gap: Spacing.three },
  modalInputWrapper: { gap: Spacing.one },
  modalInputLabel: { fontSize: 12, fontWeight: '700', color: '#64748b' },
  modalTextInput: { height: 48, borderWidth: 1.5, borderRadius: 14, paddingHorizontal: Spacing.three, fontSize: 14, fontWeight: '600' },
  avatarGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, marginTop: 4 },
  avatarChoice: { padding: 4, borderRadius: 26, borderWidth: 2, borderColor: 'transparent' },
  saveBtn: { height: 50, borderRadius: 16, justifyContent: 'center', alignItems: 'center', marginTop: Spacing.two },
  saveBtnText: { fontSize: 15, fontWeight: '700' },
});
