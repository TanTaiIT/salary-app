// Nhắc chấm công gắn với vòng đời app: hẹn lại khi dữ liệu hay cài đặt đổi và khi quay lại app, mở bảng chấm công
// khi người dùng chạm vào thông báo.
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useDataStore } from '@/data/store';
import { openDay, useUiStore } from '@/data/ui-store';

import { onReminderOpened, REMINDERS_SUPPORTED } from './notifications';
import { refreshReminders } from './refresh';

export function ReminderTasks() {
  const ready = useDataStore((s) => s.ready);
  const reminder = useDataStore((s) => s.settings.reminder);
  const workDays = useDataStore((s) => s.workDays);

  useEffect(() => {
    if (ready && REMINDERS_SUPPORTED) refreshReminders();
  }, [ready, reminder, workDays]);

  // Chờ dữ liệu trên máy nạp xong: bảng chấm công mở sớm hơn sẽ hiện trống dù ngày đó đã có công
  useEffect(() => {
    if (!ready || !REMINDERS_SUPPORTED) return;
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshReminders();
    });
    const off = onReminderOpened((date) => {
      // Đang nhập dở một ngày thì giữ nguyên, đổi ngày sẽ mất phần chưa lưu
      if (!useUiStore.getState().editingDate) openDay(date);
    });
    return () => {
      app.remove();
      off();
    };
  }, [ready]);

  return null;
}
