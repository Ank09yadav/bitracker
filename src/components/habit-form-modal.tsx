import React, { useEffect, useMemo, useState } from 'react';
import {
  Platform,
  ScrollView,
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
import { Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatReminderTime, parseReminderTime } from '@/services/notifications';
import type {
  FrequencyConfig,
  Habit,
  HabitReward,
  HabitType,
  NewHabitInput,
  TimeOfDay,
} from '@/types/habit';
import { formatFrequencyLabel, formatLocalDate } from '@/utils/date';

const EMOJI_OPTIONS = [
  '💧', '💻', '📖', '🏋️‍♂️', '🧠', '🧘', '☀️', '🚶‍♂️',
  '📵', '📱', '📝', '🥗', '🍎', '😴', '🎵', '✅',
];
const REWARD_EMOJI_OPTIONS = ['🎬', '☕', '🎮', '🍰', '🎧', '🛍️', '🌿', '🎁'];
const COLOR_OPTIONS = [
  '#10B981', '#0EA5E9', '#6366F1', '#8B5CF6',
  '#F43F5E', '#F59E0B', '#F97316', '#14B8A6',
];
const DAYS_OF_WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

type FreqKind = 'daily' | 'weekdays' | 'custom' | 'times_per_week' | 'interval';

const HABIT_TYPE_OPTIONS: { id: HabitType; label: string; sub: string }[] = [
  { id: 'boolean', label: 'Check', sub: 'Yes / No' },
  { id: 'quantity', label: 'Count', sub: 'Target' },
  { id: 'timer', label: 'Timer', sub: 'Focus' },
  { id: 'quit', label: 'Quit', sub: 'Limit' },
];

const TIME_OF_DAY_OPTIONS: { id: TimeOfDay; label: string }[] = [
  { id: 'morning', label: 'Morning' },
  { id: 'afternoon', label: 'Workday' },
  { id: 'evening', label: 'Evening' },
  { id: 'anytime', label: 'Anytime' },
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

interface HabitFormModalProps {
  visible: boolean;
  initialHabit?: Habit | null;
  onClose: () => void;
  onSave: (data: NewHabitInput) => Promise<void>;
}

export function HabitFormModal({
  visible,
  initialHabit,
  onClose,
  onSave,
}: HabitFormModalProps) {
  const theme = useTheme();
  const isEditing = Boolean(initialHabit);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedEmoji, setSelectedEmoji] = useState('💧');
  const [selectedColor, setSelectedColor] = useState('#10B981');
  const [habitType, setHabitType] = useState<HabitType>('boolean');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('anytime');
  const [freqKind, setFreqKind] = useState<FreqKind>('daily');
  const [customDays, setCustomDays] = useState<number[]>([1, 3, 5]);
  const [timesPerWeek, setTimesPerWeek] = useState<number>(3);
  const [intervalDays, setIntervalDays] = useState<number>(2);
  const [progressTarget, setProgressTarget] = useState('1');
  const [progressUnit, setProgressUnit] = useState('times');
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [reminderTime, setReminderTime] = useState('09:00 AM');
  const [showNativePicker, setShowNativePicker] = useState(false);

  // Optional Self-Reward state
  const [rewardExpanded, setRewardExpanded] = useState(false);
  const [rewardTitle, setRewardTitle] = useState('');
  const [rewardIcon, setRewardIcon] = useState('🎬');
  const [rewardTrigger, setRewardTrigger] = useState<'daily' | 'streak'>('daily');
  const [rewardMilestone, setRewardMilestone] = useState('7');

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => {
      setShowNativePicker(false);
      setSaving(false);

      if (initialHabit) {
        setName(initialHabit.name);
        setDescription(initialHabit.description ?? '');
        setSelectedEmoji(initialHabit.icon);
        setSelectedColor(initialHabit.color);
        setHabitType(initialHabit.habitType);
        setTimeOfDay(initialHabit.timeOfDay);
        setProgressTarget(String(initialHabit.progressTarget));
        setProgressUnit(initialHabit.progressUnit);
        setReminderEnabled(initialHabit.reminderEnabled);
        setReminderTime(initialHabit.reminderTime);

        const f = initialHabit.frequency;
        if (f === 'daily') setFreqKind('daily');
        else if (f === 'weekdays') setFreqKind('weekdays');
        else if (Array.isArray(f)) {
          setFreqKind('custom');
          setCustomDays(f.length > 0 ? f : [1, 3, 5]);
        } else if (typeof f === 'object' && f !== null) {
          if (f.type === 'times_per_week') {
            setFreqKind('times_per_week');
            setTimesPerWeek(f.count);
          } else if (f.type === 'interval') {
            setFreqKind('interval');
            setIntervalDays(f.everyDays);
          }
        }

        if (initialHabit.reward && initialHabit.reward.title) {
          setRewardExpanded(true);
          setRewardTitle(initialHabit.reward.title);
          setRewardIcon(initialHabit.reward.icon || '🎁');
          setRewardTrigger(initialHabit.reward.trigger);
          setRewardMilestone(String(initialHabit.reward.streakMilestone ?? 7));
        } else {
          setRewardExpanded(false);
          setRewardTitle('');
          setRewardIcon('🎬');
          setRewardTrigger('daily');
          setRewardMilestone('7');
        }
      } else {
        setName('');
        setDescription('');
        setSelectedEmoji('💧');
        setSelectedColor('#10B981');
        setHabitType('boolean');
        setTimeOfDay('anytime');
        setFreqKind('daily');
        setCustomDays([1, 3, 5]);
        setTimesPerWeek(3);
        setIntervalDays(2);
        setProgressTarget('1');
        setProgressUnit('time');
        setReminderEnabled(true);
        setReminderTime('09:00 AM');
        setRewardExpanded(false);
        setRewardTitle('');
        setRewardIcon('🎬');
        setRewardTrigger('daily');
        setRewardMilestone('7');
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [visible, initialHabit]);

  const handleSelectHabitType = (nextType: HabitType) => {
    setHabitType(nextType);
    if (isEditing) return;
    if (nextType === 'boolean') {
      setProgressTarget('1');
      setProgressUnit('time');
    } else if (nextType === 'quantity') {
      setProgressTarget('8');
      setProgressUnit('glasses');
    } else if (nextType === 'timer') {
      setProgressTarget('25');
      setProgressUnit('mins');
    } else if (nextType === 'quit') {
      setProgressTarget('0');
      setProgressUnit('slips');
    }
  };

  const toggleCustomDay = (dayIndex: number) => {
    if (customDays.includes(dayIndex)) {
      if (customDays.length === 1) return;
      setCustomDays(customDays.filter((d) => d !== dayIndex));
    } else {
      setCustomDays([...customDays, dayIndex].sort((a, b) => a - b));
    }
  };

  const shiftReminderMinutes = (deltaMinutes: number) => {
    const { hour, minute } = parseReminderTime(reminderTime);
    const total = (hour * 60 + minute + deltaMinutes + 24 * 60) % (24 * 60);
    setReminderTime(formatReminderTime(Math.floor(total / 60), total % 60));
  };

  const getPickerDate = () => {
    const { hour, minute } = parseReminderTime(reminderTime);
    const d = new Date();
    d.setHours(hour, minute, 0, 0);
    return d;
  };

  const resolvedFrequency: FrequencyConfig = useMemo(() => {
    if (freqKind === 'weekdays') return 'weekdays';
    if (freqKind === 'custom') return customDays;
    if (freqKind === 'times_per_week') {
      return { type: 'times_per_week', count: Math.max(1, Math.min(7, timesPerWeek)) };
    }
    if (freqKind === 'interval') {
      return {
        type: 'interval',
        everyDays: Math.max(2, Math.min(30, intervalDays)),
        anchorDate:
          initialHabit &&
          typeof initialHabit.frequency === 'object' &&
          !Array.isArray(initialHabit.frequency) &&
          initialHabit.frequency.type === 'interval' &&
          initialHabit.frequency.anchorDate
            ? initialHabit.frequency.anchorDate
            : formatLocalDate(),
      };
    }
    return 'daily';
  }, [freqKind, customDays, timesPerWeek, intervalDays, initialHabit]);

  const isNameValid = name.trim().length > 0;

  const handleSubmit = async () => {
    if (!isNameValid || saving) return;
    setSaving(true);
    try {
      const parsedTarget = parseInt(progressTarget, 10);
      const finalTarget =
        habitType === 'boolean'
          ? 1
          : habitType === 'quit'
            ? Number.isNaN(parsedTarget)
              ? 0
              : Math.max(0, parsedTarget)
            : Number.isNaN(parsedTarget)
              ? 1
              : Math.max(1, parsedTarget);

      let reward: HabitReward | undefined;
      if (rewardTitle.trim()) {
        const parsedMs = parseInt(rewardMilestone, 10);
        reward = {
          title: rewardTitle.trim(),
          icon: rewardIcon || '🎁',
          trigger: rewardTrigger,
          streakMilestone:
            rewardTrigger === 'streak'
              ? Math.max(1, Number.isNaN(parsedMs) ? 7 : parsedMs)
              : undefined,
        };
      }

      await onSave({
        name: name.trim(),
        description: description.trim() || undefined,
        icon: selectedEmoji,
        color: selectedColor,
        habitType,
        goalOperator: habitType === 'quit' ? 'at_most' : 'at_least',
        frequency: resolvedFrequency,
        timeOfDay,
        reminderEnabled,
        reminderTime,
        progressTarget: finalTarget,
        progressUnit: progressUnit.trim() || (habitType === 'timer' ? 'mins' : 'times'),
        reward,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppBottomSheet
      visible={visible}
      onClose={onClose}
      title={isEditing ? 'Edit Habit' : 'New Habit'}
      subtitle={isEditing ? 'Update schedule, target, reminder or reward' : 'Build a sustainable daily routine'}
      dismissOnBackdrop={!name.trim()}
      footer={
        <AppButton
          label={isEditing ? 'Save Changes' : 'Create Habit'}
          onPress={handleSubmit}
          disabled={!isNameValid}
          loading={saving}
          variant="primary"
          accentColor={selectedColor}
        />
      }
    >
      <View style={styles.formBody}>
        {/* 1. Habit Identity */}
        <AppInput
          label="Habit Name"
          placeholder="Drink 8 glasses of water, Deep study..."
          value={name}
          onChangeText={setName}
        />

        <AppInput
          label="Description (optional)"
          placeholder="Short cue or reason why this matters"
          value={description}
          onChangeText={setDescription}
        />

        <View style={styles.sectionBlock}>
          <Text style={[Typography.meta, { color: theme.textPrimary }]}>Icon & Accent Color</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.emojiRow}
          >
            {EMOJI_OPTIONS.map((emoji) => (
              <TouchableOpacity
                key={emoji}
                onPress={() => setSelectedEmoji(emoji)}
                style={[
                  styles.emojiChip,
                  {
                    backgroundColor:
                      selectedEmoji === emoji ? selectedColor + '22' : theme.subtle,
                    borderColor: selectedEmoji === emoji ? selectedColor : 'transparent',
                  },
                ]}
              >
                <Text style={{ fontSize: 20 }}>{emoji}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <View style={styles.colorRow}>
            {COLOR_OPTIONS.map((color) => (
              <TouchableOpacity
                key={color}
                onPress={() => setSelectedColor(color)}
                style={[
                  styles.colorDot,
                  { backgroundColor: color },
                  selectedColor === color && {
                    borderWidth: 3,
                    borderColor: theme.textPrimary,
                  },
                ]}
              />
            ))}
          </View>
        </View>

        {/* 2. Habit Type */}
        <View style={styles.sectionBlock}>
          <Text style={[Typography.meta, { color: theme.textPrimary }]}>Habit Type</Text>
          <View style={styles.typeGrid}>
            {HABIT_TYPE_OPTIONS.map((opt) => {
              const active = habitType === opt.id;
              return (
                <TouchableOpacity
                  key={opt.id}
                  onPress={() => handleSelectHabitType(opt.id)}
                  style={[
                    styles.typeCard,
                    {
                      backgroundColor: active ? selectedColor + '16' : theme.subtle,
                      borderColor: active ? selectedColor : theme.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      Typography.meta,
                      { color: active ? selectedColor : theme.textPrimary },
                    ]}
                  >
                    {opt.label}
                  </Text>
                  <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                    {opt.sub}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* 3. Type-Specific Target */}
        {habitType !== 'boolean' && (
          <View style={styles.sectionBlock}>
            <View style={styles.targetRow}>
              <AppInput
                label={
                  habitType === 'quit'
                    ? 'Daily Max Limit'
                    : habitType === 'timer'
                      ? 'Target Minutes'
                      : 'Target Amount'
                }
                keyboardType="number-pad"
                value={progressTarget}
                onChangeText={setProgressTarget}
                containerStyle={{ flex: 1 }}
              />
              <AppInput
                label="Unit"
                placeholder="glasses, mins..."
                value={progressUnit}
                onChangeText={setProgressUnit}
                containerStyle={{ flex: 1.2 }}
              />
            </View>
            {habitType === 'quit' && (
              <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                Staying at or below {progressTarget || '0'} {progressUnit || 'slips'} counts as a clean day; exceeding it marks a slip.
              </Text>
            )}
          </View>
        )}

        {/* 4. Routine Block */}
        <View style={styles.sectionBlock}>
          <Text style={[Typography.meta, { color: theme.textPrimary }]}>Routine Block</Text>
          <View style={[styles.segmented, { backgroundColor: theme.subtle }]}>
            {TIME_OF_DAY_OPTIONS.map((slot) => {
              const active = timeOfDay === slot.id;
              return (
                <TouchableOpacity
                  key={slot.id}
                  onPress={() => setTimeOfDay(slot.id)}
                  style={[
                    styles.segItem,
                    active && { backgroundColor: selectedColor },
                  ]}
                >
                  <Text
                    style={[
                      Typography.micro,
                      { color: active ? '#FFFFFF' : theme.textSecondary },
                    ]}
                  >
                    {slot.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* 5. Frequency */}
        <View style={styles.sectionBlock}>
          <View style={styles.labelRow}>
            <Text style={[Typography.meta, { color: theme.textPrimary }]}>Frequency</Text>
            <Text style={[Typography.micro, { color: selectedColor }]}>
              {formatFrequencyLabel(resolvedFrequency)}
            </Text>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.freqRow}
          >
            {(
              [
                { id: 'daily', label: 'Daily' },
                { id: 'weekdays', label: 'Weekdays' },
                { id: 'custom', label: 'Custom Days' },
                { id: 'times_per_week', label: 'X / Week' },
                { id: 'interval', label: 'Every N Days' },
              ] as const
            ).map((item) => {
              const active = freqKind === item.id;
              return (
                <TouchableOpacity
                  key={item.id}
                  onPress={() => setFreqKind(item.id)}
                  style={[
                    styles.freqChip,
                    {
                      backgroundColor: active ? selectedColor : theme.subtle,
                    },
                  ]}
                >
                  <Text
                    style={[
                      Typography.micro,
                      { color: active ? '#FFFFFF' : theme.textSecondary },
                    ]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {freqKind === 'custom' && (
            <View style={styles.customDaysRow}>
              {DAYS_OF_WEEK.map((dayName, idx) => {
                const active = customDays.includes(idx);
                return (
                  <TouchableOpacity
                    key={dayName}
                    onPress={() => toggleCustomDay(idx)}
                    style={[
                      styles.dayCircle,
                      {
                        backgroundColor: active ? selectedColor : theme.subtle,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        Typography.micro,
                        { color: active ? '#FFFFFF' : theme.textSecondary },
                      ]}
                    >
                      {dayName[0]}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {freqKind === 'times_per_week' && (
            <AppCard subtle style={styles.stepperCard}>
              <Text style={[Typography.meta, { color: theme.textPrimary }]}>
                Days per week
              </Text>
              <View style={styles.stepperControls}>
                <TouchableOpacity
                  onPress={() => setTimesPerWeek((v) => Math.max(1, v - 1))}
                  style={[styles.stepBtn, { backgroundColor: theme.surface }]}
                >
                  <Ionicons name="remove" size={16} color={theme.textPrimary} />
                </TouchableOpacity>
                <Text style={[Typography.cardTitle, Typography.tabular, { color: theme.textPrimary }]}>
                  {timesPerWeek}x
                </Text>
                <TouchableOpacity
                  onPress={() => setTimesPerWeek((v) => Math.min(7, v + 1))}
                  style={[styles.stepBtn, { backgroundColor: theme.surface }]}
                >
                  <Ionicons name="add" size={16} color={theme.textPrimary} />
                </TouchableOpacity>
              </View>
            </AppCard>
          )}

          {freqKind === 'interval' && (
            <AppCard subtle style={styles.stepperCard}>
              <Text style={[Typography.meta, { color: theme.textPrimary }]}>Repeat every</Text>
              <View style={styles.stepperControls}>
                <TouchableOpacity
                  onPress={() => setIntervalDays((v) => Math.max(2, v - 1))}
                  style={[styles.stepBtn, { backgroundColor: theme.surface }]}
                >
                  <Ionicons name="remove" size={16} color={theme.textPrimary} />
                </TouchableOpacity>
                <Text style={[Typography.cardTitle, Typography.tabular, { color: theme.textPrimary }]}>
                  {intervalDays}d
                </Text>
                <TouchableOpacity
                  onPress={() => setIntervalDays((v) => Math.min(30, v + 1))}
                  style={[styles.stepBtn, { backgroundColor: theme.surface }]}
                >
                  <Ionicons name="add" size={16} color={theme.textPrimary} />
                </TouchableOpacity>
              </View>
            </AppCard>
          )}
        </View>

        {/* 6. Reminder */}
        <AppCard subtle style={styles.reminderCard}>
          <View style={styles.labelRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="notifications-outline" size={17} color={theme.textPrimary} />
              <Text style={[Typography.meta, { color: theme.textPrimary }]}>
                Habit Reminder
              </Text>
            </View>
            <Switch
              value={reminderEnabled}
              onValueChange={setReminderEnabled}
              trackColor={{ false: theme.border, true: selectedColor }}
            />
          </View>

          {reminderEnabled && (
            <>
              <View style={styles.timeRow}>
                <TouchableOpacity
                  onPress={() => shiftReminderMinutes(-15)}
                  style={[styles.timeStepBtn, { backgroundColor: theme.surface }]}
                >
                  <Text style={[Typography.micro, { color: theme.textPrimary }]}>-15m</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => DateTimePicker && setShowNativePicker((v) => !v)}
                  style={[styles.timeCenterBtn, { backgroundColor: theme.surface }]}
                >
                  <Text style={[Typography.cardTitle, Typography.tabular, { color: theme.textPrimary }]}>
                    {reminderTime}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => shiftReminderMinutes(15)}
                  style={[styles.timeStepBtn, { backgroundColor: theme.surface }]}
                >
                  <Text style={[Typography.micro, { color: theme.textPrimary }]}>+15m</Text>
                </TouchableOpacity>
              </View>

              {showNativePicker && DateTimePicker && (
                <DateTimePicker
                  value={getPickerDate()}
                  mode="time"
                  is24Hour={false}
                  onChange={(_e: any, selected?: Date) => {
                    if (Platform.OS === 'android') setShowNativePicker(false);
                    if (selected) {
                      setReminderTime(
                        formatReminderTime(selected.getHours(), selected.getMinutes())
                      );
                    }
                  }}
                />
              )}
            </>
          )}
        </AppCard>

        {/* 7. Optional Self-Reward (Collapsible) */}
        <AppCard subtle style={styles.rewardCard}>
          <TouchableOpacity
            onPress={() => setRewardExpanded((e) => !e)}
            style={styles.labelRow}
            accessibilityRole="button"
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="gift-outline" size={18} color={theme.reward} />
              <View>
                <Text style={[Typography.meta, { color: theme.textPrimary }]}>
                  Add a Self-Reward (Optional)
                </Text>
                <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                  {rewardTitle.trim()
                    ? `${rewardIcon} ${rewardTitle.trim()}`
                    : 'e.g., Watch a movie after finishing'}
                </Text>
              </View>
            </View>
            <Ionicons
              name={rewardExpanded ? 'chevron-up' : 'chevron-down'}
              size={18}
              color={theme.textSecondary}
            />
          </TouchableOpacity>

          {rewardExpanded && (
            <View style={styles.rewardFields}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.emojiRow}
              >
                {REWARD_EMOJI_OPTIONS.map((em) => (
                  <TouchableOpacity
                    key={em}
                    onPress={() => setRewardIcon(em)}
                    style={[
                      styles.emojiChip,
                      {
                        backgroundColor:
                          rewardIcon === em ? theme.rewardSoft : theme.surface,
                        borderColor: rewardIcon === em ? theme.reward : 'transparent',
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 18 }}>{em}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <AppInput
                label="Real-life treat"
                placeholder="e.g., Watch a favorite movie, Iced coffee..."
                value={rewardTitle}
                onChangeText={setRewardTitle}
                helperText="Personal self-reward — unlocked when you hit the target below."
              />

              <View style={styles.rewardTriggerRow}>
                <TouchableOpacity
                  onPress={() => setRewardTrigger('daily')}
                  style={[
                    styles.freqChip,
                    {
                      flex: 1,
                      alignItems: 'center',
                      backgroundColor:
                        rewardTrigger === 'daily' ? theme.reward : theme.surface,
                    },
                  ]}
                >
                  <Text
                    style={[
                      Typography.micro,
                      { color: rewardTrigger === 'daily' ? '#FFFFFF' : theme.textSecondary },
                    ]}
                  >
                    Daily Target Hit
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setRewardTrigger('streak')}
                  style={[
                    styles.freqChip,
                    {
                      flex: 1,
                      alignItems: 'center',
                      backgroundColor:
                        rewardTrigger === 'streak' ? theme.reward : theme.surface,
                    },
                  ]}
                >
                  <Text
                    style={[
                      Typography.micro,
                      { color: rewardTrigger === 'streak' ? '#FFFFFF' : theme.textSecondary },
                    ]}
                  >
                    Streak Milestone
                  </Text>
                </TouchableOpacity>
              </View>

              {rewardTrigger === 'streak' && (
                <AppInput
                  label="Streak milestone value"
                  keyboardType="number-pad"
                  value={rewardMilestone}
                  onChangeText={setRewardMilestone}
                />
              )}
            </View>
          )}
        </AppCard>
      </View>
    </AppBottomSheet>
  );
}

const styles = StyleSheet.create({
  formBody: {
    gap: Spacing.base,
  },
  sectionBlock: {
    gap: Spacing.sm,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  emojiRow: {
    gap: Spacing.sm,
    paddingVertical: 2,
  },
  emojiChip: {
    width: 42,
    height: 42,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 4,
  },
  colorDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
  },
  typeGrid: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  typeCard: {
    flex: 1,
    paddingVertical: Spacing.sm + 2,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    alignItems: 'center',
  },
  targetRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  segmented: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: Radius.md,
    gap: 4,
  },
  segItem: {
    flex: 1,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.sm,
    alignItems: 'center',
  },
  freqRow: {
    gap: Spacing.sm,
  },
  freqChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.pill,
  },
  customDaysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  dayCircle: {
    flex: 1,
    height: 38,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: Spacing.md,
  },
  stepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reminderCard: {
    gap: Spacing.md,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  timeStepBtn: {
    paddingHorizontal: Spacing.md,
    height: 40,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeCenterBtn: {
    flex: 1,
    height: 40,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rewardCard: {
    gap: Spacing.md,
  },
  rewardFields: {
    gap: Spacing.md,
    paddingTop: Spacing.xs,
  },
  rewardTriggerRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
});
