# 🔥 Đốt Trường Simulator

Web giải trí mô phỏng việc "phá" các trường đại học ở Hà Nội bằng thuốc nổ, phóng hỏa, thiên thạch, bom hạt nhân, zombie... Mọi thứ là hoạt hình: chỉ có tòa nhà bị phá, sinh viên và giảng viên luôn "đã được sơ tán an toàn". Không liên kết với trường nào, không dùng logo thật.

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

## Đưa lên mạng với tên miền duytu205.id.vn

Hiện trạng DNS (kiểm tra ngày 17/12/2026): `duytu205.id.vn` dùng DNS của **Cloudflare**, còn `duytu205.id.vn` và `www.duytu205.id.vn` đang trỏ tới một web service khác trên **Render** (`auramall-kyhb.onrender.com`). Vì vậy có hai cách gắn tên miền, xem bước 3.

### Bước 1: Đưa code lên GitHub

```bash
git init
git add .
git commit -m "Đốt Trường Simulator"
git branch -M main
git remote add origin https://github.com/<tai-khoan>/dot-truong.git
git push -u origin main
```

### Bước 2: Tạo service trên Render

Vào Render Dashboard → **New → Blueprint** → chọn repo vừa đẩy lên. Render đọc file `render.yaml` và tạo web service `dot-truong` (gói Free, khu vực Singapore).

Nếu muốn tạo tay: **New → Web Service**, Build Command `npm run render-build`, Start Command `npm start`, Health Check Path `/api/health`, thêm biến `NODE_VERSION=22`.

Deploy xong sẽ có địa chỉ dạng `https://dot-truong-xxxx.onrender.com`. Mở thử để chắc chắn web chạy.

### Bước 3: Gắn tên miền

**Cách A (khuyên dùng): dùng subdomain, ví dụ `dottruong.duytu205.id.vn`.** Site đang chạy ở domain chính không bị ảnh hưởng.

1. Render → service `dot-truong` → **Settings → Custom Domains → Add Custom Domain** → nhập `dottruong.duytu205.id.vn`.
2. Cloudflare → `duytu205.id.vn` → **DNS → Records → Add record**: Type `CNAME`, Name `dottruong`, Target `dot-truong-xxxx.onrender.com`, Proxy status **DNS only** (mây xám).
3. Quay lại Render bấm **Verify**. Chờ vài phút để Render cấp chứng chỉ HTTPS, sau đó vào <https://dottruong.duytu205.id.vn>.
4. (Tùy chọn) Muốn bật mây cam của Cloudflare thì chờ Render cấp HTTPS xong rồi mới bật, và đặt **SSL/TLS → Full** (hoặc Full strict) để không bị lỗi chuyển hướng vòng lặp.

**Cách B: dùng luôn `duytu205.id.vn`.** Site AuraMall hiện tại sẽ không còn chạy ở tên miền này nữa.

1. Render → service AuraMall → **Settings → Custom Domains** → xóa `duytu205.id.vn` và `www.duytu205.id.vn`.
2. Render → service `dot-truong` → **Add Custom Domain** → `duytu205.id.vn` (Render tự thêm `www`).
3. Cloudflare DNS: sửa bản ghi `@` và `www` theo đúng giá trị Render hiển thị ở bước 2 (CNAME tới `dot-truong-xxxx.onrender.com`, hoặc bản ghi A tới IP của Render).
4. Bấm **Verify** trên Render.

Nếu muốn Render tự gắn domain khi tạo từ Blueprint, bỏ dấu `#` ở phần `domains` trong `render.yaml`.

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
