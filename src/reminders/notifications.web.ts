// Bản web chỉ để xem thử: expo-notifications không hẹn giờ được trên trình duyệt nên không có nhắc chấm công.
import type { Reminder } from './plan';

export const REMINDERS_SUPPORTED = false;

export const hasReminderPermission = async (): Promise<boolean> => false;
export const requestReminderPermission = async (): Promise<boolean> => false;
export async function setReminders(_reminders: Reminder[]): Promise<void> {}
export const onReminderOpened = (_open: (date: string) => void) => () => {};
