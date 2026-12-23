// Bản web chỉ để xem thử: không có đăng nhập Google, và không được import thư viện native.
export const isGoogleSignInAvailable = (): boolean => false;

export async function requestGoogleIdToken(): Promise<string | null> {
  throw new Error('Bản web chưa có đăng nhập Google');
}
