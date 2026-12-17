import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Habit, RewardClaim } from '@/types/habit';

interface RewardPillProps {
  habit: Habit;
  currentProgress: number;
  readyClaim?: RewardClaim;
  isClaimedToday?: boolean;
  onClaim?: (claimId: string) => void;
  onViewReward?: () => void;
}

export function RewardPill({
  habit,
  currentProgress,
  readyClaim,
  isClaimedToday,
  onClaim,
  onViewReward,
}: RewardPillProps) {
  const theme = useTheme();
  const reward = habit.reward;
  if (!reward || !reward.title.trim()) return null;

  if (readyClaim) {
    return (
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => onClaim?.(readyClaim.id)}
        accessibilityRole="button"
        accessibilityLabel={`Claim reward ${reward.title}`}
        style={[
          styles.pill,
          {
            backgroundColor: theme.rewardSoft,
            borderColor: theme.reward + '55',
            borderWidth: 1,
          },
        ]}
      >
        <Text style={styles.emoji}>{reward.icon || '🎁'}</Text>
        <Text style={[Typography.micro, { color: theme.reward, fontWeight: '800', flexShrink: 1 }]} numberOfLines={1}>
          Claim reward: {reward.title}
        </Text>
        <Ionicons name="sparkles" size={12} color={theme.reward} />
      </TouchableOpacity>
    );
  }

  if (isClaimedToday) {
    return (
      <View style={[styles.pill, { backgroundColor: theme.successSoft }]}>
        <Text style={styles.emoji}>{reward.icon || '🎁'}</Text>
        <Text style={[Typography.micro, { color: theme.success, flexShrink: 1 }]} numberOfLines={1}>
          Claimed: {reward.title}
        </Text>
        <Ionicons name="checkmark-circle" size={12} color={theme.success} />
      </View>
    );
  }

  const progressText =
    reward.trigger === 'streak'
      ? `${habit.streakCount}/${reward.streakMilestone ?? 7} ${habit.streakUnit === 'weeks' ? 'w' : 'd'}`
      : habit.habitType === 'boolean'
        ? '0/1'
        : `${Math.min(currentProgress, habit.progressTarget)}/${habit.progressTarget}`;

  return (
    <TouchableOpacity
      activeOpacity={onViewReward ? 0.75 : 1}
      disabled={!onViewReward}
      onPress={onViewReward}
      style={[styles.pill, { backgroundColor: theme.subtle }]}
    >
      <Text style={styles.emoji}>{reward.icon || '🎁'}</Text>
      <Text style={[Typography.micro, { color: theme.textSecondary, flexShrink: 1 }]} numberOfLines={1}>
        {reward.title} · {progressText}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: Radius.sm,
    marginTop: 6,
  },
  emoji: {
    fontSize: 12,
  },
});
