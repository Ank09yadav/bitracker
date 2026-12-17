import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { AppCard } from '@/components/ui/app-card';
import { RewardPill } from '@/components/reward-pill';
import { Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Habit, RewardClaim } from '@/types/habit';
import { isRecordCompleted, isRecordSkipped } from '@/utils/scoring';

interface HabitCardProps {
  habit: Habit;
  dateStr: string;
  readOnly?: boolean;
  readyClaim?: RewardClaim;
  isClaimedToday?: boolean;
  onPress: () => void;
  onOpenQuickActions: () => void;
  onToggleComplete: () => void;
  onIncrementProgress: (nextValue: number) => void;
  onStartTimer?: () => void;
  onClaimReward?: (claimId: string) => void;
  subtitleOverride?: string;
}

export function HabitCard({
  habit,
  dateStr,
  readOnly = false,
  readyClaim,
  isClaimedToday = false,
  onPress,
  onOpenQuickActions,
  onToggleComplete,
  onIncrementProgress,
  onStartTimer,
  onClaimReward,
  subtitleOverride,
}: HabitCardProps) {
  const theme = useTheme();
  const record = habit.history[dateStr] || { progress: 0, completed: false };
  const completed = isRecordCompleted(habit, record);
  const skipped = isRecordSkipped(record);
  const failed = record.status === 'failed';
  const step = habit.quickStep || (habit.habitType === 'timer' ? 15 : 1);

  const showStepper =
    !readOnly &&
    !skipped &&
    (habit.habitType === 'quantity' || (habit.habitType === 'quit' && habit.progressTarget > 0));

  return (
    <AppCard
      onPress={onPress}
      onLongPress={onOpenQuickActions}
      padding={Spacing.base}
      style={[
        styles.card,
        skipped && { opacity: 0.78 },
        completed && { borderColor: habit.color + '44' },
      ]}
      accessibilityLabel={`${habit.name}, ${completed ? 'completed' : skipped ? 'skipped' : 'pending'}`}
    >
      <View style={styles.row}>
        {/* Emoji icon container */}
        <View style={[styles.iconBox, { backgroundColor: habit.color + '1A' }]}>
          <Text style={styles.emoji}>{habit.icon}</Text>
        </View>

        {/* Main Info */}
        <View style={styles.infoCol}>
          <View style={styles.titleRow}>
            <Text
              style={[
                Typography.cardTitle,
                styles.name,
                { color: theme.textPrimary },
              ]}
              numberOfLines={1}
            >
              {habit.name}
            </Text>
            {habit.habitType === 'quit' && (
              <View style={[styles.typeBadge, { backgroundColor: theme.detoxSoft }]}>
                <Text style={[Typography.micro, { color: theme.detox, fontWeight: '700' }]}>
                  Limit
                </Text>
              </View>
            )}
          </View>

          {subtitleOverride ? (
            <Text style={[Typography.meta, { color: theme.textSecondary, marginTop: 2 }]} numberOfLines={1}>
              {subtitleOverride}
            </Text>
          ) : (
            <View style={styles.metaRow}>
              <Text style={[Typography.micro, Typography.tabular, { color: theme.textSecondary }]}>
                🔥 {habit.streakCount}
                {habit.streakUnit === 'weeks' ? 'w' : 'd'}
              </Text>

              <View style={[styles.metaChip, { backgroundColor: theme.subtle }]}>
                <Text style={[Typography.micro, Typography.tabular, { color: theme.textSecondary }]}>
                  💪 {habit.habitStrength}%
                </Text>
              </View>

              {skipped ? (
                <View style={[styles.metaChip, { backgroundColor: theme.subtle }]}>
                  <Text style={[Typography.micro, { color: theme.textSecondary }]}>Skipped</Text>
                </View>
              ) : failed ? (
                <View style={[styles.metaChip, { backgroundColor: theme.dangerSoft }]}>
                  <Text style={[Typography.micro, { color: theme.danger }]}>
                    {record.progress}/{habit.progressTarget} max
                  </Text>
                </View>
              ) : (
                habit.habitType !== 'boolean' && (
                  <View style={[styles.metaChip, { backgroundColor: theme.subtle }]}>
                    <Text style={[Typography.micro, Typography.tabular, { color: theme.textSecondary }]}>
                      {habit.habitType === 'quit' && habit.progressTarget > 0
                        ? `${record.progress}/${habit.progressTarget} max`
                        : `${record.progress}/${habit.progressTarget} ${habit.progressUnit}`}
                    </Text>
                  </View>
                )
              )}
            </View>
          )}

          <RewardPill
            habit={habit}
            currentProgress={record.progress}
            readyClaim={readyClaim}
            isClaimedToday={isClaimedToday}
            onClaim={onClaimReward}
          />
        </View>

        {/* Type-Aware Actions + Visible ••• */}
        <View style={styles.actionsCol}>
          {!readOnly && habit.habitType === 'timer' && !completed && !skipped && onStartTimer && (
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={onStartTimer}
              accessibilityRole="button"
              accessibilityLabel={`Start timer for ${habit.name}`}
              style={[styles.quickBtn, { backgroundColor: theme.focusSoft }]}
            >
              <Ionicons name="timer-outline" size={18} color={theme.focus} />
            </TouchableOpacity>
          )}

          {showStepper && (
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => onIncrementProgress((record.progress || 0) + step)}
              accessibilityRole="button"
              accessibilityLabel={`Add ${step} ${habit.progressUnit} to ${habit.name}`}
              style={[styles.quickBtn, { backgroundColor: theme.subtle }]}
            >
              <Text style={[Typography.micro, Typography.tabular, { color: theme.textPrimary, fontWeight: '700' }]}>
                +{step}
              </Text>
            </TouchableOpacity>
          )}

          {!readOnly && (
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={onToggleComplete}
              accessibilityRole="button"
              accessibilityLabel={
                completed
                  ? `Mark ${habit.name} incomplete`
                  : `Mark ${habit.name} complete`
              }
              style={[
                styles.checkCircle,
                completed && {
                  backgroundColor: habit.color,
                  borderColor: habit.color,
                },
                skipped && {
                  backgroundColor: theme.subtle,
                  borderColor: theme.textSecondary + '66',
                },
                failed && {
                  backgroundColor: theme.dangerSoft,
                  borderColor: theme.danger,
                },
                !completed && !skipped && !failed && {
                  borderColor: theme.border,
                  backgroundColor: theme.surface,
                },
              ]}
            >
              {completed ? (
                <Ionicons name="checkmark" color="#FFFFFF" size={17} />
              ) : skipped ? (
                <Ionicons name="pause" color={theme.textSecondary} size={13} />
              ) : failed ? (
                <Ionicons name="alert" color={theme.danger} size={15} />
              ) : null}
            </TouchableOpacity>
          )}

          <TouchableOpacity
            activeOpacity={0.7}
            onPress={onOpenQuickActions}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={`More options for ${habit.name}`}
            style={styles.moreBtn}
          >
            <Ionicons name="ellipsis-horizontal" size={18} color={theme.textSecondary} />
          </TouchableOpacity>
        </View>
      </View>
    </AppCard>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: Spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  iconBox: {
    width: 46,
    height: 46,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: {
    fontSize: 22,
  },
  infoCol: {
    flex: 1,
    minWidth: 0,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  name: {
    flexShrink: 1,
  },
  typeBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radius.sm,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  metaChip: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 7,
  },
  actionsCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  quickBtn: {
    minWidth: 40,
    height: 40,
    paddingHorizontal: 8,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreBtn: {
    width: 32,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
