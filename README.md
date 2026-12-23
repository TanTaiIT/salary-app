# Lịch Lương Hàn Quốc: app React Native

App Expo (React Native) cho người lao động tại Hàn Quốc chấm công và xem trước lương tháng.
Server nằm ở repo riêng (`../salary`); đặc tả đầy đủ ở `docs/spec.md` của repo đó.

| Thành phần | Phiên bản |
|---|---|
| Expo SDK | 58 |
| React Native | 0.88 |
| React | 19.3 |
| Điều hướng | expo-router (tab gốc) |
| Lưu trên máy | expo-sqlite; token trong expo-secure-store |
| Store | Zustand 5 (dữ liệu trên máy, giao diện, phiên đăng nhập, trạng thái đồng bộ) |
| Gọi API | openapi-fetch (kiểu sinh từ OpenAPI của server bằng openapi-typescript), TanStack Query 5 |
| Kiểm tra dữ liệu | zod 4.6 (cùng bản với server) |
| Quản lý gói | pnpm 12.21, Node.js 26 |

## Cấu trúc

```
src/
  app/            màn hình (mỗi file là một route): index (Trang chủ), stats, history, settings
  api/            schema.d.ts (SINH TỰ ĐỘNG, không sửa), client (token, tự refresh), session, queries (TanStack Query)
  auth/           lấy id token Google (google.ts cho Android; bản web không có)
  components/     component dùng chung: screen (header + nút Thêm ngày công), month-calendar,
                  day-sheet (bảng chấm công), settings/ (tài khoản, nơi làm), app-tabs.tsx là thanh tab
  config/env.ts   biến môi trường EXPO_PUBLIC_*
  constants/      màu (sáng/tối, màu từng loại giờ), khoảng cách
  data/           dữ liệu trên máy: store (Zustand), actions (thao tác người dùng), app-store (useApp cho màn hình),
                  ui-store, storage (SQLite; bản web dùng localStorage), rules, month (tổng tháng, gợi ý 주휴수당)
  hooks/          chế độ màu, useMonth
  lib/            hàm tiện ích (định dạng tiền, hỏi xác nhận...)
  reminders/      nhắc chấm công: plan (tính lịch, hàm thuần), notifications (thông báo trên máy; bản web không có),
                  refresh (hẹn lại theo dữ liệu), tasks (gắn với vòng đời app)
  sync/           đồng bộ với server: merge (hàm thuần), engine (POST /v1/sync), account (đăng nhập, đăng xuất),
                  background (đồng bộ khi mở app, quay lại app, sau khi sửa)
  payroll/        BẢN CHÉP từ server, không sửa ở đây
  schemas/        BẢN CHÉP từ server, không sửa ở đây
scripts/
  sync-shared.mjs chép lại payroll/ và schemas/ từ repo server
  gen-api.mjs     sinh src/api/schema.d.ts từ openapi.json của server
test/             test chạy bằng node --test (loader.mjs cho alias @/ và module native giả)
```

## Dữ liệu và đồng bộ

- Dữ liệu chấm công nằm trên máy (SQLite) và dùng được hoàn toàn khi không có mạng, không cần đăng nhập.
- Đăng nhập (Cài đặt → Tài khoản) thì app đồng bộ qua `POST /v1/sync`: khi mở app, khi quay lại app, 2 giây sau
  mỗi lần sửa, và khi bấm "Đồng bộ ngay". Xung đột giải quyết theo bản sửa mới nhất thắng.
- Lần đầu đăng nhập, mọi dữ liệu trên máy được đẩy lên và gộp với dữ liệu đã có; nếu nơi làm đang chọn còn trống,
  app chuyển sang nơi làm có dữ liệu kéo về. Bản bị server từ chối (trùng ngày, trùng tuần) hiện trong Cài đặt.
- Quy định năm, cấu hình app, thông tin tài khoản đọc qua TanStack Query; quy định năm được lưu đệm trên máy.
- Bản dev có đăng nhập bằng tên (`/v1/auth/dev-login`). Đăng nhập Google có trên Android (mục "Đăng nhập Google");
  Apple chưa có nút và SDK, server và `signInWithIdToken` trong `src/sync/account.ts` đã sẵn.

## Chạy lần đầu

```bash
corepack enable                 # hoặc: npm i -g pnpm
pnpm install
cp .env.example .env            # sửa EXPO_PUBLIC_API_URL nếu cần
pnpm expo start --go            # rồi bấm a (Android), i (iOS) hoặc w (web)
```

`--go` chạy bằng Expo Go. Không có `--go` (`pnpm start`) thì Expo mở development build, cần cài bản đó trước.

Server chạy theo README của repo `../salary` (`pnpm dev`, cổng 3000).
Trên Android Emulator, `localhost` là máy ảo; dùng `http://10.0.2.2:3000`. Nếu app không gọi được server (một số image
Android 17 bị timeout với `10.0.2.2`), chuyển cổng bằng adb rồi dùng `127.0.0.1`:

```bash
adb reverse tcp:3000 tcp:3000   # EXPO_PUBLIC_API_URL=http://127.0.0.1:3000
```

Trên điện thoại thật, dùng IP LAN của máy tính.

`expo-sqlite` và `expo-secure-store` có sẵn trong Expo Go. Khi thêm thư viện có code native ngoài Expo Go
(ví dụ AdMob), cần development build: `npx expo run:android` hoặc EAS như mục dưới. Đăng nhập Google đã dùng thư viện
loại này, nên trong Expo Go app vẫn chạy nhưng không có nút Google. Thêm thư viện native hay đổi `plugins` trong
`app.json` thì phải build lại bản dev.

Kiểm tra: `pnpm typecheck`, `pnpm lint`, `pnpm test`.

