import { Platform } from 'react-native';

let Haptics: any = null;
if (Platform.OS !== 'web') {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    Haptics = require('expo-haptics');
  } catch {
    // expo-haptics not installed in this environment
  }
}

export async function triggerLightHaptic(enabled: boolean = true): Promise<void> {
  if (!enabled || Platform.OS === 'web' || !Haptics) return;
  try {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  } catch {
    // Ignore unsupported haptic devices
  }
}

export async function triggerSuccessHaptic(enabled: boolean = true): Promise<void> {
  if (!enabled || Platform.OS === 'web' || !Haptics) return;
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  } catch {
    // Ignore unsupported haptic devices
  }
}

export async function triggerWarningHaptic(enabled: boolean = true): Promise<void> {
  if (!enabled || Platform.OS === 'web' || !Haptics) return;
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  } catch {
    // Ignore unsupported haptic devices
  }
}
