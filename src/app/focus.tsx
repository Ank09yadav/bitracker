import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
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
import { Ionicons } from '@expo/vector-icons';

import { FocusTimerModal } from '@/components/focus-timer-modal';
import { GuardrailRulesModal } from '@/components/guardrail-rules-modal';
import { InterventionSheet } from '@/components/intervention-sheet';
import { AppBottomSheet } from '@/components/ui/app-bottom-sheet';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppHeader } from '@/components/ui/app-header';
import { AppInput } from '@/components/ui/app-input';
import { PermissionStatusBanner } from '@/components/ui/permission-status-banner';
import { StatusPill } from '@/components/ui/status-pill';
import { useToast } from '@/components/ui/toast-banner';
import {
  BottomTabInset,
  MaxContentWidth,
  Radius,
  Spacing,
  Typography,
} from '@/constants/theme';
import { useHabits, type InterventionRule } from '@/context/habits-context';
import { useTheme } from '@/hooks/use-theme';
import {
  getFocusDndStatus,
  isFocusDndNativeSupported,
  openFocusDndSettings,
} from '@/services/focus-dnd';
import {
  getNoShortsState,
  isNoShortsAccessibilityActive,
  isNoShortsNativeSupported,
  openNoShortsAccessibilitySettings,
} from '@/services/no-shorts';
import { scheduleInterventionFollowUp } from '@/services/notifications';

const PRESETS = [15, 25, 45, 60];

