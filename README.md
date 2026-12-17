# 🔥 Đốt Trường Simulator

Web giải trí mô phỏng việc "phá" các trường đại học ở Hà Nội bằng thuốc nổ, phóng hỏa, thiên thạch, bom hạt nhân, zombie... Mọi thứ là hoạt hình: chỉ có tòa nhà bị phá, sinh viên và giảng viên luôn "đã được sơ tán an toàn". Không liên kết với trường nào, không dùng logo thật.

**Chơi ngay:** <https://dottruong.duytu205.id.vn>

- **Backend:** NestJS 12 (API + phục vụ luôn giao diện đã build)
- **Frontend:** React 19 + Vite, đồ họa vẽ bằng Canvas 2D, âm thanh tổng hợp bằng Web Audio (không cần file ảnh hay âm thanh)

## Tính năng

- 34 trường đại học ở Hà Nội: tìm kiếm không cần gõ dấu, lọc theo nhóm ngành, sắp xếp theo tên / bị phá nhiều nhất / lì đòn nhất.
- 12 cách phá (phím tắt `1`–`9`, `0`, `-`, `=`): Thuốc nổ TNT, Phóng hỏa, Mưa thiên thạch, Bom hạt nhân, Đại dịch zombie, Lốc xoáy, Lũ lụt, Người ngoài hành tinh, Khủng long khổng lồ, Bão sét, Động đất, Bão deadline.
- Mỗi trường có độ lì đòn riêng, có món "kháng" (sát thương ×0.5) và "điểm yếu" (×1.75).
- Bấm vào tòa nhà để đấm tay không, `R` xây lại trường, `M` tắt/bật tiếng. Có thể tung nhiều đòn cùng lúc.
- Bảng xếp hạng chung của server: trường bị phá nhiều nhất, vũ khí được ưa chuộng, tin vừa xảy ra.

## Chạy trên máy

Cần **Node.js 22.12 trở lên**.

```bash
git clone https://github.com/NguyenDuyTu275/WebXaStress.git
cd WebXaStress
npm run install:all   # cài thư viện cho backend và frontend
npm run dev           # chạy song song API (cổng 3000) và Vite (cổng 5173)
```

Mở <http://localhost:5173>. Vite tự chuyển các request `/api` sang NestJS. Nhấn `Ctrl+C` để dừng cả hai.

Chạy bản production giống trên server:

```bash
npm run build   # build frontend rồi backend
npm start       # NestJS phục vụ cả API lẫn giao diện tại http://localhost:3000
```

### Biến môi trường

| Biến | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `PORT` | `3000` | Cổng server |
| `DATA_FILE` | `backend/data/stats.json` | File lưu bảng xếp hạng |
| `TRUST_PROXY` | `1` | Số tầng proxy đứng trước app (giá trị `trust proxy` của Express), để lấy đúng IP người chơi cho giới hạn chống spam 60 lượt/phút |
| `CORS_ORIGIN` | (tắt) | Chỉ cần khi giao diện chạy ở tên miền khác với API, nhiều domain thì cách nhau bằng dấu phẩy |
| `CLIENT_DIST` | `frontend/dist` | Thư mục giao diện đã build |

## Đưa lên mạng: dottruong.duytu205.id.vn

Web chạy trên **Render**. Tên miền `dottruong.duytu205.id.vn` là subdomain của `duytu205.id.vn`, có DNS do **Cloudflare** quản lý. Tên miền chính `duytu205.id.vn` không bị ảnh hưởng.

### Bước 1: Tạo service trên Render

1. Vào Render Dashboard → **New → Blueprint** → kết nối GitHub, chọn repo `WebXaStress`, nhánh `main`.
2. Bấm **Apply**. Render đọc file `render.yaml`, tạo web service `dot-truong` (gói Free, khu vực Singapore) và tự thêm tên miền `dottruong.duytu205.id.vn` vào service.
3. Chờ build xong (vài phút). Địa chỉ gốc của service là `https://dot-truong.onrender.com`, hiện ở đầu trang service (nếu tên `dot-truong` đã có người dùng, Render sẽ thêm hậu tố, ví dụ `dot-truong-abcd.onrender.com`). Mở thử để chắc chắn web chạy.

Nếu muốn tạo tay thay vì dùng Blueprint: **New → Web Service**, chọn repo, Build Command `npm run render-build`, Start Command `npm start`, Health Check Path `/api/health`, thêm biến môi trường `NODE_VERSION=22`. Sau đó vào **Settings → Custom Domains** thêm `dottruong.duytu205.id.vn`.

