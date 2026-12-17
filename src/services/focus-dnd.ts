import { NativeModules, Platform } from 'react-native';

export interface FocusDndStatus {
  supported: boolean;
  granted: boolean;
  currentFilter: number;
  isDndActive: boolean;
  hasSessionOverride: boolean;
}

interface NativeFocusDndModule {
  getDndStatus: () => Promise<FocusDndStatus>;
  openDndPolicySettings: () => Promise<boolean>;
  enableFocusDnd: () => Promise<{ granted: boolean; applied: boolean; previousFilter?: number }>;
  restoreDnd: () => Promise<boolean>;
}

const NativeFocusDnd: NativeFocusDndModule | undefined =
  Platform.OS === 'android' ? NativeModules.FocusDnd : undefined;

export function isFocusDndNativeSupported(): boolean {
  return Platform.OS === 'android' && Boolean(NativeFocusDnd);
}

export async function getFocusDndStatus(): Promise<FocusDndStatus> {
  if (!NativeFocusDnd) {
    return {
      supported: false,
      granted: false,
      currentFilter: 1,
      isDndActive: false,
      hasSessionOverride: false,
    };
  }
  try {
    return await NativeFocusDnd.getDndStatus();
  } catch {
    return {
      supported: false,
      granted: false,
      currentFilter: 1,
      isDndActive: false,
      hasSessionOverride: false,
    };
  }
}

export async function openFocusDndSettings(): Promise<boolean> {
  if (!NativeFocusDnd) return false;
  try {
    return await NativeFocusDnd.openDndPolicySettings();
  } catch {
    return false;
  }
}

export async function enableFocusDnd(): Promise<{ granted: boolean; applied: boolean }> {
  if (!NativeFocusDnd) return { granted: false, applied: false };
  try {
    return await NativeFocusDnd.enableFocusDnd();
  } catch {
    return { granted: false, applied: false };
  }
}

export async function restoreFocusDnd(): Promise<boolean> {
  if (!NativeFocusDnd) return false;
  try {
    return await NativeFocusDnd.restoreDnd();
  } catch {
    return false;
  }
}