export default function FocusHubScreen() {
  const theme = useTheme();
  const { showToast } = useToast();
  const {
    settings,
    focusSessions,
    effectiveTodayStr,
    updateSettings,
    updateHabitProgress,
    getActiveRuleForTrigger,
    recordInterventionTrigger,
  } = useHabits();

  const [focusModalVisible, setFocusModalVisible] = useState(false);
  const [autoStartFocus, setAutoStartFocus] = useState(false);
  const [rulesModalVisible, setRulesModalVisible] = useState(false);
  const [allowanceModalVisible, setAllowanceModalVisible] = useState(false);
  const [allowanceInput, setAllowanceInput] = useState('10');
  const [restrictedHelpVisible, setRestrictedHelpVisible] = useState(false);

  const [accessibilityActive, setAccessibilityActive] = useState(false);
  const [shortsBlockedCount, setShortsBlockedCount] = useState(0);
  const [dndGranted, setDndGranted] = useState(false);

  const [pendingIntervention, setPendingIntervention] = useState<{
    rule: InterventionRule;
    intent: 'turn_off' | 'allowance';
  } | null>(null);

  const nativeNoShorts = isNoShortsNativeSupported() && !isRunningInExpoGo();
  const nativeDnd = isFocusDndNativeSupported() && !isRunningInExpoGo();

  const settingsRef = React.useRef(settings);
  const updateSettingsRef = React.useRef(updateSettings);
  useEffect(() => {
    settingsRef.current = settings;
    updateSettingsRef.current = updateSettings;
  }, [settings, updateSettings]);

  const refreshDeviceStatuses = useCallback(async () => {
    const cur = settingsRef.current;
    if (nativeNoShorts) {
      const st = await getNoShortsState();
      if (st) {
        setAccessibilityActive(st.serviceEnabled);
        setShortsBlockedCount(st.blockedCount);
        if (
          st.enabled !== cur.noShortsEnabled ||
          st.allowanceLimit !== cur.shortsAllowanceLimit ||
          st.watchedCount !== cur.shortsWatchedCount
        ) {
          await updateSettingsRef.current({
            noShortsEnabled: st.enabled,
            shortsAllowanceLimit: st.allowanceLimit,
            shortsWatchedCount: st.watchedCount,
          });
        }
      } else {
        setAccessibilityActive(await isNoShortsAccessibilityActive());
      }
    }

    if (nativeDnd) {
      const dnd = await getFocusDndStatus();
      setDndGranted(dnd.granted);
    }
  }, [nativeNoShorts, nativeDnd]);

  useEffect(() => {
    const timer = setTimeout(() => {
      refreshDeviceStatuses();
    }, 0);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshDeviceStatuses();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [refreshDeviceStatuses]);

  const todayFocusMinutes = useMemo(() => {
    const todayPrefix = effectiveTodayStr;
    return focusSessions
      .filter((s) => s.endedAt.slice(0, 10) === todayPrefix)
      .reduce((acc, s) => acc + s.durationMinutes, 0);
  }, [focusSessions, effectiveTodayStr]);

  const activeGuardCount = useMemo(
    () => settings.interventionRules.filter((r) => r.enabled).length,
    [settings.interventionRules]
  );

  const handleToggleNoShorts = async (nextVal: boolean) => {
    if (!nextVal && settings.noShortsEnabled) {
      const rule = getActiveRuleForTrigger('no_shorts_off');
      if (rule) {
        setPendingIntervention({ rule, intent: 'turn_off' });
        return;
      }
      setAllowanceInput(
        settings.shortsAllowanceLimit > 0 ? String(settings.shortsAllowanceLimit) : '10'
      );
      setAllowanceModalVisible(true);
      return;
    }

    await updateSettings({
      noShortsEnabled: true,
      shortsAllowanceLimit: 0,
      shortsWatchedCount: 0,
    });
    showToast({ message: 'Strict Shorts & Reels Shield enabled', tone: 'success' });
  };

  const handleRequestAllowance = () => {
    const rule = getActiveRuleForTrigger('allowance_request');
    if (rule) {
      setPendingIntervention({ rule, intent: 'allowance' });
      return;
    }
    setAllowanceInput(
      settings.shortsAllowanceLimit > 0 ? String(settings.shortsAllowanceLimit) : '10'
    );
    setAllowanceModalVisible(true);
  };

  const handleConfirmAllowance = async () => {
    const parsed = parseInt(allowanceInput, 10);
    const limit = !Number.isNaN(parsed) && parsed > 0 ? Math.min(200, parsed) : 10;
    await updateSettings({
      noShortsEnabled: true,
      shortsAllowanceLimit: limit,
      shortsWatchedCount: 0,
    });
    setAllowanceModalVisible(false);
    showToast({
      message: `Allowance set to ${limit} Shorts — blocking re-arms automatically`,
      tone: 'warning',
    });
  };

  const handleTurnOffCompletely = async () => {
    await updateSettings({
      noShortsEnabled: false,
      shortsAllowanceLimit: 0,
      shortsWatchedCount: 0,
    });
    setAllowanceModalVisible(false);
    showToast({ message: 'No Shorts & Reels turned off', tone: 'info' });
  };

  const shieldStateInfo = useMemo(() => {
    if (settings.noShortsEnabled && settings.shortsAllowanceLimit > 0) {
      return {
        label: `Allowance · ${settings.shortsWatchedCount}/${settings.shortsAllowanceLimit}`,
        tone: 'warning' as const,
        description: `Viewing up to ${settings.shortsAllowanceLimit} short videos before Strict Protection automatically re-arms.`,
      };
    }
    if (settings.noShortsEnabled) {
      if (Platform.OS === 'android' && nativeNoShorts && !accessibilityActive) {
        return {
          label: 'Permission Needed',
          tone: 'warning' as const,
          description:
            'Shield preference is ON, but Android Accessibility permission is required to detect and exit Reels/Shorts.',
        };
      }
      return {
        label: Platform.OS === 'android' && nativeNoShorts ? 'Strict Protection ON' : 'Armed (Android Only)',
        tone: 'detox' as const,
        description:
          Platform.OS === 'android' && nativeNoShorts
            ? `Blocking YouTube Shorts, Instagram Reels, TikTok, Facebook Reels & Spotlight. ${shortsBlockedCount} blocked total.`
            : 'Short-form blocking runs on Android development/release builds via Accessibility Service.',
      };
    }
    return {
      label: 'Protection OFF',
      tone: 'neutral' as const,
      description: 'Turn on Strict Protection to exit short-form video feeds automatically.',
    };
  }, [
    settings.noShortsEnabled,
    settings.shortsAllowanceLimit,
    settings.shortsWatchedCount,
    nativeNoShorts,
    accessibilityActive,
    shortsBlockedCount,
  ]);

  return (
    <View style={[styles.container, { backgroundColor: theme.canvas }]}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <AppHeader
          title="Focus & Detox"
          subtitle="Deep work timer, Do Not Disturb & Shorts Shield"
        />

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: BottomTabInset + Spacing.xl },
          ]}
        >
          {/* 1. Focus Session Hero */}
          <AppCard style={styles.sectionCard}>
            <View style={styles.cardTopRow}>
              <View style={[styles.iconBadge, { backgroundColor: theme.focusSoft }]}>
                <Ionicons name="timer-outline" size={20} color={theme.focus} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[Typography.cardTitle, { color: theme.textPrimary }]}>
                  Focus Mode
                </Text>
                <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                  {todayFocusMinutes > 0
                    ? `${todayFocusMinutes}m focused today`
                    : 'Calm timer with optional DND & Shorts lock'}
                </Text>
              </View>
              <StatusPill label={`${settings.focusDefaults.durationMinutes}m`} tone="focus" />
            </View>

            <View style={styles.presetsRow}>
              {PRESETS.map((m) => {
                const active = settings.focusDefaults.durationMinutes === m;
                return (
                  <TouchableOpacity
                    key={m}
                    onPress={() =>
                      updateSettings({
                        focusDefaults: { ...settings.focusDefaults, durationMinutes: m },
                      })
                    }
                    style={[
                      styles.presetChip,
                      {
                        backgroundColor: active ? theme.focus : theme.subtle,
                        borderColor: active ? theme.focus : theme.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        Typography.meta,
                        Typography.tabular,
                        { color: active ? '#FFFFFF' : theme.textPrimary },
                      ]}
                    >
                      {m}m
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.quickSwitches}>
              <View style={styles.inlineSwitchRow}>
                <Ionicons name="notifications-off-outline" size={16} color={theme.focus} />
                <Text style={[Typography.meta, { color: theme.textPrimary, flex: 1 }]}>
                  Do Not Disturb during focus
                </Text>
                <Switch
                  value={settings.focusDefaults.enableDnd}
                  onValueChange={(enableDnd) =>
                    updateSettings({
                      focusDefaults: { ...settings.focusDefaults, enableDnd },
                    })
                  }
                  trackColor={{ false: theme.border, true: theme.focus }}
                />
              </View>

              <View style={styles.inlineSwitchRow}>
                <Ionicons name="shield-checkmark-outline" size={16} color={theme.detox} />
                <Text style={[Typography.meta, { color: theme.textPrimary, flex: 1 }]}>
                  Lock No Shorts during focus
                </Text>
                <Switch
                  value={settings.focusDefaults.enableNoShorts}
                  onValueChange={(enableNoShorts) =>
                    updateSettings({
                      focusDefaults: { ...settings.focusDefaults, enableNoShorts },
                    })
                  }
                  trackColor={{ false: theme.border, true: theme.detox }}
                />
              </View>
            </View>

            <View style={styles.focusBtns}>
              <AppButton
                label={`Start ${settings.focusDefaults.durationMinutes}m Session`}
                variant="primary"
                accentColor={theme.focus}
                icon={<Ionicons name="play" size={18} color="#FFFFFF" />}
                onPress={() => {
                  setAutoStartFocus(true);
                  setFocusModalVisible(true);
                }}
                style={{ flex: 1.5 }}
              />
              <AppButton
                label="Customize"
                variant="secondary"
                onPress={() => {
                  setAutoStartFocus(false);
                  setFocusModalVisible(true);
                }}
                style={{ flex: 1 }}
              />
            </View>
          </AppCard>

          {/* 2. No Shorts & Reels Shield Card */}
          <AppCard style={styles.sectionCard}>
            <View style={styles.cardTopRow}>
              <View style={[styles.iconBadge, { backgroundColor: theme.detoxSoft }]}>
                <Ionicons name="shield-checkmark-outline" size={20} color={theme.detox} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[Typography.cardTitle, { color: theme.textPrimary }]}>
                  No Shorts & Reels
                </Text>
                <StatusPill
                  label={shieldStateInfo.label}
                  tone={shieldStateInfo.tone}
                  style={{ alignSelf: 'flex-start', marginTop: 4 }}
                />
              </View>
              <Switch
                value={settings.noShortsEnabled}
                onValueChange={handleToggleNoShorts}
                trackColor={{ false: theme.border, true: theme.detox }}
              />
            </View>

            <Text style={[Typography.body, { color: theme.textSecondary, fontSize: 13 }]}>
              {shieldStateInfo.description}
            </Text>

            {settings.noShortsEnabled ? (
              <View style={styles.shieldActions}>
                {settings.shortsAllowanceLimit === 0 ? (
                  <AppButton
                    label="Set Temporary Allowance"
                    variant="secondary"
                    compact
                    onPress={handleRequestAllowance}
                    style={{ flex: 1 }}
                  />
                ) : (
                  <AppButton
                    label="Back to Strict Mode"
                    variant="primary"
                    accentColor={theme.detox}
                    compact
                    onPress={() =>
                      updateSettings({
                        noShortsEnabled: true,
                        shortsAllowanceLimit: 0,
                        shortsWatchedCount: 0,
                      })
                    }
                    style={{ flex: 1 }}
                  />
                )}
              </View>
            ) : null}
          </AppCard>

          {/* 3. Friction Guard Card */}
          <AppCard style={styles.sectionCard}>
            <View style={styles.cardTopRow}>
              <View style={[styles.iconBadge, { backgroundColor: theme.detoxSoft }]}>
                <Ionicons name="hand-left-outline" size={20} color={theme.detox} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[Typography.cardTitle, { color: theme.textPrimary }]}>
                  Friction Guard
                </Text>
                <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                  {settings.frictionGuardEnabled
                    ? `${activeGuardCount} active reminder rule${activeGuardCount === 1 ? '' : 's'}`
                    : 'Paused — impulse nudges off'}
                </Text>
              </View>
              <Switch
                value={settings.frictionGuardEnabled}
                onValueChange={(frictionGuardEnabled) =>
                  updateSettings({ frictionGuardEnabled })
                }
                trackColor={{ false: theme.border, true: theme.detox }}
              />
            </View>

            <Text style={[Typography.body, { color: theme.textSecondary, fontSize: 13 }]}>
              Shows a personal reminder and healthier alternatives (like watching your favorite movie) whenever you try to turn off protection or during tempting hours.
            </Text>

            <AppButton
              label="Manage Rules & Reminders"
              variant="secondary"
              icon={<Ionicons name="options-outline" size={16} color={theme.textPrimary} />}
              onPress={() => setRulesModalVisible(true)}
            />
          </AppCard>

          {/* 4. Honest Android Permission Status */}
          <View style={styles.sectionHeader}>
            <Text style={[Typography.sectionTitle, { color: theme.textPrimary }]}>
              Device Permissions
            </Text>
            <TouchableOpacity onPress={refreshDeviceStatuses}>
              <Text style={[Typography.meta, { color: theme.focus }]}>Refresh</Text>
            </TouchableOpacity>
          </View>

          <PermissionStatusBanner
            title="Android Accessibility Service"
            iconName="accessibility-outline"
            status={
              Platform.OS !== 'android' || !nativeNoShorts
                ? 'unavailable'
                : accessibilityActive
                  ? 'granted'
                  : 'missing'
            }
            statusLabel={
              Platform.OS !== 'android' || !nativeNoShorts
                ? 'Android Build Only'
                : accessibilityActive
                  ? 'Active'
                  : 'Setup Needed'
            }
            description={
              Platform.OS !== 'android' || !nativeNoShorts
                ? 'On-device Shorts & Reels blocking requires an Android development or release build.'
                : accessibilityActive
                  ? 'Bitracker No Shorts is running locally on-device with zero network inspection.'
                  : 'Required so Bitracker can detect Shorts/Reels on-device and press Back automatically.'
            }
            actionLabel={
              Platform.OS === 'android' && nativeNoShorts && !accessibilityActive
                ? 'Open Accessibility Settings'
                : undefined
            }
            onAction={
              Platform.OS === 'android' && nativeNoShorts && !accessibilityActive
                ? () => openNoShortsAccessibilitySettings()
                : undefined
            }
            secondaryLabel={
              Platform.OS === 'android' && nativeNoShorts && !accessibilityActive
                ? 'Restricted Settings Help'
                : undefined
            }
            onSecondaryAction={() => setRestrictedHelpVisible(true)}
          />

          <PermissionStatusBanner
            title="Do Not Disturb Policy Access"
            iconName="notifications-off-outline"
            status={
              Platform.OS !== 'android' || !nativeDnd
                ? 'unavailable'
                : dndGranted
                  ? 'granted'
                  : 'missing'
            }
            statusLabel={
              Platform.OS !== 'android' || !nativeDnd
                ? 'Android Build Only'
                : dndGranted
                  ? 'Granted'
                  : 'Optional'
            }
            description={
              Platform.OS !== 'android' || !nativeDnd
                ? 'Automatic Do Not Disturb switching is supported on Android builds; the Focus Timer still works everywhere.'
                : dndGranted
                  ? 'Focus Mode can silence notifications following your system DND policy and restore them when done.'
                  : 'Grant policy access so Focus Mode can toggle DND automatically. Your timer still works without it.'
            }
            actionLabel={
              Platform.OS === 'android' && nativeDnd && !dndGranted
                ? 'Allow DND Access'
                : undefined
            }
            onAction={
              Platform.OS === 'android' && nativeDnd && !dndGranted
                ? () => openFocusDndSettings()
                : undefined
            }
          />

          {/* 5. Recent Focus Sessions */}
          <Text style={[Typography.sectionTitle, { color: theme.textPrimary, marginTop: Spacing.xs }]}>
            Recent Focus Sessions
          </Text>
          {focusSessions.length === 0 ? (
            <AppCard subtle>
              <Text style={[Typography.meta, { color: theme.textSecondary }]}>
                No focus sessions recorded yet. Start your first block above.
              </Text>
            </AppCard>
          ) : (
            <View style={{ gap: Spacing.sm }}>
              {focusSessions.slice(0, 5).map((s) => (
                <AppCard key={s.id} padding={Spacing.md}>
                  <View style={styles.sessionRow}>
                    <View style={[styles.sessionDot, { backgroundColor: theme.focusSoft }]}>
                      <Ionicons
                        name={s.completed ? 'checkmark' : 'pause'}
                        size={14}
                        color={theme.focus}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[Typography.cardTitle, { fontSize: 14, color: theme.textPrimary }]}>
                        {s.habitName || 'Deep Focus Session'}
                      </Text>
                      <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                        {new Date(s.endedAt).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          hour: 'numeric',
                          minute: '2-digit',
                        })}
                        {s.dndEnabled ? ' · DND' : ''}
                      </Text>
                    </View>
                    <Text style={[Typography.meta, Typography.tabular, { color: theme.focus }]}>
                      {s.durationMinutes}m
                    </Text>
                  </View>
                </AppCard>
              ))}
            </View>
          )}
        </ScrollView>
      </SafeAreaView>

      {/* Active Focus / Setup Modal */}
      <FocusTimerModal
        visible={focusModalVisible}
        habit={null}
        initialMinutes={settings.focusDefaults.durationMinutes}
        initialEnableDnd={settings.focusDefaults.enableDnd}
        initialEnableNoShorts={settings.focusDefaults.enableNoShorts}
        autoStart={autoStartFocus}
        onClose={() => setFocusModalVisible(false)}
        onCompleteMinutes={async (minutesLogged, durationSeconds, linked) => {
          if (linked) {
            const prev = linked.history[effectiveTodayStr]?.progress || 0;
            await updateHabitProgress(linked.id, effectiveTodayStr, prev + minutesLogged, {
              durationSeconds,
            });
          }
          showToast({ message: `Focus session logged (${minutesLogged}m)`, tone: 'success' });
        }}
      />

      {/* Friction Guard Rules Modal */}
      <GuardrailRulesModal
        visible={rulesModalVisible}
        onClose={() => setRulesModalVisible(false)}
      />

      {/* Intervention Sheet before turning off No Shorts / requesting allowance */}
      <InterventionSheet
        visible={Boolean(pendingIntervention)}
        rule={pendingIntervention?.rule ?? null}
        salutation={settings.profile.salutation}
        userName={settings.profile.name}
        hapticsEnabled={settings.hapticsEnabled}
        safeActionLabel="Keep Shield On"
        overrideActionLabel={
          pendingIntervention?.intent === 'allowance'
            ? 'Set Allowance Anyway'
            : 'Continue Anyway'
        }
        onSelectAlternative={(alt) => {
          showToast({ message: `Nice choice: ${alt}`, tone: 'success' });
        }}
        onKeepSafe={() => setPendingIntervention(null)}
        onConfirmOverride={async () => {
          const current = pendingIntervention;
          setPendingIntervention(null);
          if (!current) return;
          await recordInterventionTrigger(current.rule.id);
          await scheduleInterventionFollowUp({
            rule: current.rule,
            salutation: settings.profile.salutation,
            name: settings.profile.name,
          });
          setAllowanceInput(
            settings.shortsAllowanceLimit > 0 ? String(settings.shortsAllowanceLimit) : '10'
          );
          setAllowanceModalVisible(true);
        }}
      />

      {/* Allowance / Turn-Off Sheet */}
      <AppBottomSheet
        visible={allowanceModalVisible}
        onClose={() => setAllowanceModalVisible(false)}
        title="Shorts & Reels Options"
        subtitle="Set a temporary allowance or turn off blocking completely"
      >
        <View style={{ gap: Spacing.base }}>
          <Text style={[Typography.body, { color: theme.textSecondary, fontSize: 13 }]}>
            Choose how many Shorts or Reels you allow yourself before Strict Protection automatically re-arms:
          </Text>
          <View style={styles.presetsRow}>
            {[5, 10, 15, 20, 30].map((num) => {
              const selected = allowanceInput === String(num);
              return (
                <TouchableOpacity
                  key={num}
                  onPress={() => setAllowanceInput(String(num))}
                  style={[
                    styles.presetChip,
                    {
                      backgroundColor: selected ? theme.detox : theme.subtle,
                      borderColor: selected ? theme.detox : theme.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      Typography.meta,
                      Typography.tabular,
                      { color: selected ? '#FFFFFF' : theme.textPrimary },
                    ]}
                  >
                    {num}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <AppInput
            label="Custom allowance count"
            keyboardType="number-pad"
            value={allowanceInput}
            onChangeText={setAllowanceInput}
          />

          <AppButton
            label={`Allow ${parseInt(allowanceInput, 10) > 0 ? parseInt(allowanceInput, 10) : 10} Shorts & Auto Re-Arm`}
            variant="primary"
            accentColor={theme.detox}
            onPress={handleConfirmAllowance}
          />
          <AppButton
            label="Turn Off Completely"
            variant="secondary"
            onPress={handleTurnOffCompletely}
          />
        </View>
      </AppBottomSheet>

      {/* Restricted Settings Guided Help Sheet */}
      <AppBottomSheet
        visible={restrictedHelpVisible}
        onClose={() => setRestrictedHelpVisible(false)}
        title="Allowing Accessibility on Android"
        subtitle="For sideloaded / preview APKs on Android 13+"
        footer={
          <AppButton
            label="Open Accessibility Settings"
            variant="primary"
            accentColor={theme.detox}
            onPress={() => {
              setRestrictedHelpVisible(false);
              openNoShortsAccessibilitySettings();
            }}
          />
        }
      >
        <View style={{ gap: Spacing.md }}>
          <Text style={[Typography.body, { color: theme.textSecondary, fontSize: 14 }]}>
            If Android shows &quot;App was denied access&quot; or &quot;Restricted setting&quot; when toggling Bitracker No Shorts:
          </Text>
          <AppCard subtle style={{ gap: Spacing.sm }}>
            <Text style={[Typography.meta, { color: theme.textPrimary }]}>
              1. Tap the toggle once so Android registers the request.
            </Text>
            <Text style={[Typography.meta, { color: theme.textPrimary }]}>
              2. Open Phone Settings → Apps → bitracker.
            </Text>
            <Text style={[Typography.meta, { color: theme.textPrimary }]}>
              3. Tap the ⋮ menu (top-right) → Allow restricted settings.
            </Text>
            <Text style={[Typography.meta, { color: theme.textPrimary }]}>
              4. Return to Accessibility → Bitracker No Shorts and turn it ON.
            </Text>
          </AppCard>
        </View>
      </AppBottomSheet>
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
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.base,
  },
  sectionCard: {
    gap: Spacing.md,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  iconBadge: {
    width: 42,
    height: 42,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  presetChip: {
    flex: 1,
    minHeight: 42,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickSwitches: {
    gap: Spacing.xs,
  },
  inlineSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 40,
  },
  focusBtns: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  shieldActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.xs,
  },
  sessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  sessionDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