`pnpm test:e2e` chạy code đồng bộ thật của app với server dev đang chạy (giả lập hai máy cùng tài khoản),
đặt `EXPO_PUBLIC_API_URL` nếu server không ở `http://localhost:3000`. Server cần MongoDB replica set
(`docker compose up -d` ở repo server) vì xóa tài khoản dùng transaction.

## Đăng nhập Google (Android)

App lấy id token bằng `react-native-nitro-google-signin` rồi gửi tới `POST /v1/auth/google`. Không cần đưa app lên store.
Nút chỉ hiện trên Android, trong bản build riêng (không phải Expo Go), khi đã đặt `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`.

1. Build bản dev và cài file APK lên điện thoại (cần tài khoản Expo; `init` ghi mã dự án vào `app.json`, hãy commit):

   ```bash
   npx eas-cli@latest login
   npx eas-cli@latest init
   npx eas-cli@latest build --profile development --platform android
   ```

2. Lấy SHA-1 của khóa ký: `npx eas-cli@latest credentials -p android`, dòng "SHA1 Fingerprint".
3. Trên [Google Cloud Console](https://console.cloud.google.com/auth/clients), trong cùng một project, tạo hai OAuth client:
   - loại **Android**: package name `com.tainguyen.lichluong` và SHA-1 ở bước 2 (không phải điền client id này vào đâu);
   - loại **Web application**: lấy client id của nó cho bước 4.
4. Điền client id **Web** vào `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` trong `.env` của app và `GOOGLE_CLIENT_IDS` của server,
   rồi khởi động lại cả hai.
5. `pnpm start`, mở bản dev trên điện thoại, vào Cài đặt → Tài khoản → Đăng nhập bằng Google.

Bản `preview` (APK chạy không cần máy tính) đóng gói trên cloud nên không đọc `.env`. Đặt biến trên EAS trước khi build;
địa chỉ server phải là `https://`:

```bash
npx eas-cli@latest env:set --environment preview --visibility plaintext --name EXPO_PUBLIC_API_URL --value https://<server>
npx eas-cli@latest env:set --environment preview --visibility plaintext --name EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID --value <client-id-web>
npx eas-cli@latest build --profile preview --platform android
```

- **Chọn tài khoản xong lại như bấm hủy:** package name hoặc SHA-1 chưa khớp. Android không phân biệt lỗi này với việc
  người dùng hủy.
- **Khi phát hành lên Google Play:** Google ký lại app bằng khóa khác. Tạo thêm một OAuth client Android với SHA-1 ở
  Play Console → App integrity → App signing key certificate, nếu không bản tải từ Play sẽ không đăng nhập được.
- **Không thêm `react-native-nitro-google-signin` vào `plugins` của `app.json` khi chưa có client id iOS.** Plugin này chỉ
  dành cho iOS và làm hỏng bước build nếu thiếu `iosUrlScheme`; `npx expo install` có thể tự thêm lại nó.
- **iOS chưa làm:** cần client id iOS, plugin trên với `iosUrlScheme`, và đăng nhập Apple (App Store yêu cầu khi có Google).

## Nhắc chấm công

Cài đặt → Nhắc chấm công, mặc định tắt. App chỉ hỏi quyền thông báo khi người dùng bật. Đây là thông báo hẹn giờ ngay trên
máy (`expo-notifications`), không cần server, đăng nhập, Firebase hay mạng; cài đặt của riêng từng máy, không đồng bộ.

- App hẹn sẵn từng ngày trong 14 ngày tới, bỏ những ngày đã có ngày công (ở bất kỳ nơi làm nào), và tính lại khi dữ liệu
  đổi, khi đồng bộ về và khi quay lại app. Không mở app quá 14 ngày thì thôi nhắc.
- Giờ nhắc theo giờ Hàn Quốc như ngày công. App không xin quyền báo thức chính xác (Google Play chỉ cho app lịch, báo
  thức), nên Android có thể hiện trễ vài phút, máy tiết kiệm pin mạnh có thể trễ hơn.
- Ghi công trên máy khác mà máy này chưa mở app để đồng bộ thì máy này vẫn nhắc.
- Biểu tượng `assets/images/notification-icon.png` phải là hình trắng trên nền trong suốt, 96x96.

## Code dùng chung với server

`src/payroll/` và `src/schemas/` là bản chép nguyên từ `src/` của repo server, để app tính lương và kiểm tra dữ liệu
giống hệt server. Muốn sửa thì sửa ở server (kèm test), rồi chép sang:

```bash
pnpm sync-shared                # mặc định đọc ../salary; hoặc: pnpm sync-shared <đường-dẫn-repo-server>
```

Kiểu của API (`src/api/schema.d.ts`) sinh từ tài liệu OpenAPI của server. Sau khi server đổi API
(`pnpm openapi` ở repo server cập nhật `openapi.json`):

```bash
pnpm gen:api                    # mặc định đọc ../salary/openapi.json
pnpm gen:api http://localhost:3000/openapi.json
```

Swagger UI của server dev: `http://localhost:3000/docs`. Bản web của app cần server đặt `CORS_ORIGINS=http://localhost:8081`.

## Quy ước

- Thêm thư viện bằng `npx expo install <gói>` để lấy đúng phiên bản hợp với SDK.
- Không tạo hay sửa tay `ios/`, `android/` (Expo sinh ra từ `app.json` và config plugin).
- Ngày công là chuỗi `"YYYY-MM-DD"` theo giờ Hàn Quốc, không dùng `Date`; tiền là số nguyên won, hiển thị `3.245.000 ₩`.
- Token lưu bằng SecureStore, không dùng AsyncStorage.
- Chuỗi giao diện tiếng Việt; sẽ tách ra file dịch khi thêm tiếng Hàn.
