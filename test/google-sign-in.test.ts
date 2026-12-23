import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, mock, test } from 'node:test';

process.env.EXPO_PUBLIC_API_URL = 'http://api.test';
process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = ' web-id.apps.googleusercontent.com ';

const { Platform } = await import('react-native');
const { environment } = (await import('expo')) as unknown as { environment: { expoGo: boolean } };
const { isGoogleSignInAvailable, requestGoogleIdToken } = await import('@/auth/google');
const { clearSession, getRefreshToken, useSession } = await import('@/api/session');
const { signInWithGoogle } = await import('@/sync/account');

interface GoogleStub {
  calls: unknown[][];
  playServices: () => void;
  respond: () => unknown;
}
const loadedStub = () => (globalThis as { googleSignInStub?: GoogleStub }).googleSignInStub;
const loadedOnImport = loadedStub() !== undefined;
await import('react-native-nitro-google-signin');
const google = loadedStub()!;

const ID_TOKEN = 'id-token-cua-google';
const success = () => ({ type: 'success', data: { idToken: ID_TOKEN, user: { id: '1' } } });
const nativeError = (code: string) => () => {
  throw Object.assign(new Error('native'), { code });
};
const os = (value: string) => {
  (Platform as { OS: string }).OS = value;
};

beforeEach(async () => {
  os('android');
  environment.expoGo = false;
  google.calls = [];
  google.playServices = () => {};
  google.respond = success;
  mock.method(console, 'warn', () => {});
  await clearSession();
});
afterEach(() => mock.restoreAll());

describe('Khi nào có nút Google', () => {
  test('chỉ trên Android và không phải Expo Go', () => {
    assert.equal(isGoogleSignInAvailable(), true);
    environment.expoGo = true;
    assert.equal(isGoogleSignInAvailable(), false);
    environment.expoGo = false;
    os('ios');
    assert.equal(isGoogleSignInAvailable(), false);
  });

  test('mở app không nạp thư viện native (Expo Go không có, nạp là văng)', () => {
    assert.equal(loadedOnImport, false);
  });
});

describe('Lấy id token', () => {
  test('dùng client id Web, trả id token rồi xóa phiên Google trên máy', async () => {
    assert.equal(await requestGoogleIdToken(), ID_TOKEN);
    assert.deepEqual(google.calls, [
      ['configure', { webClientId: 'web-id.apps.googleusercontent.com' }],
      ['presentExplicitSignIn'],
      ['signOut'],
    ]);
  });

  test('người dùng hủy thì trả null, không báo lỗi', async () => {
    google.respond = () => ({ type: 'cancelled', data: null });
    assert.equal(await requestGoogleIdToken(), null);
  });

  test('lỗi của thư viện được đổi thành câu tiếng Việt', async () => {
    google.playServices = nativeError('PLAY_SERVICES_NOT_AVAILABLE');
    await assert.rejects(requestGoogleIdToken(), { message: 'Cần cài hoặc cập nhật Google Play Services' });
    assert.deepEqual(google.calls, []);

    google.playServices = () => {};
    google.respond = nativeError('DEVELOPER_ERROR');
    await assert.rejects(requestGoogleIdToken(), { message: 'Bản app này chưa được đăng ký với Google' });
    google.respond = nativeError('ONE_TAP_START_FAILED');
    await assert.rejects(requestGoogleIdToken(), { message: 'Không mở được đăng nhập Google, hãy thử lại' });
    google.respond = () => ({ type: 'noSavedCredentialFound', data: null });
    await assert.rejects(requestGoogleIdToken(), { message: 'Máy này chưa có tài khoản Google' });
  });
});

describe('Đăng nhập với server', () => {
  const reply = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

  /** Server giả; trả danh sách request đã nhận */
  function fakeServer(login: () => Response) {
    const requests: { path: string; body: unknown }[] = [];
    mock.method(globalThis, 'fetch', async (req: Request) => {
      const path = new URL(req.url).pathname;
      requests.push({ path, body: await req.json() });
      if (path === '/v1/auth/google') return login();
      return reply(200, {
        serverTime: '2026-12-23T00:00:00.000Z', jobResults: [], results: [], weeklyHolidayPayResults: [],
        jobs: [], workDays: [], weeklyHolidayPays: [], hasMore: false,
      });
    });
    return requests;
  }

  test('gửi id token, lưu phiên rồi đồng bộ', async () => {
    const requests = fakeServer(() =>
      reply(200, { accessToken: 'a', refreshToken: 'r', expiresIn: 900, user: { id: 'u1', name: 'Tài' } }),
    );
    assert.equal(await signInWithGoogle(), true);
    assert.deepEqual(requests.map((r) => r.path), ['/v1/auth/google', '/v1/sync']);
    assert.deepEqual(requests[0].body, { idToken: ID_TOKEN });
    assert.deepEqual(useSession.getState(), { status: 'signedIn', user: { id: 'u1', name: 'Tài' } });
    assert.equal(getRefreshToken(), 'r');
  });

  test('hủy thì không gọi server và vẫn chưa đăng nhập', async () => {
    const requests = fakeServer(() => reply(500, {}));
    google.respond = () => ({ type: 'cancelled', data: null });
    assert.equal(await signInWithGoogle(), false);
    assert.deepEqual(requests, []);
    assert.equal(useSession.getState().status, 'signedOut');
  });

  test('server chưa bật Google (503): báo câu của server, vẫn chưa đăng nhập', async () => {
    const message = 'Chưa bật đăng nhập bằng nhà cung cấp này';
    fakeServer(() => reply(503, { error: { code: 'provider_not_configured', message } }));
    await assert.rejects(signInWithGoogle(), { code: 'provider_not_configured', message });
    assert.equal(useSession.getState().status, 'signedOut');
  });
});
