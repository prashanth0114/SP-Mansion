import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { Reminder } from './reminders';

const CHANNEL = 'rent';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

export async function askPermission(): Promise<boolean> {
  // Android shows the permission prompt only once a channel exists.
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Rent reminders',
      importance: Notifications.AndroidImportance.HIGH,
      // Names and amounts stay hidden on a locked phone.
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
    });
  }
  const now = await Notifications.getPermissionsAsync();
  if (now.granted) return true;
  return now.canAskAgain ? (await Notifications.requestPermissionsAsync()).granted : false;
}

// Runs queue up, so two quick changes cannot leave duplicate reminders behind.
let queue: Promise<unknown> = Promise.resolve();
const enqueue = (work: () => Promise<void>) => (queue = queue.then(work, work));

export function scheduleReminders(plan: Reminder[]) {
  return enqueue(async () => {
    const allowed = await askPermission();
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (!allowed) return;
    for (const r of plan) {
      await Notifications.scheduleNotificationAsync({
        content: { title: r.title, body: r.body },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: CHANNEL },
      });
    }
  });
}

export const clearReminders = () => enqueue(() => Notifications.cancelAllScheduledNotificationsAsync());

export async function sendTest() {
  if (!(await askPermission())) throw new Error('Notifications are off. Turn them on for Illam in your phone settings.');
  await Notifications.scheduleNotificationAsync({
    content: { title: 'Reminders are working', body: 'You will hear from Illam when rent is due.' },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 2, channelId: CHANNEL },
  });
}
