import React, { useState } from 'react';
import {
  Platform,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { AppBottomSheet } from '@/components/ui/app-bottom-sheet';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppInput } from '@/components/ui/app-input';
import { StatusPill } from '@/components/ui/status-pill';
import { Radius, Spacing, Typography } from '@/constants/theme';
import { useHabits, type InterventionRule } from '@/context/habits-context';
import { useTheme } from '@/hooks/use-theme';
import {
  formatPersonalAddressing,
  formatReminderTime,
  parseReminderTime,
} from '@/services/notifications';

let DateTimePicker: any = null;
if (Platform.OS !== 'web') {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    DateTimePicker = require('@react-native-community/datetimepicker').default;
  } catch {
    DateTimePicker = null;
  }
}

const TRIGGER_LABELS: Record<InterventionRule['trigger'], string> = {
  no_shorts_off: 'When turning off No Shorts',
  allowance_request: 'When requesting Shorts Allowance',
  focus_end_early: 'When ending Focus early',
  quit_slip: 'When logging a Quit slip',
  scheduled_checkin: 'Scheduled check-in reminder',
};

const DAYS_SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

interface GuardrailRulesModalProps {
  visible: boolean;
  onClose: () => void;
}

export function GuardrailRulesModal({ visible, onClose }: GuardrailRulesModalProps) {
  const theme = useTheme();
  const {
    settings,
    updateInterventionRule,
    addInterventionRule,
    deleteInterventionRule,
  } = useHabits();

  const [editingRule, setEditingRule] = useState<InterventionRule | null>(null);
  const [showTimePicker, setShowTimePicker] = useState(false);

  const who = formatPersonalAddressing(settings.profile.salutation, settings.profile.name);

  const startNewScheduled = () => {
    setShowTimePicker(false);
    setEditingRule({
      id: '',
      trigger: 'scheduled_checkin',
      enabled: true,
      title: 'Pause & Reflect',
      message:
        'Before opening distracting apps, take 10 seconds to choose what actually helps you feel good tonight.',
      alternatives: ['Watch a favorite movie instead', 'Read 10 pages'],
      cooldownMinutes: 60,
      requireHoldSeconds: 0,
      scheduleTime: '09:30 PM',
      scheduleDays: [0, 1, 2, 3, 4, 5, 6],
    });
  };

  const handleSaveRule = async () => {
    if (!editingRule || !editingRule.title.trim() || !editingRule.message.trim()) return;
    const cleanedAlts = editingRule.alternatives.map((a) => a.trim()).filter(Boolean).slice(0, 3);
    const payload = {
      ...editingRule,
      title: editingRule.title.trim(),
      message: editingRule.message.trim(),
      alternatives: cleanedAlts,
    };

    if (!payload.id) {
      const { id: _ignore, ...rest } = payload;
      await addInterventionRule(rest);
    } else {
      await updateInterventionRule(payload);
    }
    setEditingRule(null);
  };

  const toggleScheduleDay = (day: number) => {
    if (!editingRule) return;
    const curr = editingRule.scheduleDays ?? [];
    const next = curr.includes(day) ? curr.filter((d) => d !== day) : [...curr, day].sort();
    setEditingRule({ ...editingRule, scheduleDays: next.length > 0 ? next : [day] });
  };

  return (
    <AppBottomSheet
      visible={visible}
      onClose={() => {
        setEditingRule(null);
        onClose();
      }}
      title={editingRule ? 'Edit Guardrail Rule' : 'Friction Guard Rules'}
      subtitle={
        editingRule
          ? `Preview greeting: "Hey ${who}"`
          : 'Personal reminders triggered at tempting moments or scheduled hours'
      }
      footer={
        editingRule ? (
          <View style={styles.footerRow}>
            <AppButton
              label="Back"
              variant="secondary"
              onPress={() => setEditingRule(null)}
              style={{ flex: 1 }}
            />
            <AppButton
              label="Save Rule"
              variant="primary"
              accentColor={theme.detox}
              disabled={!editingRule.title.trim() || !editingRule.message.trim()}
              onPress={handleSaveRule}
              style={{ flex: 1.4 }}
            />
          </View>
        ) : (
          <AppButton
            label="Add Scheduled Check-In"
            variant="primary"
            accentColor={theme.detox}
            icon={<Ionicons name="alarm-outline" size={18} color="#FFFFFF" />}
            onPress={startNewScheduled}
          />
        )
      }
    >
      {editingRule ? (
        <View style={styles.editForm}>
          <StatusPill
            label={TRIGGER_LABELS[editingRule.trigger]}
            tone="detox"
            style={{ alignSelf: 'flex-start' }}
          />

          <AppInput
            label="Reminder Title"
            value={editingRule.title}
            onChangeText={(t) => setEditingRule({ ...editingRule, title: t })}
            placeholder="e.g., Pause before reels"
          />

          <AppInput
            label={`Message for ${who}`}
            value={editingRule.message}
            onChangeText={(m) => setEditingRule({ ...editingRule, message: m })}
            placeholder="Write a personal note to your future self..."
            multiline
            numberOfLines={3}
            style={{ minHeight: 76, textAlignVertical: 'top' }}
          />

          {/* Alternatives (up to 3) */}
          <View style={styles.fieldGroup}>
            <Text style={[Typography.meta, { color: theme.textPrimary }]}>
              Positive Alternatives (up to 3)
            </Text>
            {[0, 1, 2].map((idx) => (
              <AppInput
                key={idx}
                value={editingRule.alternatives[idx] ?? ''}
                placeholder={
                  idx === 0
                    ? 'e.g., Watch your favorite movie'
                    : idx === 1
                      ? 'e.g., Start 15m Focus Mode'
                      : 'Optional 3rd alternative'
                }
                onChangeText={(txt) => {
                  const next = [...editingRule.alternatives];
                  next[idx] = txt;
                  setEditingRule({ ...editingRule, alternatives: next });
                }}
              />
            ))}
          </View>

          {editingRule.trigger === 'scheduled_checkin' ? (
            <View style={styles.fieldGroup}>
              <Text style={[Typography.meta, { color: theme.textPrimary }]}>
                Check-In Time & Days
              </Text>
              <View style={styles.timeRow}>
                <AppInput
                  value={editingRule.scheduleTime || '10:30 PM'}
                  onChangeText={(t) => setEditingRule({ ...editingRule, scheduleTime: t })}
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
                const { hour, minute } = parseReminderTime(editingRule.scheduleTime || '10:30 PM');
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
                        setEditingRule({
                          ...editingRule,
                          scheduleTime: formatReminderTime(
                            selected.getHours(),
                            selected.getMinutes()
                          ),
                        });
                      }
                    }}
                  />
                );
              })()}

              <View style={styles.daysRow}>
                {DAYS_SHORT.map((lbl, idx) => {
                  const selected = (editingRule.scheduleDays ?? []).includes(idx);
                  return (
                    <TouchableOpacity
                      key={idx}
                      onPress={() => toggleScheduleDay(idx)}
                      style={[
                        styles.dayChip,
                        {
                          backgroundColor: selected ? theme.detox : theme.subtle,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          Typography.micro,
                          { color: selected ? '#FFFFFF' : theme.textSecondary },
                        ]}
                      >
                        {lbl}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          ) : (
            <>
              <View style={styles.fieldGroup}>
                <Text style={[Typography.meta, { color: theme.textPrimary }]}>
                  Pause Friction Countdown
                </Text>
                <View style={styles.chipsRow}>
                  {[0, 3, 5, 10].map((sec) => {
                    const active = editingRule.requireHoldSeconds === sec;
                    return (
                      <TouchableOpacity
                        key={sec}
                        onPress={() =>
                          setEditingRule({ ...editingRule, requireHoldSeconds: sec })
                        }
                        style={[
                          styles.choiceChip,
                          {
                            backgroundColor: active ? theme.textPrimary : theme.subtle,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            Typography.micro,
                            { color: active ? theme.canvas : theme.textSecondary },
                          ]}
                        >
                          {sec === 0 ? 'None' : `${sec}s`}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={[Typography.meta, { color: theme.textPrimary }]}>
                  Follow-up Notification After Override
                </Text>
                <View style={styles.chipsRow}>
                  {[0, 5, 10, 15].map((mins) => {
                    const active = (editingRule.followUpDelayMinutes ?? 0) === mins;
                    return (
                      <TouchableOpacity
                        key={mins}
                        onPress={() =>
                          setEditingRule({ ...editingRule, followUpDelayMinutes: mins })
                        }
                        style={[
                          styles.choiceChip,
                          {
                            backgroundColor: active ? theme.textPrimary : theme.subtle,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            Typography.micro,
                            { color: active ? theme.canvas : theme.textSecondary },
                          ]}
                        >
                          {mins === 0 ? 'Off' : `After ${mins}m`}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </>
          )}

          {editingRule.id && editingRule.trigger === 'scheduled_checkin' ? (
            <AppButton
              label="Delete Scheduled Reminder"
              variant="destructive"
              onPress={async () => {
                await deleteInterventionRule(editingRule.id);
                setEditingRule(null);
              }}
            />
          ) : null}
        </View>
      ) : (
        <View style={styles.list}>
          {settings.interventionRules.map((rule) => (
            <AppCard key={rule.id} style={styles.ruleCard}>
              <View style={styles.ruleTop}>
                <View style={{ flex: 1 }}>
                  <Text style={[Typography.micro, { color: theme.detox }]}>
                    {TRIGGER_LABELS[rule.trigger]}
                    {rule.trigger === 'scheduled_checkin' && rule.scheduleTime
                      ? ` · ${rule.scheduleTime}`
                      : ''}
                  </Text>
                  <Text
                    style={[Typography.cardTitle, { color: theme.textPrimary, marginTop: 2 }]}
                  >
                    {rule.title}
                  </Text>
                </View>
                <Switch
                  value={rule.enabled}
                  onValueChange={(val) => updateInterventionRule({ ...rule, enabled: val })}
                  trackColor={{ false: theme.border, true: theme.detox }}
                />
              </View>

              <Text
                style={[Typography.body, { color: theme.textSecondary, fontSize: 13 }]}
                numberOfLines={2}
              >
                {rule.message}
              </Text>

              <View style={styles.ruleBottom}>
                <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                  {rule.alternatives.length} alternative{rule.alternatives.length === 1 ? '' : 's'}
                  {rule.requireHoldSeconds > 0 ? ` · ${rule.requireHoldSeconds}s pause` : ''}
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    setShowTimePicker(false);
                    setEditingRule(rule);
                  }}
                >
                  <Text style={[Typography.meta, { color: theme.focus }]}>Customize</Text>
                </TouchableOpacity>
              </View>
            </AppCard>
          ))}
        </View>
      )}
    </AppBottomSheet>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: Spacing.md,
  },
  ruleCard: {
    gap: Spacing.sm,
  },
  ruleTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  ruleBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  editForm: {
    gap: Spacing.base,
  },
  fieldGroup: {
    gap: Spacing.sm,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  daysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  dayChip: {
    flex: 1,
    height: 36,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  choiceChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.pill,
  },
  footerRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
});
