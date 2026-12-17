import { Platform } from 'react-native';

import type {
  FocusSessionRecord,
  Habit,
  RewardClaim,
  UserSettings,
} from '@/types/habit';
import { normalizeHabit, normalizeSettings } from '@/db/storage';

export interface BitrackerBackupPayload {
  app: 'bitracker';
  schemaVersion: number;
  exportedAt: string;
  habits: Habit[];
  settings: UserSettings;
  rewardClaims?: RewardClaim[];
  focusSessions?: FocusSessionRecord[];
}

function getFileSystem(): any | null {
  if (Platform.OS === 'web') return null;
  try {
    // Expo SDK 54/55 provides legacy FileSystem helpers under expo-file-system/legacy
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-file-system/legacy');
  } catch {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      return require('expo-file-system');
    } catch {
      return null;
    }
  }
}

export function buildBackupPayload(
  habits: Habit[],
  settings: UserSettings,
  rewardClaims: RewardClaim[] = [],
  focusSessions: FocusSessionRecord[] = []
): string {
  const payload: BitrackerBackupPayload = {
    app: 'bitracker',
    schemaVersion: 3,
    exportedAt: new Date().toISOString(),
    habits,
    settings,
    rewardClaims,
    focusSessions,
  };
  return JSON.stringify(payload, null, 2);
}

function escapeCsvField(value: string | number | undefined | null): string {
  const str = value === undefined || value === null ? '' : String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvExport(habits: Habit[]): string {
  const header = ['date', 'habit_name', 'habit_type', 'status', 'progress', 'target', 'unit', 'note'];
  const rows: string[][] = [header];

  habits.forEach((habit) => {
    const dates = Object.keys(habit.history).sort();
    dates.forEach((date) => {
      const rec = habit.history[date];
      const status = rec.status ?? (rec.completed ? 'completed' : 'partial');
      rows.push([
        date,
        habit.name,
        habit.habitType,
        status,
        String(rec.progress ?? 0),
        String(habit.progressTarget),
        habit.progressUnit,
        rec.note ?? '',
      ]);
    });
  });

  return rows.map((row) => row.map(escapeCsvField).join(',')).join('\n');
}

export function parseAndValidateBackupPayload(
  rawJson: string,
  todayStr: string
): {
  habits: Habit[];
  settings: UserSettings;
  rewardClaims: RewardClaim[];
  focusSessions: FocusSessionRecord[];
  exportedAt?: string;
} {
  const parsed = JSON.parse(rawJson);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid backup file format.');
  }

  // Support v3, v2, and raw { habits, settings } objects
  const rawHabits = Array.isArray(parsed.habits)
    ? parsed.habits
    : Array.isArray(parsed)
      ? parsed
      : null;

  if (!rawHabits) {
    throw new Error('Backup file does not contain a valid habits list.');
  }

  const settings = normalizeSettings(parsed.settings);
  const habits = rawHabits.map((item: any, idx: number) =>
    normalizeHabit(item, todayStr, idx)
  );
  const rewardClaims: RewardClaim[] = Array.isArray(parsed.rewardClaims)
    ? parsed.rewardClaims
    : [];
  const focusSessions: FocusSessionRecord[] = Array.isArray(parsed.focusSessions)
    ? parsed.focusSessions
    : [];

  return {
    habits,
    settings,
    rewardClaims,
    focusSessions,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : undefined,
  };
}

export async function exportBackupFile(
  habits: Habit[],
  settings: UserSettings,
  format: 'json' | 'csv',
  rewardClaims: RewardClaim[] = [],
  focusSessions: FocusSessionRecord[] = []
): Promise<{ success: boolean; message: string }> {
  const content =
    format === 'json'
      ? buildBackupPayload(habits, settings, rewardClaims, focusSessions)
      : buildCsvExport(habits);
  const stamp = new Date().toISOString().slice(0, 10);
  const fileName =
    format === 'json'
      ? `bitracker-backup-${stamp}.json`
      : `bitracker-export-${stamp}.csv`;
  const mimeType = format === 'json' ? 'application/json' : 'text/csv';

  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    return { success: true, message: `Downloaded ${fileName}` };
  }

  const FS = getFileSystem();
  if (!FS || !FS.documentDirectory) {
    return { success: false, message: 'Local file system is unavailable in this build.' };
  }

  const fileUri = `${FS.documentDirectory}${fileName}`;
  await FS.writeAsStringAsync(fileUri, content);

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Sharing = require('expo-sharing');
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(fileUri, {
        mimeType,
        dialogTitle: format === 'json' ? 'Save Bitracker Backup' : 'Export Habits CSV',
      });
      return { success: true, message: `Exported ${fileName}` };
    }
  } catch {
    // Fallback if expo-sharing isn't installed
  }

  return { success: true, message: `Saved locally to ${fileUri}` };
}

