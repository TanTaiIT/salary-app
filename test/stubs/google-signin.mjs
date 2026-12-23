// Bản giả react-native-nitro-google-signin: ghi lại các lệnh gọi, trả kết quả test đặt trong `google.respond`.
// Gắn vào globalThis để test biết thư viện đã bị nạp hay chưa mà không phải tự import nó.
export const google = { calls: [], playServices: () => {}, respond: () => ({ type: 'cancelled', data: null }) };
globalThis.googleSignInStub = google;

export const GoogleOneTapSignIn = {
  configure: (params) => void google.calls.push(['configure', params]),
  checkPlayServices: async () => google.playServices(),
  presentExplicitSignIn: async () => {
    google.calls.push(['presentExplicitSignIn']);
    return google.respond();
  },
  signOut: async () => void google.calls.push(['signOut']),
};
export const isErrorWithCode = (err) => typeof err?.code === 'string';
