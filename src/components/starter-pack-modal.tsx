import React from 'react';
import { Modal, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { STARTER_PACKS, type StarterPack } from '@/constants/presets';
import { Spacing } from '@/constants/theme';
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

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleBack}>
      <View style={styles.overlay}>
        <ThemedView type="background" style={styles.sheet}>
          <View style={styles.header}>
            <TouchableOpacity
              onPress={handleBack}
              style={[styles.backBtn, { backgroundColor: theme.backgroundElement }]}
            >
              <Ionicons name="chevron-back" size={18} color={theme.text} />
              <ThemedText style={styles.backBtnText}>Back</ThemedText>
            </TouchableOpacity>
            <ThemedText style={styles.title} numberOfLines={1}>
              {selectedPack ? selectedPack.title : 'Starter Packages'}
            </ThemedText>
            <TouchableOpacity onPress={onClose} style={styles.closeIconBtn}>
              <Ionicons name="close-circle" size={24} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            {selectedPack ? (
              <View style={styles.detailWrap}>
                <View style={styles.packHero}>
                  <View
                    style={[
                      styles.heroIcon,
                      { backgroundColor: selectedPack.accentColor + '20' },
                    ]}
                  >
                    <ThemedText style={{ fontSize: 28 }}>{selectedPack.icon}</ThemedText>
                  </View>
                  <ThemedText themeColor="textSecondary" style={styles.heroAudience}>
                    {selectedPack.audience} • {selectedPack.habits.length} habits included
                  </ThemedText>
                  <ThemedText themeColor="textSecondary" style={styles.heroDesc}>
                    {selectedPack.description}
                  </ThemedText>
                </View>

                <View style={styles.itemsList}>
                  {selectedPack.habits.map((h, idx) => {
                    const alreadyAdded = existingNames.has(h.name.trim().toLowerCase());
                    return (
                      <ThemedView
                        key={`${h.name}-${idx}`}
                        type="backgroundElement"
                        style={styles.habitRow}
                      >
                        <ThemedText style={{ fontSize: 22 }}>{h.icon}</ThemedText>
                        <View style={{ flex: 1 }}>
                          <ThemedText style={styles.habitRowTitle}>{h.name}</ThemedText>
                          <ThemedText themeColor="textSecondary" style={styles.habitRowMeta}>
                            {formatFrequencyLabel(h.frequency)} • {h.progressTarget} {h.progressUnit} •{' '}
                            {h.timeOfDay}
                          </ThemedText>
                        </View>
                        {alreadyAdded && (
                          <View style={[styles.addedPill, { backgroundColor: '#10b98120' }]}>
                            <ThemedText style={styles.addedPillText}>Added</ThemedText>
                          </View>
                        )}
                      </ThemedView>
                    );
                  })}
                </View>

                <View style={styles.footerBtns}>
                  <TouchableOpacity
                    onPress={handleBack}
                    style={[styles.secondaryBtn, { backgroundColor: theme.backgroundElement }]}
                  >
                    <ThemedText style={styles.secondaryBtnText}>Back</ThemedText>
                  </TouchableOpacity>

                  {(() => {
                    const remaining = selectedPack.habits.filter(
                      (h) => !existingNames.has(h.name.trim().toLowerCase())
                    );
                    const allAdded = remaining.length === 0;
                    return (
                      <TouchableOpacity
                        disabled={allAdded}
                        onPress={async () => {
                          await onInstallPack({ ...selectedPack, habits: remaining });
                          onClose();
                        }}
                        style={[
                          styles.installBtn,
                          { backgroundColor: allAdded ? '#94a3b8' : selectedPack.accentColor },
                        ]}
                      >
                        <ThemedText style={styles.installBtnText}>
                          {allAdded ? 'Already Added' : `Add ${remaining.length} Habit${remaining.length === 1 ? '' : 's'}`}
                        </ThemedText>
                      </TouchableOpacity>
                    );
                  })()}
                </View>
              </View>
            ) : (
              <View style={styles.itemsList}>
                {STARTER_PACKS.map((pack) => (
                  <TouchableOpacity
                    key={pack.id}
                    activeOpacity={0.85}
                    onPress={() => onSelectPack(pack)}
                  >
                    <ThemedView type="backgroundElement" style={styles.packListCard}>
                      <View
                        style={[
                          styles.packListIcon,
                          { backgroundColor: pack.accentColor + '20' },
                        ]}
                      >
                        <ThemedText style={{ fontSize: 22 }}>{pack.icon}</ThemedText>
                      </View>
                      <View style={{ flex: 1 }}>
                        <ThemedText style={styles.habitRowTitle}>{pack.title}</ThemedText>
                        <ThemedText themeColor="textSecondary" style={styles.habitRowMeta}>
                          {pack.audience} • {pack.habits.length} habits
                        </ThemedText>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
                    </ThemedView>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </ScrollView>
        </ThemedView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: Spacing.four, maxHeight: '88%' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.three },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  backBtnText: { fontSize: 13, fontWeight: '700' },
  title: { fontSize: 16, fontWeight: '800', flex: 1, textAlign: 'center', marginHorizontal: Spacing.two },
  closeIconBtn: { padding: 2 },
  detailWrap: { gap: Spacing.three, paddingBottom: Spacing.three },
  packHero: { alignItems: 'center', gap: 6 },
  heroIcon: { width: 58, height: 58, borderRadius: 18, justifyContent: 'center', alignItems: 'center' },
  heroAudience: { fontSize: 12, fontWeight: '700' },
  heroDesc: { fontSize: 13, textAlign: 'center', lineHeight: 18 },
  itemsList: { gap: Spacing.two, paddingBottom: Spacing.three },
  habitRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Spacing.three, borderRadius: 16 },
  habitRowTitle: { fontSize: 14, fontWeight: '700' },
  habitRowMeta: { fontSize: 11, fontWeight: '600', marginTop: 2 },
  addedPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  addedPillText: { fontSize: 10, fontWeight: '800', color: '#10b981' },
  packListCard: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Spacing.three, borderRadius: 18 },
  packListIcon: { width: 44, height: 44, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  footerBtns: { flexDirection: 'row', gap: Spacing.two, marginTop: Spacing.one },
  secondaryBtn: { flex: 1, height: 48, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  secondaryBtnText: { fontSize: 14, fontWeight: '700' },
  installBtn: { flex: 1.6, height: 48, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  installBtnText: { color: '#ffffff', fontSize: 14, fontWeight: '700' },
});
