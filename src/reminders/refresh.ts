// Hẹn lại lời nhắc theo dữ liệu hiện tại. Mỗi lúc chỉ một lần chạy; gọi trong lúc đang chạy thì chạy lại ngay sau đó,
// để lịch luôn khớp dữ liệu mới nhất (cùng cách với syncNow).
import { getData } from '@/data/store';

import { setReminders } from './notifications';
import { planReminders } from './plan';

let running: Promise<void> | null = null;
let again = false;

export function refreshReminders(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        const { settings, workDays } = getData();
        await setReminders(planReminders(settings.reminder, workDays, Date.now()));
      } while (again);
    } catch (err) {
      console.warn('[nhắc chấm công] hẹn giờ thất bại', err);
    } finally {
      running = null;
    }
  })();
  return running;
}
