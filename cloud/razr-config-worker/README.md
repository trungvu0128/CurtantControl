# 123Click · Razr Config Hub (Cloudflare Workers)

Web app quản lý tập trung **nhiều store**, mỗi store map đầy đủ với **3 cấu hình Razr**:

- **Razr I** (`colors.json`): Fixed Background (ID 0) + 4 rèm (`M1–M4`) + bảng màu dùng chung (`Key`, `Name`, `Color #RRGGBB`, `PreviewImage`).
- **Razr II** (`razr.json` + `razr2-options.json`): 2 vị trí camera đang gắn (`Position1Name`, `Position2Name`) + toàn bộ danh sách options (`Name`, `Color`, `PreviewImage`).
- **Camera RAZR 3** (`razr3.json` + `colors.json`): 5 phông trong phòng (`Fixed`, `M1–M4`) + cảnh ngoài trời (`Open landscape`).

## Kiến trúc (đang chạy production)

- **Live URL:** https://razr-config-hub.trungvu0128.workers.dev
- **Cloudflare Workers** (`src/index.ts`): REST API + phục vụ ảnh upload + trả Static Assets (`public/`).
- **SQLite Durable Object** (`RazrConfigHub` — `src/db.ts`): lưu trữ quan hệ ACID ngay trong Worker (không cần bật D1/R2 billing riêng):
  - `stores`: thông tin cửa hàng, `slug`, `api_key`, `version`.
  - `store_configs`: mapping `(store_id, razr_type)` với `CHECK (razr_type IN ('razr1','razr2','razr3'))`.
  - `media_assets`: ảnh tải lên (BLOB ≤ 1.8 MB; giao diện tự nén ảnh lớn về WebP max 1200px) để dùng lại giữa nhiều store.
- **Static Assets** (`public/`): giao diện quản trị tiếng Việt, xem trước màn hình Pi 800×480, kèm sẵn 20 ảnh WebP nén nhẹ (144 KB) từ thư mục `Backgrounds/` và `Assets/RazrII/`.
- *(File `migrations/0001_init.sql` được giữ lại nếu sau này muốn chuyển sang D1.)*

## Chạy thử local

```bash
cd cloud/razr-config-worker
npm install
npm run typecheck
npm run dev
```

Lần đầu truy cập, Worker tự khởi tạo 2 store mẫu (`q1-nguyen-hue` và `thu-duc-gigamall`) với đủ 3 cấu hình Razr để dùng thử ngay.

## Deploy / cập nhật lên Cloudflare Workers

```bash
cd cloud/razr-config-worker
npm run typecheck
npx wrangler secret put ADMIN_TOKEN   # khuyến nghị đặt mật khẩu quản trị
npm run deploy
```

> **Lưu ý bảo mật:** Hiện Worker chưa đặt `ADMIN_TOKEN` để bạn mở test ngay. Trước khi dùng vận hành thật, chạy `npx wrangler secret put ADMIN_TOKEN` trong `cloud/razr-config-worker` (máy Pi vẫn đọc được cấu hình qua `X-Store-Key` riêng của từng store).

## API đồng bộ cho Raspberry Pi

Mỗi store có `X-Store-Key` riêng (xem trong tab **API & JSON** của store) — máy Pi chỉ đọc được đúng 3 cấu hình của store đó:

| Endpoint | Mục đích |
|---|---|
| `GET /api/stores/:slug/bundle` | Toàn bộ 3 cấu hình + metadata + object `piFiles` |
| `GET /api/stores/:slug/export/colors.json` | File `colors.json` cho Razr I (kèm các key màu Razr 3) |
| `GET /api/stores/:slug/export/razr2-options.json` | File `razr2-options.json` cho Razr II |
| `GET /api/stores/:slug/export/razr.json` | Patch `Position1Name` / `Position2Name` (không đụng calibration motor) |
| `GET /api/stores/:slug/export/razr3.json` | Patch `FixedColor`, `M1Color..M4Color` (không đụng calibration motor) |
| `GET /api/media/:key` | Phục vụ ảnh upload từ R2 (cache `immutable`) |

Ví dụ tải về trên Pi:

```bash
curl -sSf -H "X-Store-Key: rk_..." \
  "https://<your-worker>.workers.dev/api/stores/q1-nguyen-hue/bundle" -o /tmp/store-config.json
```

> **Lưu ý về ảnh & app C# hiện tại trên Pi:**
> - `colors.json` và `razr2-options.json` xuất ra hoàn toàn tương thích schema với `CurtantControl`.
> - App C# trên Pi hiện đọc `PreviewImage` là file tương đối trên máy (`Backgrounds/...`) hoặc `avares://...` (chưa tự tải ảnh `https://.../api/media/...` từ mạng). Nếu bạn muốn, bước tiếp theo có thể thêm tính năng đồng bộ tự động (kéo JSON + tải ảnh về máy) trực tiếp vào `CurtantControl`!
> - `MainViewModel.Razr3.cs` trên Pi hiện hiển thị `Name` và `Color` cho các nút Razr 3 (chưa dùng `PreviewImage` của từng nút Razr 3). Web app đã cho phép gán sẵn cả tên, màu và ảnh cho Razr 3 để sẵn sàng khi bật preview ảnh.
