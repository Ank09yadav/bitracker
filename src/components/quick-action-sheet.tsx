import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { AppBottomSheet } from '@/components/ui/app-bottom-sheet';
import { AppButton } from '@/components/ui/app-button';
import { AppInput } from '@/components/ui/app-input';
import { Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Habit, RewardClaim } from '@/types/habit';
import { isRecordCompleted, isRecordSkipped } from '@/utils/scoring';

interface QuickActionSheetProps {
  visible: boolean;
  habit: Habit | null;
  dateStr: string;
  readOnly?: boolean;
  readyClaim?: RewardClaim;
  onClose: () => void;
  onToggleComplete: () => void;
  onAddProgress: (nextValue: number) => void;
  onStartTimer: () => void;
  onSkipDay: () => void;
  onUndoSkip: () => void;
  onSaveNote: (note: string) => void;
  onClaimReward?: (claimId: string) => void;
  onOpenDetails: () => void;
  onEditHabit: () => void;
}

export function QuickActionSheet({
  visible,
  habit,
  dateStr,
  readOnly = false,
  readyClaim,
  onClose,
  onToggleComplete,
  onAddProgress,
  onStartTimer,
  onSkipDay,
  onUndoSkip,
  onSaveNote,
  onClaimReward,
  onOpenDetails,
  onEditHabit,
}: QuickActionSheetProps) {
  const theme = useTheme();
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');

  useEffect(() => {
    if (!visible || !habit) return;
    const timer = setTimeout(() => {
      setEditingNote(false);
      setNoteDraft(habit.history[dateStr]?.note ?? '');
    }, 0);
    return () => clearTimeout(timer);
  }, [visible, habit, dateStr]);

  if (!habit) return null;

  const rec = habit.history[dateStr] || { progress: 0, completed: false };
  const completed = isRecordCompleted(habit, rec);
  const skipped = isRecordSkipped(rec);
  const step = habit.quickStep || (habit.habitType === 'timer' ? 15 : 1);

  const renderActionRow = (
    icon: keyof typeof Ionicons.glyphMap,
    label: string,
    sublabel: string,
    onPress: () => void,
    tint?: string
  ) => (
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.actionRow, { backgroundColor: theme.subtle }]}
    >
      <View style={[styles.actionIcon, { backgroundColor: (tint || theme.textPrimary) + '16' }]}>
        <Ionicons name={icon} size={18} color={tint || theme.textPrimary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[Typography.cardTitle, { fontSize: 15, color: theme.textPrimary }]}>
          {label}
        </Text>
        <Text style={[Typography.micro, { color: theme.textSecondary }]}>{sublabel}</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
    </TouchableOpacity>
  );

  return (
    <AppBottomSheet
      visible={visible}
      onClose={onClose}
      title={habit.name}
      subtitle={`Strength ${habit.habitStrength}% · Streak ${habit.streakCount} ${habit.streakUnit}`}
      headerLeft={<Text style={{ fontSize: 24 }}>{habit.icon}</Text>}
    >
      {editingNote ? (
        <View style={styles.noteBox}>
          <AppInput
            label={`Note for ${dateStr}`}
            placeholder="How did it go today?"
            value={noteDraft}
            onChangeText={setNoteDraft}
            multiline
            numberOfLines={3}
            style={{ minHeight: 72, textAlignVertical: 'top' }}
          />
          <View style={styles.noteBtns}>
            <AppButton
              label="Cancel"
              variant="secondary"
              onPress={() => setEditingNote(false)}
              style={{ flex: 1 }}
            />
            <AppButton
              label="Save Note"
              variant="primary"
              accentColor={habit.color}
              onPress={() => {
                onSaveNote(noteDraft);
                onClose();
              }}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      ) : (
        <View style={styles.list}>
          {!readOnly &&
            renderActionRow(
              completed ? 'close-circle-outline' : 'checkmark-circle-outline',
              completed
                ? 'Undo completion'
                : habit.habitType === 'quit'
                  ? 'Mark clean day'
                  : 'Mark complete',
              completed ? 'Revert status for this day' : 'Complete target for selected date',
              () => {
                onToggleComplete();
                onClose();
              },
              habit.color
            )}

          {!readOnly &&
            (habit.habitType === 'quantity' ||
              (habit.habitType === 'quit' && habit.progressTarget > 0)) &&
            renderActionRow(
              'add-circle-outline',
              habit.habitType === 'quit'
                ? `Log +${step} ${habit.progressUnit}`
                : `Add +${step} ${habit.progressUnit}`,
              `Current progress: ${rec.progress} / ${habit.progressTarget} ${habit.progressUnit}`,
              () => {
                onAddProgress((rec.progress || 0) + step);
                onClose();
              },
              habit.color
            )}

          {!readOnly &&
            habit.habitType !== 'quit' &&
            renderActionRow(
              'timer-outline',
              'Start Focus Timer',
              'Enter distraction-free focus session for this habit',
              () => {
                onClose();
                onStartTimer();
              },
              theme.focus
            )}

          {!readOnly &&
            renderActionRow(
              skipped ? 'play-circle-outline' : 'pause-circle-outline',
              skipped ? 'Undo Skip' : 'Skip day (Freeze streak)',
              skipped
                ? 'Resume normal tracking for this day'
                : 'Preserve streak & habit strength without penalty',
              () => {
                if (skipped) onUndoSkip();
                else onSkipDay();
                onClose();
              },
              theme.textSecondary
            )}

          {readyClaim && onClaimReward
            ? renderActionRow(
                'gift-outline',
                `Claim reward: ${readyClaim.rewardTitle}`,
                'Mark this earned reward as enjoyed',
                () => {
                  onClaimReward(readyClaim.id);
                  onClose();
                },
                theme.reward
              )
            : habit.reward?.title
              ? renderActionRow(
                  'gift-outline',
                  `Reward: ${habit.reward.title}`,
                  habit.reward.trigger === 'streak'
                    ? `Unlocks at ${habit.reward.streakMilestone ?? 7} ${habit.streakUnit} streak`
                    : 'Unlocks when daily target reaches 100%',
                  () => {
                    onClose();
                    onOpenDetails();
                  },
                  theme.reward
                )
              : null}

          {renderActionRow(
            'document-text-outline',
            rec.note ? 'Edit check-in note' : 'Add check-in note',
            rec.note ? `"${rec.note}"` : `Save a reflection for ${dateStr}`,
            () => setEditingNote(true)
          )}

          {renderActionRow(
            'calendar-outline',
            'Open Habit Details',
            'View 112-day heatmap, calendar & full history',
            () => {
              onClose();
              onOpenDetails();
            }
          )}

          {renderActionRow(
            'create-outline',
            'Edit Habit',
            'Modify schedule, target, reminder or reward',
            () => {
              onClose();
              onEditHabit();
            }
          )}
        </View>
      )}
    </AppBottomSheet>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: Spacing.sm,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.md,
    minHeight: 58,
  },
  actionIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteBox: {
    gap: Spacing.base,
  },
  noteBtns: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
});
