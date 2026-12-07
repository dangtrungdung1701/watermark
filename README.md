# Watermark Studio (React + Node.js)

Ứng dụng web thêm watermark hàng loạt cho ảnh bằng chữ hoặc logo.
Frontend **React (Vite)**, backend **Node.js + Express + Sharp**.

> Bản public trên GitHub Pages chạy hoàn toàn trong trình duyệt bằng Canvas.
> Khi chạy local/bản Node.js, ảnh được xử lý bằng Sharp trên máy chủ.

## Tính năng

- Upload nhiều ảnh (tối đa 50 ảnh, 25MB/ảnh): JPG, PNG, WEBP, TIFF.
- Watermark chữ: nội dung, màu, kích thước.
- Watermark logo: PNG/JPG/WEBP, tỉ lệ tùy chỉnh.
- Xem trước trực tiếp, kéo thả watermark để căn chỉnh.
- Vị trí nhanh: 4 góc, chính giữa, hoặc tùy chỉnh.
- Chế độ lặp phủ toàn ảnh: mật độ, góc nghiêng, độ mờ.
- Điều chỉnh độ mờ và lề.
- Tải toàn bộ kết quả dưới dạng ZIP.
- Tự nhận engine: có API Node.js thì dùng Sharp, không có thì dùng Canvas.

## Kiến trúc

```
shared/                  # Hình học + SVG dùng chung cho cả hai engine
server/                  # Express API + Sharp
  index.js               # API, tải ZIP, phục vụ React build
  watermark.js           # Render watermark bằng Sharp
client/                  # React + Vite
  src/App.jsx
  src/components/
  src/lib/api.js         # Gọi API, tự phát hiện backend
  src/lib/render.js      # Render bằng Canvas + ZIP trong trình duyệt
.github/workflows/       # Deploy GitHub Pages
```

Hai engine dùng chung `shared/watermark-layout.js` và `shared/svg.js`, nên
kích thước, vị trí và watermark lặp khớp nhau giữa preview, Sharp và Canvas.

## Yêu cầu

- Node.js 20+ (khuyến nghị Node.js 20 LTS hoặc mới hơn)
- npm

## Cài đặt

```bash
npm install
```

## Chạy development

```bash
npm run dev
```

- React (Vite): http://localhost:5173
- Node API: http://localhost:3000

Vite tự proxy `/api` sang cổng 3000.

## Chạy bản production (một cổng)

```bash
npm run serve
```

Lệnh này build React vào `client/dist` rồi chạy Node tại
http://localhost:3000. Express phục vụ cả SPA và API.

## Deploy

### GitHub Pages (public, xử lý trong trình duyệt)

Workflow `.github/workflows/deploy-pages.yml` tự build và deploy mỗi khi push
lên `main`. Trong repo: **Settings → Pages → Build and deployment → Source:
GitHub Actions**.

Bản Pages không có backend, nên app tự chuyển sang xử lý bằng Canvas. Ảnh
không rời khỏi máy người dùng. TIFF cần chạy bản Node.js.

### Node.js hosting

Deploy cả repo lên Render, Railway, Fly.io hoặc VPS:

- Build: `npm ci && npm run build`
- Start: `npm start`
- Node tự phục vụ React build, không cần cấu hình CORS.

Biến môi trường tùy chọn:

| Biến | Ý nghĩa |
| --- | --- |
| `PORT` | Cổng máy chủ (mặc định `3000`) |
| `VITE_API_BASE` | URL API khi tách frontend/backend (mặc định cùng origin) |

## API

`POST /api/watermark` — multipart/form-data:

| Trường | Mô tả |
| --- | --- |
| `images` | Nhiều file ảnh (tối đa 50) |
| `logo` | File logo (khi `mode=logo`) |
| `mode` | `text` hoặc `logo` |
| `text`, `color`, `opacity`, `position`, `margin` | Cấu hình watermark |
| `textScale`, `logoScale` | Kích thước tương đối (%) |
| `repeat`, `tileSpacing`, `tileAngle` | Chế độ lặp |
| `x`, `y` | Tâm watermark khi `position=custom` (0–100%) |

Trả về `{ jobId, count, files }`. Tải ZIP tại `GET /api/download/:jobId`.
Kiểm tra engine tại `GET /api/health`.

## Lưu ý vận hành

- Kết quả tạm lưu trong `outputs/<job-id>`, tự xóa sau 2 giờ.
- API có giới hạn 40 job / 15 phút / IP và giới hạn 50 ảnh mỗi lần.
- Nếu public lâu dài, nên thêm xác thực, reverse proxy và theo dõi dung lượng.
