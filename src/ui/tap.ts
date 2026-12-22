import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** The phone answers a tick with a short, soft knock. Not every phone can. */
export function tap(): void {
  const knock =
    Platform.OS === 'android'
      ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Confirm)
      : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  knock.catch(() => undefined);
}
