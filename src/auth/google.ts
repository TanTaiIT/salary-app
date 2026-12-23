// Lấy id token Google bằng Credential Manager của Android. App chỉ cần id token để đổi lấy phiên của server
// (src/sync/account.ts), không giữ phiên Google trên máy.
// Thư viện gọi module native ngay khi được import, nên chỉ nạp lúc người dùng bấm nút, trên bản build có module đó.
// Expo Go không có module này; bản web dùng google.web.ts.
import { isRunningInExpoGo } from 'expo';
import { Platform } from 'react-native';

import { GOOGLE_WEB_CLIENT_ID } from '@/config/env';

/** iOS cần thêm client id iOS và config plugin (README, "Đăng nhập Google"), nên hiện chỉ bật trên Android. */
export const isGoogleSignInAvailable = (): boolean =>
  Platform.OS === 'android' && GOOGLE_WEB_CLIENT_ID !== '' && !isRunningInExpoGo();

const ERROR_MESSAGE: Record<string, string> = {
  PLAY_SERVICES_NOT_AVAILABLE: 'Cần cài hoặc cập nhật Google Play Services',
  DEVELOPER_ERROR: 'Bản app này chưa được đăng ký với Google',
};

/** Mở hộp chọn tài khoản Google. Trả null khi người dùng hủy; lỗi thì ném Error có message tiếng Việt. */
export async function requestGoogleIdToken(): Promise<string | null> {
  const { GoogleOneTapSignIn, isErrorWithCode } = await import('react-native-nitro-google-signin');

  const res = await (async () => {
    await GoogleOneTapSignIn.checkPlayServices();
    GoogleOneTapSignIn.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });
    return GoogleOneTapSignIn.presentExplicitSignIn();
  })().catch((err: unknown) => {
    console.warn('[google] đăng nhập thất bại', err);
    const message = isErrorWithCode(err) ? ERROR_MESSAGE[err.code] : undefined;
    throw new Error(message ?? 'Không mở được đăng nhập Google, hãy thử lại', { cause: err });
  });

  if (res.type === 'noSavedCredentialFound') throw new Error('Máy này chưa có tài khoản Google');
  if (res.type !== 'success' || !res.data) return null;

  // Thư viện lưu id token và tài khoản vừa chọn trên máy: xóa ngay vì không dùng lại
  GoogleOneTapSignIn.signOut().catch(() => {});
  return res.data.idToken;
}
