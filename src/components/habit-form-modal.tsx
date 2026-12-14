import React, { useEffect, useState } from 'react';
import {
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type {
  FrequencyConfig,
  Habit,
  HabitType,
  NewHabitInput,
  TimeOfDay,
} from '@/types/habit';
import { formatReminderTime, parseReminderTime } from '@/services/notifications';
import { formatLocalDate } from '@/utils/date';

const EMOJI_OPTIONS = [
  '💧', '💻', '📖', '🏋️‍♂️', '🧠', '🧘', '☀️', '🚶‍♂️',
  '📵', '📱', '📝', '🥗', '🍎', '😴', '🎵', '✅',
];
const COLOR_OPTIONS = [
  '#0ea5e9', '#6366f1', '#10b981', '#f43f5e',
  '#f59e0b', '#f97316', '#14b8a6', '#8b5cf6',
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
  const [selectedEmoji, setSelectedEmoji] = useState('💧');
  const [selectedColor, setSelectedColor] = useState('#0ea5e9');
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

  useEffect(() => {
    if (!visible) return;
    setShowNativePicker(false);

    if (initialHabit) {
      setName(initialHabit.name);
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
    } else {
      setName('');
      setSelectedEmoji('💧');
      setSelectedColor('#0ea5e9');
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
    }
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
      if (customDays.length === 1) return; // keep at least 1 day selected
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

  const handleSubmit = async () => {
    if (!name.trim()) return;

    let frequency: FrequencyConfig = 'daily';
    if (freqKind === 'weekdays') frequency = 'weekdays';
    else if (freqKind === 'custom') frequency = customDays;
    else if (freqKind === 'times_per_week') {
      frequency = { type: 'times_per_week', count: Math.max(1, Math.min(7, timesPerWeek)) };
    } else if (freqKind === 'interval') {
      frequency = {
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

    await onSave({
      name: name.trim(),
      icon: selectedEmoji,
      color: selectedColor,
      habitType,
      goalOperator: habitType === 'quit' ? 'at_most' : 'at_least',
      frequency,
      timeOfDay,
      reminderEnabled,
      reminderTime,
      progressTarget: finalTarget,
      progressUnit: progressUnit.trim() || (habitType === 'timer' ? 'mins' : 'times'),
    });
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <ThemedView type="background" style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <ThemedText style={styles.modalTitle}>
              {isEditing ? 'Edit Habit' : 'New Habit'}
            </ThemedText>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close-circle" color={theme.textSecondary} size={26} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Name */}
            <View style={styles.modalInputWrapper}>
              <ThemedText style={styles.modalInputLabel}>HABIT NAME</ThemedText>
              <TextInput
                style={[
                  styles.modalTextInput,
                  { color: theme.text, borderColor: theme.backgroundSelected },
                ]}
                placeholder="Deep study, drink water, limit scrolling..."
                placeholderTextColor={theme.textSecondary}
                value={name}
                onChangeText={setName}
              />
            </View>

            {/* Habit Mode */}
            <View style={styles.modalInputWrapper}>
              <ThemedText style={styles.modalInputLabel}>HABIT TYPE</ThemedText>
              <View style={styles.modeGrid}>
                {HABIT_TYPE_OPTIONS.map((opt) => {
                  const active = habitType === opt.id;
                  return (
                    <TouchableOpacity
                      key={opt.id}
                      onPress={() => handleSelectHabitType(opt.id)}
                      style={[
                        styles.modeCard,
                        { borderColor: active ? selectedColor : theme.backgroundSelected },
                        active && { backgroundColor: selectedColor + '16' },
                      ]}
                    >
                      <ThemedText
                        style={[
                          styles.modeTitle,
                          active && { color: selectedColor },
                        ]}
                      >
                        {opt.label}
                      </ThemedText>
                      <ThemedText themeColor="textSecondary" style={styles.modeSub}>
                        {opt.sub}
                      </ThemedText>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Icon & Color */}
            <View style={styles.modalInputWrapper}>
              <ThemedText style={styles.modalInputLabel}>ICON & COLOR</ThemedText>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.horizontalScroll}
              >
                {EMOJI_OPTIONS.map((emoji) => (
                  <TouchableOpacity
                    key={emoji}
                    onPress={() => setSelectedEmoji(emoji)}
                    style={[
                      styles.emojiPickerItem,
                      selectedEmoji === emoji && { backgroundColor: theme.backgroundSelected },
                    ]}
                  >
                    <ThemedText style={{ fontSize: 20 }}>{emoji}</ThemedText>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <View style={styles.colorPalette}>
                {COLOR_OPTIONS.map((color) => (
                  <TouchableOpacity
                    key={color}
                    onPress={() => setSelectedColor(color)}
                    style={[
                      styles.colorBall,
                      { backgroundColor: color },
                      selectedColor === color && styles.colorBallSelected,
                    ]}
                  />
                ))}
              </View>
            </View>

            {/* Target & Unit (shown for non-boolean habits) */}
            {habitType !== 'boolean' && (
              <View style={styles.modalInputWrapper}>
                <ThemedText style={styles.modalInputLabel}>
                  {habitType === 'quit'
                    ? 'DAILY MAX LIMIT (0 = ZERO TOLERANCE)'
                    : habitType === 'timer'
                      ? 'DAILY FOCUS TARGET (MINUTES)'
                      : 'GOAL TARGET & UNIT'}
                </ThemedText>
                <View style={styles.targetRow}>
                  <TextInput
                    style={[
                      styles.modalTextInput,
                      styles.targetValueInput,
                      { color: theme.text, borderColor: theme.backgroundSelected },
                    ]}
                    keyboardType="number-pad"
                    value={progressTarget}
                    onChangeText={setProgressTarget}
                  />
                  <TextInput
                    style={[
                      styles.modalTextInput,
                      styles.targetUnitInput,
                      { color: theme.text, borderColor: theme.backgroundSelected },
                    ]}
                    placeholder="mins, glasses, pages..."
                    placeholderTextColor={theme.textSecondary}
                    value={progressUnit}
                    onChangeText={setProgressUnit}
                  />
                </View>
              </View>
            )}

            {/* Time of Day */}
            <View style={styles.modalInputWrapper}>
              <ThemedText style={styles.modalInputLabel}>ROUTINE BLOCK</ThemedText>
              <View style={styles.segmentedControl}>
                {TIME_OF_DAY_OPTIONS.map((slot) => {
                  const active = timeOfDay === slot.id;
                  return (
                    <TouchableOpacity
                      key={slot.id}
                      onPress={() => setTimeOfDay(slot.id)}
                      style={[
                        styles.segmentButton,
                        active && { backgroundColor: selectedColor },
                      ]}
                    >
                      <ThemedText
                        style={[
                          styles.segmentText,
                          active && { color: '#ffffff' },
                        ]}
                      >
                        {slot.label}
                      </ThemedText>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Frequency */}
            <View style={styles.modalInputWrapper}>
              <ThemedText style={styles.modalInputLabel}>FREQUENCY</ThemedText>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.freqTabsRow}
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
                        styles.freqPill,
                        {
                          backgroundColor: active
                            ? selectedColor
                            : theme.backgroundElement,
                        },
                      ]}
                    >
                      <ThemedText
                        style={[
                          styles.freqPillText,
                          active && { color: '#ffffff' },
                        ]}
                      >
                        {item.label}
                      </ThemedText>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {freqKind === 'custom' && (
                <View style={styles.customDaysGrid}>
                  {DAYS_OF_WEEK.map((dayName, index) => {
                    const isActive = customDays.includes(index);
                    return (
                      <TouchableOpacity
                        key={dayName}
                        onPress={() => toggleCustomDay(index)}
                        style={[
                          styles.dayBox,
                          isActive && { backgroundColor: selectedColor },
                          { borderColor: theme.backgroundSelected },
                        ]}
                      >
                        <ThemedText
                          style={[
                            styles.dayText,
                            isActive && { color: '#ffffff', fontWeight: '700' },
                          ]}
                        >
                          {dayName[0]}
                        </ThemedText>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              {freqKind === 'times_per_week' && (
                <View style={[styles.stepperCard, { backgroundColor: theme.backgroundElement }]}>
                  <ThemedText style={styles.stepperLabel}>Target days per week</ThemedText>
                  <View style={styles.stepperControls}>
                    <TouchableOpacity
                      onPress={() => setTimesPerWeek((v) => Math.max(1, v - 1))}
                      style={styles.stepperBtn}
                    >
                      <Ionicons name="remove" size={18} color={theme.text} />
                    </TouchableOpacity>
                    <ThemedText style={styles.stepperVal}>{timesPerWeek}x</ThemedText>
                    <TouchableOpacity
                      onPress={() => setTimesPerWeek((v) => Math.min(7, v + 1))}
                      style={styles.stepperBtn}
                    >
                      <Ionicons name="add" size={18} color={theme.text} />
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {freqKind === 'interval' && (
                <View style={[styles.stepperCard, { backgroundColor: theme.backgroundElement }]}>
                  <ThemedText style={styles.stepperLabel}>Repeat every</ThemedText>
                  <View style={styles.stepperControls}>
                    <TouchableOpacity
                      onPress={() => setIntervalDays((v) => Math.max(2, v - 1))}
                      style={styles.stepperBtn}
                    >
                      <Ionicons name="remove" size={18} color={theme.text} />
                    </TouchableOpacity>
                    <ThemedText style={styles.stepperVal}>{intervalDays}d</ThemedText>
                    <TouchableOpacity
                      onPress={() => setIntervalDays((v) => Math.min(30, v + 1))}
                      style={styles.stepperBtn}
                    >
                      <Ionicons name="add" size={18} color={theme.text} />
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </View>

            {/* Reminder */}
            <View style={styles.modalInputWrapper}>
              <View style={styles.reminderHeaderRow}>
                <ThemedText style={styles.modalInputLabel}>REMINDER</ThemedText>
                <Switch
                  value={reminderEnabled}
                  onValueChange={setReminderEnabled}
                  trackColor={{ false: '#cbd5e1', true: selectedColor }}
                />
              </View>

              {reminderEnabled && (
                <View style={[styles.timePickerRow, { borderColor: theme.backgroundSelected }]}>
                  <TouchableOpacity
                    onPress={() => shiftReminderMinutes(-15)}
                    style={styles.timeStepBtn}
                  >
                    <ThemedText style={styles.timeStepText}>-15m</ThemedText>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => {
                      if (DateTimePicker) setShowNativePicker((v) => !v);
                    }}
                    style={styles.timeDisplayBtn}
                  >
                    <Ionicons name="alarm-outline" size={16} color={selectedColor} />
                    <ThemedText style={styles.timeDisplayText}>{reminderTime}</ThemedText>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => shiftReminderMinutes(15)}
                    style={styles.timeStepBtn}
                  >
                    <ThemedText style={styles.timeStepText}>+15m</ThemedText>
                  </TouchableOpacity>
                </View>
              )}

              {reminderEnabled && showNativePicker && DateTimePicker && (
                <DateTimePicker
                  value={getPickerDate()}
                  mode="time"
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  onChange={(_event: any, selectedDate?: Date) => {
                    if (Platform.OS === 'android') {
                      setShowNativePicker(false);
                    }
                    if (selectedDate) {
                      setReminderTime(
                        formatReminderTime(
                          selectedDate.getHours(),
                          selectedDate.getMinutes()
                        )
                      );
                    }
                  }}
                />
              )}
            </View>

            <TouchableOpacity
              style={[
                styles.modalSaveButton,
                { backgroundColor: name.trim() ? selectedColor : '#94a3b8' },
              ]}
              disabled={!name.trim()}
              onPress={handleSubmit}
            >
              <ThemedText style={styles.saveBtnText}>
                {isEditing ? 'Save Changes' : 'Create Habit'}
              </ThemedText>
            </TouchableOpacity>
          </ScrollView>
        </ThemedView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    padding: Spacing.four,
    maxHeight: '92%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.three,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  modalInputWrapper: {
    marginBottom: Spacing.three,
  },
  modalInputLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748b',
    marginBottom: Spacing.one + 2,
    letterSpacing: 0.5,
  },
  modalTextInput: {
    height: 46,
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: Spacing.three,
    fontSize: 14,
    fontWeight: '600',
  },
  modeGrid: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  modeCard: {
    flex: 1,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingVertical: Spacing.two,
    alignItems: 'center',
  },
  modeTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  modeSub: {
    fontSize: 10,
    fontWeight: '600',
  },
  horizontalScroll: {
    paddingVertical: Spacing.one,
    gap: Spacing.two,
  },
  emojiPickerItem: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  colorPalette: {
    flexDirection: 'row',
    gap: Spacing.two,
    marginTop: Spacing.two,
    flexWrap: 'wrap',
  },
  colorBall: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
  colorBallSelected: {
    borderWidth: 2,
    borderColor: '#ffffff',
    transform: [{ scale: 1.15 }],
  },
  targetRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  targetValueInput: {
    width: 76,
    textAlign: 'center',
  },
  targetUnitInput: {
    flex: 1,
  },
  segmentedControl: {
    flexDirection: 'row',
    borderRadius: 12,
    backgroundColor: 'rgba(148, 163, 184, 0.08)',
    padding: Spacing.half,
    height: 42,
  },
  segmentButton: {
    flex: 1,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
  },
  segmentText: {
    fontSize: 12,
    fontWeight: '700',
  },
  freqTabsRow: {
    gap: Spacing.two,
    paddingVertical: Spacing.half,
  },
  freqPill: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + 2,
    borderRadius: 10,
  },
  freqPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  customDaysGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.two,
  },
  dayBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dayText: {
    fontSize: 12,
    fontWeight: '600',
  },
  stepperCard: {
    marginTop: Spacing.two,
    borderRadius: 14,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stepperLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  stepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  stepperBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: 'rgba(148, 163, 184, 0.14)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepperVal: {
    minWidth: 36,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '800',
  },
  reminderHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  timePickerRow: {
    marginTop: Spacing.one,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: Spacing.two,
    height: 48,
  },
  timeStepBtn: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    borderRadius: 8,
    backgroundColor: 'rgba(148, 163, 184, 0.12)',
  },
  timeStepText: {
    fontSize: 12,
    fontWeight: '700',
  },
  timeDisplayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one + 2,
    paddingHorizontal: Spacing.three,
  },
  timeDisplayText: {
    fontSize: 15,
    fontWeight: '800',
  },
  modalSaveButton: {
    height: 52,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: Spacing.two,
    marginBottom: Spacing.four,
  },
  saveBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
});
