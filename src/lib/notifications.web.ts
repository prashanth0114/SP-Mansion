import type { Reminder } from './reminders';

/** Browsers cannot schedule local notifications, so reminders are phone only. */
export async function askPermission() { return false; }
export async function scheduleReminders(_plan: Reminder[]) {}
export async function clearReminders() {}
export async function sendTest() {
  throw new Error('Reminders work in the phone app only.');
}
