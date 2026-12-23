// Tính các lần nhắc chấm công sắp tới (hàm thuần). Hẹn sẵn từng ngày thay vì lặp hằng ngày, để bỏ được ngày đã
// ghi công; app tính lại mỗi khi dữ liệu đổi hoặc được mở (src/reminders/tasks.tsx).
import { todayKst } from '@/data/month';
import type { ReminderSettings, WorkDayRecord } from '@/data/types';
import { addDays, dayOfWeek } from '@/payroll/index.ts';

/** Hẹn trước chừng này ngày. Không mở app lâu hơn thì thôi nhắc. iOS chỉ giữ 64 thông báo hẹn sẵn mỗi app. */
export const REMINDER_DAYS = 14;

export interface Reminder {
  /** Ngày công cần ghi, "YYYY-MM-DD" giờ Hàn Quốc */
  date: string;
  /** Lúc hiện thông báo (ms) */
  at: number;
}

export function planReminders(
  { enabled, time, weekdays }: ReminderSettings,
  workDays: readonly Pick<WorkDayRecord, 'date' | 'deletedAt'>[],
  now: number,
): Reminder[] {
  if (!enabled) return [];
  // Ghi công ở bất kỳ nơi làm nào cũng tính là đã chấm; ngày chỉ có ghi chú ("Nghỉ ốm") cũng vậy
  const logged = new Set(workDays.filter((d) => d.deletedAt === null).map((d) => d.date));
  const today = todayKst(now);
  return Array.from({ length: REMINDER_DAYS }, (_, i) => addDays(today, i))
    .filter((date) => weekdays.includes(dayOfWeek(date)) && !logged.has(date))
    .map((date) => ({ date, at: Date.parse(`${date}T${time}:00+09:00`) }))
    .filter((r) => r.at > now);
}

/** Giờ người dùng gõ: "7", "7:30", "07.30", "7h30" → "07:30"; không hợp lệ thì null. */
export function parseTime(text: string): string | null {
  const m = /^(\d{1,2})(?:[:.,h](\d{2}))?$/i.exec(text.trim());
  if (!m || Number(m[1]) > 23 || Number(m[2] ?? 0) > 59) return null;
  return `${m[1].padStart(2, '0')}:${m[2] ?? '00'}`;
}

/** "23:30" + 30 phút → "00:00" */
export function shiftTime(time: string, minutes: number): string {
  const [h, m] = time.split(':').map(Number);
  const total = (h * 60 + m + minutes + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}
