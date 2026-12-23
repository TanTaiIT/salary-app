// Thông báo hẹn giờ trên máy (expo-notifications). Chỉ dùng thông báo cục bộ: không cần server, đăng nhập hay mạng.
// Bản web dùng notifications.web.ts.
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { DOW_LABELS } from '@/data/month';
import { formatDayMonth } from '@/lib/format';
import { dayOfWeek } from '@/payroll/index.ts';

import type { Reminder } from './plan';

export const REMINDERS_SUPPORTED = true;

const CHANNEL_ID = 'work-reminder';
const idOf = (r: Reminder) => `work-reminder:${r.date}`;

/** Android 13 trở lên chỉ hỏi quyền khi app đã có ít nhất một kênh thông báo. */
async function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Nhắc chấm công',
    // eslint-disable-next-line import/namespace -- lint không lần được "export *" của thư viện; tsc có kiểm tra
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

export async function hasReminderPermission(): Promise<boolean> {
  return (await Notifications.getPermissionsAsync()).granted;
}

/** Hỏi quyền gửi thông báo nếu chưa có. Trả false khi người dùng từ chối hoặc đã chặn trong cài đặt máy. */
export async function requestReminderPermission(): Promise<boolean> {
  await ensureChannel();
  if (await hasReminderPermission()) return true;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** Thay toàn bộ lời nhắc đã hẹn bằng danh sách này. */
export async function setReminders(reminders: Reminder[]): Promise<void> {
  const wanted = new Set(reminders.map(idOf));
  for (const { identifier } of await Notifications.getAllScheduledNotificationsAsync()) {
    if (!wanted.has(identifier)) await Notifications.cancelScheduledNotificationAsync(identifier);
  }
  if (reminders.length === 0) return;
  await ensureChannel();
  // Hẹn lại cả lời nhắc đã có (trùng id thì ghi đè): giờ nhắc có thể đã đổi, và Android xóa hẹn giờ khi app bị buộc dừng
  for (const r of reminders) {
    await Notifications.scheduleNotificationAsync({
      identifier: idOf(r),
      content: {
        title: 'Hôm nay bạn đã chấm công chưa?',
        body: `Chạm để ghi giờ làm ${DOW_LABELS[dayOfWeek(r.date)]}, ${formatDayMonth(r.date)}.`,
        data: { date: r.date },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: CHANNEL_ID },
    });
  }
}

/** Gọi `open` với ngày công của lời nhắc người dùng chạm vào, kể cả lần chạm đã mở app. Trả hàm hủy đăng ký. */
export function onReminderOpened(open: (date: string) => void): () => void {
  const handle = (response: Notifications.NotificationResponse | null) => {
    const date = response?.notification.request.content.data?.date;
    if (typeof date !== 'string') return;
    // Không xóa thì lần nạp lại app sau vẫn nhận lại lần chạm cũ
    Notifications.clearLastNotificationResponse();
    open(date);
  };
  handle(Notifications.getLastNotificationResponse());
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  return () => sub.remove();
}
