// Bản giả expo: test đổi `environment.expoGo` để giả lập chạy trong Expo Go
export const environment = { expoGo: false };
export const isRunningInExpoGo = () => environment.expoGo;