export async function pickAndParseBackupFile(
  todayStr: string
): Promise<{
  habits: Habit[];
  settings: UserSettings;
  rewardClaims: RewardClaim[];
  focusSessions: FocusSessionRecord[];
} | null> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const DocumentPicker = require('expo-document-picker');
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }

  const asset = result.assets[0];
  let rawText = '';

  if (Platform.OS === 'web') {
    if (asset.file) {
      rawText = await asset.file.text();
    } else {
      const response = await fetch(asset.uri);
      rawText = await response.text();
    }
  } else {
    const FS = getFileSystem();
    if (!FS) throw new Error('File system module unavailable.');
    rawText = await FS.readAsStringAsync(asset.uri);
  }

  const parsed = parseAndValidateBackupPayload(rawText, todayStr);
  return {
    habits: parsed.habits,
    settings: parsed.settings,
    rewardClaims: parsed.rewardClaims,
    focusSessions: parsed.focusSessions,
  };
}

export async function writeRollingAutoBackup(
  habits: Habit[],
  settings: UserSettings,
  todayStr: string,
  rewardClaims: RewardClaim[] = [],
  focusSessions: FocusSessionRecord[] = []
): Promise<boolean> {
  if (Platform.OS === 'web' || habits.length === 0) return false;
  const FS = getFileSystem();
  if (!FS || !FS.documentDirectory) return false;

  try {
    const dir = `${FS.documentDirectory}backups/`;
    const info = await FS.getInfoAsync(dir);
    if (!info.exists) {
      await FS.makeDirectoryAsync(dir, { intermediates: true });
    }

    const targetPath = `${dir}bitracker-auto-${todayStr}.json`;
    const payload = buildBackupPayload(habits, settings, rewardClaims, focusSessions);
    await FS.writeAsStringAsync(targetPath, payload);

    // Prune older auto-backups beyond 7 snapshots
    const files: string[] = await FS.readDirectoryAsync(dir);
    const autoFiles = files
      .filter((f) => f.startsWith('bitracker-auto-') && f.endsWith('.json'))
      .sort()
      .reverse();

    for (const stale of autoFiles.slice(7)) {
      await FS.deleteAsync(`${dir}${stale}`, { idempotent: true });
    }

    return true;
  } catch (error) {
    console.warn('Rolling auto-backup skipped:', error);
    return false;
  }
}

export async function listAutoBackups(): Promise<{ name: string; uri: string; date: string }[]> {
  if (Platform.OS === 'web') return [];
  const FS = getFileSystem();
  if (!FS || !FS.documentDirectory) return [];

  try {
    const dir = `${FS.documentDirectory}backups/`;
    const info = await FS.getInfoAsync(dir);
    if (!info.exists) return [];

    const files: string[] = await FS.readDirectoryAsync(dir);
    return files
      .filter((f) => f.startsWith('bitracker-auto-') && f.endsWith('.json'))
      .sort()
      .reverse()
      .map((name) => ({
        name,
        uri: `${dir}${name}`,
        date: name.replace('bitracker-auto-', '').replace('.json', ''),
      }));
  } catch {
    return [];
  }
}

export async function restoreFromLocalUri(
  uri: string,
  todayStr: string
): Promise<{
  habits: Habit[];
  settings: UserSettings;
  rewardClaims: RewardClaim[];
  focusSessions: FocusSessionRecord[];
}> {
  const FS = getFileSystem();
  if (!FS) throw new Error('File system module unavailable.');
  const raw = await FS.readAsStringAsync(uri);
  const parsed = parseAndValidateBackupPayload(raw, todayStr);
  return {
    habits: parsed.habits,
    settings: parsed.settings,
    rewardClaims: parsed.rewardClaims,
    focusSessions: parsed.focusSessions,
  };
}
