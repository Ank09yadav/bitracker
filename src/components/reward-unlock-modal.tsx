import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AppBottomSheet } from '@/components/ui/app-bottom-sheet';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { RewardClaim } from '@/types/habit';

interface RewardUnlockModalProps {
  claim: RewardClaim | null;
  onClaimNow: (claimId: string) => void;
  onSaveForLater: () => void;
}

export function RewardUnlockModal({
  claim,
  onClaimNow,
  onSaveForLater,
}: RewardUnlockModalProps) {
  const theme = useTheme();
  if (!claim) return null;

  const sourceLabel =
    claim.trigger === 'streak'
      ? `${claim.milestoneValue ?? ''}-day streak reached on "${claim.habitName}"`
      : claim.trigger === 'daily_sweep'
        ? 'Every scheduled habit for today completed'
        : `Completed "${claim.habitName}"`;

  return (
    <AppBottomSheet
      visible={Boolean(claim)}
      onClose={onSaveForLater}
      title="Reward Unlocked"
      subtitle={sourceLabel}
      footer={
        <View style={styles.footer}>
          <AppButton
            label="Claim Reward Now"
            onPress={() => onClaimNow(claim.id)}
            variant="primary"
            accentColor={theme.reward}
          />
          <AppButton
            label="Save for Later"
            onPress={onSaveForLater}
            variant="secondary"
          />
        </View>
      }
    >
      <AppCard
        subtle
        style={[
          styles.hero,
          { borderColor: theme.reward + '44' },
        ]}
      >
        <View style={[styles.iconWrap, { backgroundColor: theme.rewardSoft }]}>
          <Text style={styles.emoji}>{claim.rewardIcon || '🎁'}</Text>
        </View>
        <Text style={[Typography.sectionTitle, styles.title, { color: theme.textPrimary }]}>
          {claim.rewardTitle}
        </Text>
        <Text style={[Typography.body, styles.desc, { color: theme.textSecondary }]}>
          You earned this treat through real consistency. Claim it whenever you enjoy it, or save it in your Treat Vault.
        </Text>
      </AppCard>
    </AppBottomSheet>
  );
}

const styles = StyleSheet.create({
  hero: {
    alignItems: 'center',
    paddingVertical: Spacing.xl,
  },
  iconWrap: {
    width: 72,
    height: 72,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.base,
  },
  emoji: {
    fontSize: 36,
  },
  title: {
    textAlign: 'center',
    marginBottom: Spacing.xs,
  },
  desc: {
    textAlign: 'center',
    maxWidth: 300,
    fontSize: 14,
  },
  footer: {
    gap: Spacing.sm,
  },
});
