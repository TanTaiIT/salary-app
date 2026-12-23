/**
 * Biến môi trường của app. Expo chỉ nhúng các biến có tiền tố EXPO_PUBLIC_ vào bundle,
 * nên không bao giờ đặt bí mật ở đây.
 */
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

/** Client id OAuth loại Web trên Google Cloud (không phải loại Android); trống thì ẩn nút đăng nhập Google. */
export const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim() ?? '';
