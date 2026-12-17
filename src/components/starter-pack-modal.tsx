import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { AppBottomSheet } from '@/components/ui/app-bottom-sheet';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { Radius, Spacing, Typography } from '@/constants/theme';
import { STARTER_PACKS, type StarterPack } from '@/constants/presets';
import { useHabits } from '@/context/habits-context';
import { useTheme } from '@/hooks/use-theme';
import { formatFrequencyLabel } from '@/utils/date';

interface StarterPackModalProps {
  visible: boolean;
  selectedPack: StarterPack | null;
  onSelectPack: (pack: StarterPack | null) => void;
  onClose: () => void;
  onInstallPack: (pack: StarterPack) => Promise<void>;
}

export function StarterPackModal({
  visible,
  selectedPack,
  onSelectPack,
  onClose,
  onInstallPack,
}: StarterPackModalProps) {
  const theme = useTheme();
  const { habits } = useHabits();
  const existingNames = new Set(habits.map((h) => h.name.trim().toLowerCase()));

  const handleBack = () => {
    if (selectedPack) {
      onSelectPack(null);
    } else {
      onClose();
    }
  };

  const remainingForSelected = selectedPack
    ? selectedPack.habits.filter((h) => !existingNames.has(h.name.trim().toLowerCase()))
    : [];

  return (
    <AppBottomSheet
      visible={visible}
      onClose={handleBack}
      title={selectedPack ? selectedPack.title : 'Starter Packs'}
      subtitle={
        selectedPack
          ? `${selectedPack.audience} · ${selectedPack.habits.length} habits`
          : 'Curated routines — zero duplicates added'
      }
      footer={
        selectedPack ? (
          <View style={styles.footerRow}>
            <AppButton
              label="Back"
              variant="secondary"
              onPress={handleBack}
              style={{ flex: 1 }}
            />
            <AppButton
              label={
                remainingForSelected.length === 0
                  ? 'All Habits Added'
                  : `Add ${remainingForSelected.length} Habit${remainingForSelected.length === 1 ? '' : 's'}`
              }
              variant="primary"
              accentColor={selectedPack.accentColor}
              disabled={remainingForSelected.length === 0}
              onPress={async () => {
                if (remainingForSelected.length === 0) return;
                await onInstallPack({ ...selectedPack, habits: remainingForSelected });
                onSelectPack(null);
                onClose();
              }}
              style={{ flex: 1.6 }}
            />
          </View>
        ) : undefined
      }
    >
      {selectedPack ? (
        <View style={styles.detailWrap}>
          <AppCard subtle style={styles.heroCard}>
            <View
              style={[
                styles.heroIcon,
                { backgroundColor: selectedPack.accentColor + '20' },
              ]}
            >
              <Text style={{ fontSize: 28 }}>{selectedPack.icon}</Text>
            </View>
            <Text style={[Typography.body, { color: theme.textSecondary, textAlign: 'center', fontSize: 14 }]}>
              {selectedPack.description}
            </Text>
          </AppCard>

          <View style={styles.list}>
            {selectedPack.habits.map((h, idx) => {
              const alreadyAdded = existingNames.has(h.name.trim().toLowerCase());
              return (
                <AppCard key={`${h.name}-${idx}`} padding={Spacing.md}>
                  <View style={styles.habitRow}>
                    <Text style={{ fontSize: 22 }}>{h.icon}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={[Typography.cardTitle, { color: theme.textPrimary, fontSize: 15 }]}>
                        {h.name}
                      </Text>
                      <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                        {formatFrequencyLabel(h.frequency)} · {h.progressTarget} {h.progressUnit} ·{' '}
                        {h.timeOfDay}
                      </Text>
                    </View>
                    {alreadyAdded && (
                      <View style={[styles.addedPill, { backgroundColor: theme.successSoft }]}>
                        <Text style={[Typography.micro, { color: theme.success }]}>Added</Text>
                      </View>
                    )}
                  </View>
                </AppCard>
              );
            })}
          </View>
        </View>
      ) : (
        <View style={styles.list}>
          {STARTER_PACKS.map((pack) => {
            const remainingCount = pack.habits.filter(
              (h) => !existingNames.has(h.name.trim().toLowerCase())
            ).length;
            return (
              <TouchableOpacity
                key={pack.id}
                activeOpacity={0.85}
                onPress={() => onSelectPack(pack)}
              >
                <AppCard style={styles.packCard}>
                  <View style={styles.packTop}>
                    <View style={[styles.packIcon, { backgroundColor: pack.accentColor + '1A' }]}>
                      <Text style={{ fontSize: 22 }}>{pack.icon}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[Typography.cardTitle, { color: theme.textPrimary }]}>
                        {pack.title}
                      </Text>
                      <Text style={[Typography.micro, { color: theme.textSecondary }]}>
                        {pack.audience} · {pack.habits.length} habits
                        {remainingCount < pack.habits.length
                          ? ` (${pack.habits.length - remainingCount} added)`
                          : ''}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
                  </View>
                  <Text style={[Typography.body, { color: theme.textSecondary, fontSize: 13 }]}>
                    {pack.description}
                  </Text>
                </AppCard>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </AppBottomSheet>
  );
}

const styles = StyleSheet.create({
  detailWrap: {
    gap: Spacing.base,
  },
  heroCard: {
    alignItems: 'center',
    gap: Spacing.sm,
  },
  heroIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    gap: Spacing.md,
  },
  habitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  addedPill: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: Radius.sm,
  },
  packCard: {
    gap: Spacing.sm,
  },
  packTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  packIcon: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
});
