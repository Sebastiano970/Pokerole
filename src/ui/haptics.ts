// Vibrazione: passa tutta da qui, così l'interruttore in Impostazioni → Suoni e vibrazione vale ovunque
import * as Haptics from 'expo-haptics';
import { livePrefs } from '../core/prefs';

export const ImpactStyle = Haptics.ImpactFeedbackStyle;
export const NotifyType = Haptics.NotificationFeedbackType;

export function impact(s: Haptics.ImpactFeedbackStyle = Haptics.ImpactFeedbackStyle.Light) {
  if (!livePrefs().vib) return;
  Haptics.impactAsync(s).catch(() => {});
}
export function notify(t: Haptics.NotificationFeedbackType = Haptics.NotificationFeedbackType.Success) {
  if (!livePrefs().vib) return;
  Haptics.notificationAsync(t).catch(() => {});
}
