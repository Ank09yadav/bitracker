import { NativeModules, Platform } from 'react-native';

export interface NoShortsNativeState {
  enabled: boolean;
  allowanceLimit: number;
  watchedCount: number;
  blockedCount: number;
  serviceEnabled: boolean;
}

interface NativeNoShortsModule {
  setEnabled: (enabled: boolean) => Promise<boolean>;
  setAllowance: (limit: number) => Promise<boolean>;
  getState: () => Promise<NoShortsNativeState>;
  isServiceEnabled: () => Promise<boolean>;
  openAccessibilitySettings: () => Promise<boolean>;
  getBlockedCount: () => Promise<number>;
}

const NativeBlocker: NativeNoShortsModule | undefined =
  Platform.OS === 'android' ? NativeModules.NoShortsBlocker : undefined;

export function isNoShortsNativeSupported(): boolean {
  return Platform.OS === 'android' && Boolean(NativeBlocker);
}

export async function syncNoShortsEnabled(enabled: boolean): Promise<boolean> {
  if (!NativeBlocker) return false;
  try {
    return await NativeBlocker.setEnabled(enabled);
  } catch (error) {
    console.warn('Failed to update NoShortsBlocker state:', error);
    return false;
  }
}

export async function setNoShortsAllowance(limit: number): Promise<boolean> {
  if (!NativeBlocker) return false;
  try {
    return await NativeBlocker.setAllowance(Math.max(0, Math.round(limit)));
  } catch (error) {
    console.warn('Failed to set NoShortsBlocker allowance:', error);
    return false;
  }
}

export async function getNoShortsState(): Promise<NoShortsNativeState | null> {
  if (!NativeBlocker) return null;
  try {
    return await NativeBlocker.getState();
  } catch {
    return null;
  }
}

export async function isNoShortsAccessibilityActive(): Promise<boolean> {
  if (!NativeBlocker) return false;
  try {
    return await NativeBlocker.isServiceEnabled();
  } catch {
    return false;
  }
}

export async function openNoShortsAccessibilitySettings(): Promise<boolean> {
  if (!NativeBlocker) return false;
  try {
    return await NativeBlocker.openAccessibilitySettings();
  } catch (error) {
    console.warn('Unable to open Accessibility Settings:', error);
    return false;
  }
}

export async function getNoShortsBlockedCount(): Promise<number> {
  if (!NativeBlocker) return 0;
  try {
    return await NativeBlocker.getBlockedCount();
  } catch {
    return 0;
  }
}
