import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useActiveColorScheme } from '@/hooks/use-theme';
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
}

/**
 * GitHub-style weekly-column tile grid (7 rows Mon..Sun x N weeks).
 */
export function HeatmapGrid({
  cells,
  accentColor = '#10b981',
  cellSize = 12,
  gap = 3,
  scrollable = true,
}: HeatmapGridProps) {
  const scheme = useActiveColorScheme();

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

  const emptyColor = scheme === 'dark' ? '#26282c' : '#e5e7eb';
  const skippedColor = scheme === 'dark' ? '#3f3f46' : '#cbd5e1';

  const getCellColor = (cell: HeatmapCell | null) => {
    if (!cell) return 'transparent';
    if (cell.intensity < 0) return skippedColor;
    if (cell.intensity === 0) return emptyColor;
    if (cell.intensity < 0.4) return accentColor + '44';
    if (cell.intensity < 0.8) return accentColor + '99';
    return accentColor;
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

  if (!scrollable) return gridContent;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.scrollWrap}
    >
      {gridContent}
    </ScrollView>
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
  scrollWrap: {
    paddingVertical: 2,
  },
  row: {
    flexDirection: 'row',
  },
  col: {
    flexDirection: 'column',
  },
});
