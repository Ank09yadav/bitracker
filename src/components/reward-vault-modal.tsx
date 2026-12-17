import React, { useState } from 'react';
import { StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { AppBottomSheet } from '@/components/ui/app-bottom-sheet';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppInput } from '@/components/ui/app-input';
import { EmptyState } from '@/components/ui/empty-state';
import { useToast } from '@/components/ui/toast-banner';
import { Radius, Spacing, Typography } from '@/constants/theme';
import { useHabits } from '@/context/habits-context';
import { useTheme } from '@/hooks/use-theme';

interface RewardVaultModalProps {
  visible: boolean;
  onClose: () => void;
}

export function RewardVaultModal({ visible, onClose }: RewardVaultModalProps) {
  const theme = useTheme();
  const { showToast } = useToast();
  const {
    readyRewards,
    claimedRewards,
    settings,
    updateSettings,
    claimReward,
  } = useHabits();

  const [tab, setTab] = useState<'ready' | 'history'>('ready');
  const [editingSweep, setEditingSweep] = useState(false);
  const [sweepTitle, setSweepTitle] = useState(settings.dailySweepReward.title);
  const [sweepIcon, setSweepIcon] = useState(settings.dailySweepReward.icon);

  const handleSaveSweep = async () => {
    await updateSettings({
      dailySweepReward: {
        ...settings.dailySweepReward,
        title: sweepTitle.trim() || 'Watch a favorite movie guilt-free',
        icon: sweepIcon.trim() || '🎬',
      },
    });
    setEditingSweep(false);
    showToast({ message: 'Daily Sweep reward saved', tone: 'success' });
  };

  return (
    <AppBottomSheet
      visible={visible}
      onClose={onClose}
      title="Treat Vault"
      subtitle="Real-world rewards unlocked by your consistency"
      headerLeft={
        <View style={[styles.headerBadge, { backgroundColor: theme.rewardSoft }]}>
          <Ionicons name="gift" size={18} color={theme.reward} />
        </View>
      }
    >
      <View style={styles.body}>
        {/* Daily Sweep Reward Config */}
        <AppCard subtle style={styles.sweepCard}>
          <View style={styles.sweepTop}>
            <Text style={{ fontSize: 22 }}>{settings.dailySweepReward.icon || '🎬'}</Text>
            <View style={{ flex: 1 }}>
              <Text style={[Typography.cardTitle, { color: theme.textPrimary, fontSize: 15 }]}>
                100% Daily Sweep Reward
              </Text>
              <Text style={[Typography.micro, { color: theme.textSecondary }]} numberOfLines={1}>
                {settings.dailySweepReward.enabled
                  ? settings.dailySweepReward.title
                  : 'Unlock a treat when all habits today finish'}
              </Text>
            </View>
            <Switch
              value={settings.dailySweepReward.enabled}
              onValueChange={(enabled) =>
                updateSettings({
                  dailySweepReward: { ...settings.dailySweepReward, enabled },
                })
              }
              trackColor={{ false: theme.border, true: theme.reward }}
            />
          </View>

          {editingSweep ? (
            <View style={styles.sweepForm}>
              <View style={styles.sweepInputs}>
                <AppInput
                  value={sweepIcon}
                  onChangeText={setSweepIcon}
                  containerStyle={{ width: 68 }}
                  style={{ textAlign: 'center', fontSize: 20 }}
                />
                <AppInput
                  value={sweepTitle}
                  onChangeText={setSweepTitle}
                  placeholder="Reward when all daily habits finish"
                  containerStyle={{ flex: 1 }}
                />
              </View>
              <View style={styles.sweepBtns}>
                <AppButton
                  label="Cancel"
                  variant="secondary"
                  compact
                  onPress={() => setEditingSweep(false)}
                  style={{ flex: 1 }}
                />
                <AppButton
                  label="Save"
                  variant="primary"
                  accentColor={theme.reward}
                  compact
                  onPress={handleSaveSweep}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          ) : (
            <TouchableOpacity
              onPress={() => {
                setSweepTitle(settings.dailySweepReward.title);
                setSweepIcon(settings.dailySweepReward.icon);
                setEditingSweep(true);
              }}
            >
              <Text style={[Typography.micro, { color: theme.reward }]}>
                Edit Daily Sweep reward
              </Text>
            </TouchableOpacity>
          )}
        </AppCard>

        {/* Segmented Control */}
        <View style={[styles.segmented, { backgroundColor: theme.subtle }]}>
          <TouchableOpacity
            onPress={() => setTab('ready')}
            style={[
              styles.segBtn,
              tab === 'ready' && { backgroundColor: theme.surface },
            ]}
          >
            <Text
              style={[
                Typography.meta,
                { color: tab === 'ready' ? theme.textPrimary : theme.textSecondary },
              ]}
            >
              Ready to Claim ({readyRewards.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setTab('history')}
            style={[
              styles.segBtn,
              tab === 'history' && { backgroundColor: theme.surface },
            ]}
          >
            <Text
              style={[
                Typography.meta,
                { color: tab === 'history' ? theme.textPrimary : theme.textSecondary },
              ]}
            >
              Claimed History ({claimedRewards.length})
            </Text>
          </TouchableOpacity>
        </View>

        {tab === 'ready' ? (
          readyRewards.length === 0 ? (
            <EmptyState
              icon={<Ionicons name="gift-outline" size={26} color={theme.reward} />}
              iconBgColor={theme.rewardSoft}
              title="No rewards waiting yet"
              description="Attach a personal reward when creating or editing any habit—complete it to unlock your treat."
            />
          ) : (
            <View style={styles.list}>
              {readyRewards.map((item) => (
                <AppCard key={item.id} style={styles.claimCard}>
                  <View style={styles.claimRow}>
                    <View style={[styles.claimIcon, { backgroundColor: theme.rewardSoft }]}>
                      <Text style={{ fontSize: 22 }}>{item.rewardIcon || '🎁'}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[Typography.cardTitle, { color: theme.textPrimary }]}>
                        {item.rewardTitle}
                      </Text>
                      <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                        From {item.habitName} · {item.earnedDate}
                      </Text>
                    </View>
                    <AppButton
                      label="Claim"
                      variant="primary"
                      accentColor={theme.reward}
                      compact
                      onPress={async () => {
                        await claimReward(item.id);
                        showToast({ message: `Claimed "${item.rewardTitle}"`, tone: 'success' });
                      }}
                    />
                  </View>
                </AppCard>
              ))}
            </View>
          )
        ) : claimedRewards.length === 0 ? (
          <EmptyState
            icon={<Ionicons name="trophy-outline" size={26} color={theme.textSecondary} />}
            iconBgColor={theme.subtle}
            title="No claimed rewards yet"
            description="Claimed treats appear here with the habit and timestamp so you can celebrate your consistency."
          />
        ) : (
          <View style={styles.list}>
            {claimedRewards.map((item) => (
              <AppCard key={item.id} style={styles.claimCard}>
                <View style={styles.claimRow}>
                  <View style={[styles.claimIcon, { backgroundColor: theme.successSoft }]}>
                    <Text style={{ fontSize: 20 }}>{item.rewardIcon || '🎁'}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[Typography.cardTitle, { color: theme.textPrimary }]}>
                      {item.rewardTitle}
                    </Text>
                    <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                      {item.habitName} · Claimed{' '}
                      {item.claimedAt
                        ? new Date(item.claimedAt).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            hour: 'numeric',
                            minute: '2-digit',
                          })
                        : item.earnedDate}
                    </Text>
                  </View>
                  <Ionicons name="checkmark-circle" size={20} color={theme.success} />
                </View>
              </AppCard>
            ))}
          </View>
        )}
      </View>
    </AppBottomSheet>
  );
}

const styles = StyleSheet.create({
  headerBadge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    gap: Spacing.base,
  },
  sweepCard: {
    gap: Spacing.sm,
  },
  sweepTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  sweepForm: {
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  sweepInputs: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  sweepBtns: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  segmented: {
    flexDirection: 'row',
    borderRadius: Radius.md,
    padding: 4,
    gap: 4,
  },
  segBtn: {
    flex: 1,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.sm,
    alignItems: 'center',
  },
  list: {
    gap: Spacing.sm,
  },
  claimCard: {
    padding: Spacing.md,
  },
  claimRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  claimIcon: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
