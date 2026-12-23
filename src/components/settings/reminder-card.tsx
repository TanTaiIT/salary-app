import { useEffect, useState } from 'react';
import { AppState, Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Button, Card, Hint, Label, Segmented } from '@/components/ui';
import { useApp } from '@/data/app-store';
import { DOW_LABELS } from '@/data/month';
import type { ReminderSettings } from '@/data/types';
import { useTheme } from '@/hooks/use-theme';
import { confirmAsync } from '@/lib/confirm';
import { hasReminderPermission, REMINDERS_SUPPORTED, requestReminderPermission } from '@/reminders/notifications';
import { parseTime, shiftTime } from '@/reminders/plan';

const ON_OFF = [
  { value: 'off', label: 'Tắt' },
  { value: 'on', label: 'Bật' },
] as const;

/** Tuần bắt đầu từ thứ Hai như lịch tháng; giá trị theo dayOfWeek (0 = Chủ nhật) */
const WEEK = [1, 2, 3, 4, 5, 6, 0];

/** Nhắc chấm công cuối ngày; cài đặt của riêng máy này, không đồng bộ. */
export function ReminderCard() {
  const { settings, updateSettings } = useApp();
  const { reminder } = settings;
  const update = (patch: Partial<ReminderSettings>) => updateSettings({ reminder: { ...reminder, ...patch } });
  const blocked = usePermissionBlocked(reminder.enabled);

  if (!REMINDERS_SUPPORTED) return null;

  const onToggle = async (value: 'off' | 'on') => {
    if (value === 'off') update({ enabled: false });
    // Chỉ hỏi quyền khi người dùng tự bật, không hỏi lúc mở app
    else if (await requestReminderPermission()) update({ enabled: true });
    else if (await confirmAsync('Thông báo đang bị chặn', 'Hãy cho phép app gửi thông báo trong cài đặt của máy, rồi bật lại.', 'Mở cài đặt')) {
      Linking.openSettings();
    }
  };

  return (
    <Card title="Nhắc chấm công">
      <Segmented label="Nhắc chấm công" value={reminder.enabled ? 'on' : 'off'} options={ON_OFF} onChange={onToggle} />
      {reminder.enabled ? (
        <>
          <Label>Giờ nhắc (giờ Hàn Quốc)</Label>
          <TimeStepper key={reminder.time} time={reminder.time} onChange={(time) => update({ time })} />
          <Label>Ngày nhắc</Label>
          <WeekdayPicker value={reminder.weekdays} onChange={(weekdays) => update({ weekdays })} />
          {blocked ? (
            <>
              <Hint>Máy đang chặn thông báo của app nên sẽ không có lời nhắc.</Hint>
              <Button label="Mở cài đặt máy" onPress={() => Linking.openSettings()} />
            </>
          ) : null}
        </>
      ) : null}
      <Hint>
        {reminder.enabled && reminder.weekdays.length === 0
          ? 'Chưa chọn ngày nào nên sẽ không nhắc.'
          : 'Chỉ nhắc khi ngày đó chưa có ngày công. Thông báo có thể đến trễ vài phút khi máy tiết kiệm pin.'}
      </Hint>
    </Card>
  );
}

/** Đã bật nhắc nhưng quyền thông báo bị tắt trong cài đặt máy; kiểm tra lại mỗi khi quay về app. */
function usePermissionBlocked(enabled: boolean): boolean {
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    if (!enabled || !REMINDERS_SUPPORTED) return;
    const check = () => {
      hasReminderPermission().then((ok) => setBlocked(!ok), () => {});
    };
    check();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => sub.remove();
  }, [enabled]);
  return enabled && blocked;
}

/** Chỉnh giờ: nút ±30 phút, hoặc gõ thẳng ("7:30"). Gõ sai thì trở về giờ cũ. */
function TimeStepper({ time, onChange }: { time: string; onChange: (time: string) => void }) {
  const theme = useTheme();
  const [text, setText] = useState(time);

  const onBlur = () => {
    const parsed = parseTime(text);
    setText(parsed ?? time);
    if (parsed && parsed !== time) onChange(parsed);
  };

  return (
    <View style={[styles.stepper, { borderColor: theme.line }]}>
      <Pressable
        onPress={() => onChange(shiftTime(time, -30))}
        accessibilityRole="button"
        accessibilityLabel="Sớm hơn 30 phút"
        style={styles.stepBtn}>
        <Icon name="minus" size={20} color={theme.text} />
      </Pressable>
      <TextInput
        value={text}
        onChangeText={setText}
        onBlur={onBlur}
        maxLength={5}
        selectTextOnFocus
        keyboardType="numbers-and-punctuation"
        returnKeyType="done"
        accessibilityLabel="Giờ nhắc"
        style={[styles.stepInput, { color: theme.text }]}
      />
      <Pressable
        onPress={() => onChange(shiftTime(time, 30))}
        accessibilityRole="button"
        accessibilityLabel="Muộn hơn 30 phút"
        style={styles.stepBtn}>
        <Icon name="plus" size={20} color={theme.text} />
      </Pressable>
    </View>
  );
}

function WeekdayPicker({ value, onChange }: { value: number[]; onChange: (value: number[]) => void }) {
  const theme = useTheme();
  return (
    <View style={styles.week}>
      {WEEK.map((dow) => {
        const checked = value.includes(dow);
        return (
          <Pressable
            key={dow}
            accessibilityRole="checkbox"
            accessibilityState={{ checked }}
            accessibilityLabel={`Nhắc ${DOW_LABELS[dow]}`}
            onPress={() => onChange(checked ? value.filter((d) => d !== dow) : [...value, dow])}
            style={[
              styles.day,
              {
                borderColor: checked ? theme.primary : theme.line,
                backgroundColor: checked ? theme.primarySoft : theme.surface,
              },
            ]}>
            <Text style={[styles.dayText, { color: checked ? theme.primary : theme.text }]}>{DOW_LABELS[dow]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  stepper: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 12 },
  stepBtn: { width: 56, height: 46, alignItems: 'center', justifyContent: 'center' },
  stepInput: { flex: 1, textAlign: 'center', fontSize: 20, fontWeight: 700, paddingVertical: 8 },
  week: { flexDirection: 'row', gap: 6 },
  day: { flex: 1, borderWidth: 1, borderRadius: 12, paddingVertical: 11 },
  dayText: { fontSize: 13.5, fontWeight: 600, textAlign: 'center' },
});
