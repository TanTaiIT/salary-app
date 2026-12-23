import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, mock, test } from 'node:test';

import { Platform } from 'react-native';

import * as actions from '@/data/actions';
import { storage } from '@/data/storage';
import { getData, writeSettings } from '@/data/store';
import { DEFAULT_SETTINGS, type ReminderSettings } from '@/data/types';
import { onReminderOpened, requestReminderPermission, setReminders } from '@/reminders/notifications';
import { parseTime, planReminders, shiftTime } from '@/reminders/plan';
import { refreshReminders } from '@/reminders/refresh';

interface Request {
  identifier: string;
  content: { body: string; data: { date: string } };
  trigger: { type: string; date: number; channelId: string };
}
const { fake } = (await import('expo-notifications')) as unknown as {
  fake: {
    scheduled: Map<string, Request>;
    calls: string[];
    granted: boolean;
    answer: boolean;
    last: unknown;
    listener: ((r: unknown) => void) | null;
  };
};

/** Thứ Tư 23/12/2026, 10:00 giờ Hàn Quốc */
const NOW = Date.parse('2026-12-23T10:00:00+09:00');
const ON: ReminderSettings = { enabled: true, time: '20:00', weekdays: [1, 2, 3, 4, 5] };
const day = (date: string, deletedAt: string | null = null) => ({ date, deletedAt });
const dates = (list: { date: string }[]) => list.map((r) => r.date);

describe('Tính lịch nhắc', () => {
  test('mặc định tắt; bật thì nhắc 20:00 giờ Hàn Quốc các ngày T2–T6 trong 14 ngày tới', () => {
    assert.equal(DEFAULT_SETTINGS.reminder.enabled, false);
    assert.deepEqual(planReminders(DEFAULT_SETTINGS.reminder, [], NOW), []);
    const plan = planReminders(ON, [], NOW);
    assert.deepEqual(dates(plan), [
      '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-28', '2026-12-29',
      '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-04', '2027-01-05',
    ]);
    assert.equal(new Date(plan[0].at).toISOString(), '2026-12-23T11:00:00.000Z');
  });

  test('bỏ ngày đã có ngày công; ngày công đã xóa thì vẫn nhắc', () => {
    const plan = planReminders(ON, [day('2026-12-23'), day('2026-12-24', '2026-12-22T00:00:00.000Z')], NOW);
    assert.deepEqual(dates(plan).slice(0, 2), ['2026-12-24', '2026-12-25']);
  });

  test('đã qua giờ nhắc hôm nay thì bắt đầu từ ngày sau', () => {
    const at20 = Date.parse('2026-12-23T20:00:00+09:00');
    assert.equal(planReminders(ON, [], at20 - 1)[0].date, '2026-12-23');
    assert.equal(planReminders(ON, [], at20)[0].date, '2026-12-24');
  });

  test('"hôm nay" tính theo giờ Hàn Quốc, không theo UTC', () => {
    const after = Date.parse('2026-12-24T01:00:00+09:00'); // UTC vẫn là 23/12
    const plan = dates(planReminders({ ...ON, weekdays: [0, 1, 2, 3, 4, 5, 6] }, [], after));
    assert.equal(plan.length, 14);
    assert.deepEqual([plan[0], plan.at(-1)], ['2026-12-24', '2027-01-06']);
  });

  test('không chọn thứ nào thì không nhắc', () => {
    assert.deepEqual(planReminders({ ...ON, weekdays: [] }, [], NOW), []);
  });
});

describe('Nhập giờ nhắc', () => {
  test('nhận nhiều cách gõ, từ chối giờ sai', () => {
    for (const [text, time] of [['7', '07:00'], ['7:30', '07:30'], ['07.30', '07:30'], ['7h30', '07:30'], [' 23:59 ', '23:59']]) {
      assert.equal(parseTime(text), time);
    }
    for (const bad of ['', '24', '24:00', '7:60', '7:3', 'abc', '-1']) assert.equal(parseTime(bad), null, bad);
  });

  test('tăng giảm 30 phút, qua nửa đêm thì quay vòng', () => {
    assert.equal(shiftTime('20:00', 30), '20:30');
    assert.equal(shiftTime('23:30', 30), '00:00');
    assert.equal(shiftTime('00:00', -30), '23:30');
  });
});

