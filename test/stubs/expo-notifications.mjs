// Bản giả expo-notifications: giữ các thông báo đã hẹn trong bộ nhớ, ghi lại thứ tự lệnh gọi.
export const fake = { scheduled: new Map(), calls: [], granted: true, answer: true, last: null, listener: null };

export const AndroidImportance = { DEFAULT: 5 };
export const SchedulableTriggerInputTypes = { DATE: 'date' };

export const setNotificationChannelAsync = async (id) => void fake.calls.push(`channel:${id}`);
export const getPermissionsAsync = async () => ({ granted: fake.granted });
export const requestPermissionsAsync = async () => {
  fake.calls.push('request');
  fake.granted = fake.answer;
  return { granted: fake.granted };
};
export const getAllScheduledNotificationsAsync = async () => [...fake.scheduled.values()];
export const cancelScheduledNotificationAsync = async (id) => void fake.scheduled.delete(id);
export const scheduleNotificationAsync = async (request) => {
  await new Promise((r) => setImmediate(r));
  fake.scheduled.set(request.identifier, request);
  return request.identifier;
};
export const getLastNotificationResponse = () => fake.last;
export const clearLastNotificationResponse = () => void (fake.last = null);
export const addNotificationResponseReceivedListener = (listener) => {
  fake.listener = listener;
  return { remove: () => void (fake.listener = null) };
};
