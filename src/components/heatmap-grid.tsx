import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Spacing, Typography } from '@/constants/theme';
import { useActiveColorScheme, useTheme } from '@/hooks/use-theme';
import { addDays, parseLocalDate } from '@/utils/date';

export interface HeatmapCell {
  dateStr: string;
  intensity: number; // 0 to 1, or -1 for skipped
}

interface HeatmapGridProps {
  cells: HeatmapCell[]; // Ordered chronologically (oldest first)
  accentColor?: string;
  cellSize?: number;
  gap?: number;
  scrollable?: boolean;
  showLegend?: boolean;
  rangeLabel?: string;
}

/**
 * GitHub-style weekly-column tile grid (7 rows Mon..Sun x N weeks).
 */
export function HeatmapGrid({
  cells,
  accentColor,
  cellSize = 12,
  gap = 3,
  scrollable = true,
  showLegend = false,
  rangeLabel,
}: HeatmapGridProps) {
  const scheme = useActiveColorScheme();
  const theme = useTheme();
  const fillAccent = accentColor || theme.primary;

  if (cells.length === 0) return null;

  // Align first cell to Monday (row 0) .. Sunday (row 6)
  const firstDay = parseLocalDate(cells[0].dateStr).getDay();
  const leadingEmpty = firstDay === 0 ? 6 : firstDay - 1;
  const padded: (HeatmapCell | null)[] = [
    ...Array.from({ length: leadingEmpty }, () => null),
    ...cells,
  ];

  const weeks: (HeatmapCell | null)[][] = [];
  for (let i = 0; i < padded.length; i += 7) {
    const col = padded.slice(i, i + 7);
    while (col.length < 7) col.push(null);
    weeks.push(col);
  }

  const emptyColor = scheme === 'dark' ? '#1E222A' : '#E5E7EB';
  const skippedColor = scheme === 'dark' ? '#334155' : '#CBD5E1';

  const getCellColor = (cell: HeatmapCell | null) => {
    if (!cell) return 'transparent';
    if (cell.intensity < 0) return skippedColor;
    if (cell.intensity === 0) return emptyColor;
    if (cell.intensity < 0.4) return fillAccent + '4D';
    if (cell.intensity < 0.8) return fillAccent + '99';
    return fillAccent;
  };

  const gridContent = (
    <View style={[styles.row, { gap }]}>
      {weeks.map((week, wIdx) => (
        <View key={`wk-${wIdx}`} style={[styles.col, { gap }]}>
          {week.map((cell, dIdx) => (
            <View
              key={cell ? cell.dateStr : `pad-${wIdx}-${dIdx}`}
              style={{
                width: cellSize,
                height: cellSize,
                borderRadius: Math.max(2, Math.floor(cellSize / 4)),
                backgroundColor: getCellColor(cell),
              }}
            />
          ))}
        </View>
      ))}
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.gridWithDays}>
        <View style={[styles.dayAxis, { gap }]}>
          {['M', '', 'W', '', 'F', '', 'S'].map((lbl, i) => (
            <View key={i} style={{ height: cellSize, justifyContent: 'center' }}>
              <Text style={[styles.axisText, { color: theme.textSecondary }]}>{lbl}</Text>
            </View>
          ))}
        </View>
        {scrollable ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.scrollWrap}
          >
            {gridContent}
          </ScrollView>
        ) : (
          gridContent
        )}
      </View>

      {showLegend && (
        <View style={styles.legendRow}>
          {rangeLabel ? (
            <Text style={[Typography.micro, { color: theme.textSecondary, marginRight: 'auto' }]}>
              {rangeLabel}
            </Text>
          ) : null}
          <View style={styles.legendItems}>
            <Text style={[Typography.micro, { color: theme.textSecondary }]}>Less</Text>
            <View style={[styles.legendTile, { backgroundColor: emptyColor }]} />
            <View style={[styles.legendTile, { backgroundColor: fillAccent + '4D' }]} />
            <View style={[styles.legendTile, { backgroundColor: fillAccent + '99' }]} />
            <View style={[styles.legendTile, { backgroundColor: fillAccent }]} />
            <Text style={[Typography.micro, { color: theme.textSecondary }]}>More</Text>
            <View style={[styles.legendTile, { backgroundColor: skippedColor, marginLeft: 6 }]} />
            <Text style={[Typography.micro, { color: theme.textSecondary }]}>Skip</Text>
          </View>
        </View>
      )}
    </View>
  );
}

export function buildDateCellsForRange(
  endDateStr: string,
  days: number,
  getIntensity: (dateStr: string) => number
): HeatmapCell[] {
  const result: HeatmapCell[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const dateStr = addDays(endDateStr, -i);
    result.push({ dateStr, intensity: getIntensity(dateStr) });
  }
  return result;
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.sm,
  },
  gridWithDays: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dayAxis: {
    flexDirection: 'column',
  },
  axisText: {
    fontSize: 9,
    fontWeight: '600',
    width: 10,
    textAlign: 'center',
  },
  scrollWrap: {
    paddingVertical: 2,
  },
  row: {
    flexDirection: 'row',
  },
  col: {
    flexDirection: 'column',
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: Spacing.sm,
  },
  legendItems: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendTile: {
    width: 10,
    height: 10,
    borderRadius: 2,
  },
});