describe('Hẹn thông báo trên máy', () => {
  beforeEach(async () => {
    (Platform as { OS: string }).OS = 'android';
    mock.timers.enable({ apis: ['Date'], now: NOW });
    Object.assign(fake, { scheduled: new Map(), calls: [], granted: true, answer: true, last: null, listener: null });
    mock.method(storage, 'load', async () => ({ jobs: [], workDays: [], weeklyPays: [], kv: {} }));
    await actions.initData();
  });
  afterEach(() => {
    mock.timers.reset();
    mock.restoreAll();
  });

  const scheduled = () => [...fake.scheduled.values()].map((r) => r.content.data.date).sort();

  test('nội dung, giờ và kênh của thông báo', async () => {
    await setReminders([{ date: '2026-12-23', at: 123 }]);
    const [r] = fake.scheduled.values();
    assert.equal(r.content.body, 'Chạm để ghi giờ làm T4, 23/12.');
    assert.deepEqual(r.trigger, { type: 'date', date: 123, channelId: 'work-reminder' });
    assert.deepEqual(fake.calls, ['channel:work-reminder']);
  });

  test('ghi công hôm nay thì lời nhắc hôm nay biến mất, xóa ngày công thì có lại', async () => {
    actions.updateSettings({ reminder: ON });
    await refreshReminders();
    assert.equal(scheduled()[0], '2026-12-23');
    assert.equal(scheduled().length, 10);

    assert.equal(actions.saveDay('2026-12-23', { hours: { x1: 8, x1_5: 0, x2: 0, x2_5: 0, x3: 0 }, allowance: 0, note: '' }).ok, true);
    await refreshReminders();
    assert.equal(scheduled()[0], '2026-12-24');
    assert.equal(scheduled().length, 9);

    actions.deleteDay('2026-12-23');
    await refreshReminders();
    assert.equal(scheduled()[0], '2026-12-23');
  });

  test('đổi giờ thì hẹn lại, không nhân đôi; tắt thì hủy hết', async () => {
    actions.updateSettings({ reminder: ON });
    await refreshReminders();
    actions.updateSettings({ reminder: { ...ON, time: '21:30' } });
    await refreshReminders();
    assert.equal(fake.scheduled.size, 10);
    assert.equal(fake.scheduled.get('work-reminder:2026-12-23')!.trigger.date, Date.parse('2026-12-23T21:30:00+09:00'));

    actions.updateSettings({ reminder: { ...ON, enabled: false } });
    await refreshReminders();
    assert.equal(fake.scheduled.size, 0);
  });

  test('tắt nhắc trong lúc đang hẹn dở thì kết quả cuối vẫn là không còn lời nhắc', async () => {
    writeSettings({ reminder: ON });
    const first = refreshReminders();
    await new Promise((r) => setImmediate(r));
    assert.ok(fake.scheduled.size < 10, 'lần đầu phải còn đang chạy');
    writeSettings({ reminder: { ...ON, enabled: false } });
    await Promise.all([first, refreshReminders()]);
    assert.equal(fake.scheduled.size, 0);
  });

  test('cài đặt nhắc là của riêng máy: không đánh dấu cần đồng bộ', () => {
    actions.updateSettings({ reminder: ON });
    assert.equal(getData().settings.settingsDirty, false);
  });

  test('máy cập nhật từ bản cũ (chưa có cài đặt nhắc) thì nhận mặc định, giữ cài đặt cũ', async () => {
    mock.method(storage, 'load', async () => ({ jobs: [], workDays: [], weeklyPays: [], kv: { settings: '{"theme":"dark"}' } }));
    await actions.initData();
    assert.deepEqual(getData().settings.reminder, DEFAULT_SETTINGS.reminder);
    assert.equal(getData().settings.theme, 'dark');
  });

  test('hỏi quyền: tạo kênh trước, không hỏi lại khi đã có quyền', async () => {
    fake.granted = false;
    assert.equal(await requestReminderPermission(), true);
    assert.deepEqual(fake.calls, ['channel:work-reminder', 'request']);
    fake.calls = [];
    assert.equal(await requestReminderPermission(), true);
    assert.equal(fake.calls.includes('request'), false);

    Object.assign(fake, { granted: false, answer: false });
    assert.equal(await requestReminderPermission(), false);
  });

  test('chạm vào thông báo thì mở đúng ngày, kể cả lần chạm đã mở app; mỗi lần chạm chỉ xử lý một lần', () => {
    const response = (data: unknown) => ({ notification: { request: { content: { data } } } });
    const opened: string[] = [];
    fake.last = response({ date: '2026-12-22' });
    const off = onReminderOpened((d) => opened.push(d));
    assert.deepEqual(opened, ['2026-12-22']);
    assert.equal(fake.last, null);

    fake.listener!(response({ date: '2026-12-23' }));
    fake.listener!(response(undefined));
    assert.deepEqual(opened, ['2026-12-22', '2026-12-23']);
    off();
    assert.equal(fake.listener, null);
  });
});