### Bước 2: Trỏ subdomain trên Cloudflare

Cloudflare → `duytu205.id.vn` → **DNS → Records → Add record**:

| Type | Name | Target | Proxy status |
| --- | --- | --- | --- |
| `CNAME` | `dottruong` | `dot-truong.onrender.com` | **DNS only** (mây xám) |

Ô Target chỉ ghi tên máy chủ ở bước 1: không có `https://`, không có dấu `/` ở cuối, không có khoảng trắng. Nếu ghi sai, Cloudflare sẽ báo lỗi "Content for CNAME record is invalid".

### Bước 3: Xác minh trên Render

Render → service `dot-truong` → **Settings → Custom Domains** → bấm **Verify** cạnh `dottruong.duytu205.id.vn`. Chờ vài phút để Render cấp chứng chỉ HTTPS, sau đó vào <https://dottruong.duytu205.id.vn>.

Muốn bật mây cam (proxy) của Cloudflare thì đợi Render cấp HTTPS xong rồi mới bật, và đặt **SSL/TLS → Full** (hoặc Full strict) để không bị lỗi chuyển hướng vòng lặp.

### Cập nhật web sau này

Sửa code rồi `git push` lên nhánh `main`, Render sẽ tự build và deploy lại.

### Đổi sang tên miền khác

Sửa mục `domains` trong `render.yaml` (hoặc **Custom Domains** trên Render) và tạo bản ghi DNS tương ứng. Nếu tên miền đó đang gắn với một service khác trên Render thì phải gỡ nó khỏi service cũ trước.

### Lưu ý về gói Free của Render

- Service "ngủ" sau khoảng 15 phút không có ai truy cập. Lần vào đầu tiên sau đó có thể mất khoảng một phút để khởi động.
- Ổ đĩa không lưu lâu dài: bảng xếp hạng bị xóa mỗi lần deploy hoặc khởi động lại. Muốn giữ lại, thêm **Persistent Disk** (gói trả phí) với mount path `/var/data` và đặt biến `DATA_FILE=/var/data/stats.json`, hoặc chạy bằng Docker trên VPS như dưới đây.

## Chạy bằng Docker (VPS bất kỳ)

```bash
docker build -t dot-truong .
docker run -d --name dot-truong --restart unless-stopped \
  -p 80:3000 -v dot-truong-data:/app/backend/data dot-truong
```

Sau đó tạo bản ghi `A` trên Cloudflare trỏ tới IP của VPS và bật mây cam. Cách đơn giản nhất là để chế độ SSL/TLS **Flexible**. Muốn dùng **Full**, đặt thêm Caddy hoặc Nginx có chứng chỉ trước container. Bảng xếp hạng được giữ trong volume `dot-truong-data`.

## Cấu trúc thư mục

```text
backend/                 NestJS
  src/universities/      danh sách 34 trường (universities.data.ts)
  src/methods/           12 cách phá (methods.data.ts)
  src/stats/             bảng xếp hạng: lưu file JSON, giới hạn chống spam
frontend/                React + Vite
  src/pages/             trang chọn trường, trang phá trường
  src/game/              engine Canvas: khuôn viên, hạt, âm thanh
  src/game/effects/      12 hiệu ứng phá hủy
scripts/dev.mjs          chạy song song API và Vite khi phát triển
render.yaml, Dockerfile  cấu hình deploy
```

## API

| Phương thức | Đường dẫn | Mô tả |
| --- | --- | --- |
| GET | `/api/universities?q=&category=` | Danh sách trường (tìm không dấu, lọc nhóm ngành) |
| GET | `/api/universities/categories` | Các nhóm ngành |
| GET | `/api/universities/:id` | Thông tin một trường |
| GET | `/api/methods` | 12 cách phá |
| GET | `/api/stats` | Bảng xếp hạng |
| POST | `/api/destructions` | Ghi nhận một đòn: `{ universityId, methodId, damage, razed }` |
| GET | `/api/health` | Kiểm tra server còn sống |

## Thêm trường hoặc cách phá mới

- **Trường mới:** thêm một mục vào `backend/src/universities/universities.data.ts` (màu, độ lì đòn 1–10, khẩu hiệu, món kháng / điểm yếu nếu muốn).
- **Cách phá mới:** thêm vào `backend/src/methods/methods.data.ts`, viết hiệu ứng trong `frontend/src/game/effects/` (kế thừa `BaseEffect`) rồi đăng ký trong `frontend/src/game/effects/index.ts`.
