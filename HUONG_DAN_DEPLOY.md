# Hướng Dẫn Deploy Miễn Phí 0 Đồng (Render + Vercel)

Toàn bộ dự án đã được đóng gói sẵn **PWA full màn hình cho iPhone/Android**, **Dockerfile .NET 9** cho Server C# và **Voice Chat 4 người (WebRTC)**. Chỉ cần làm đúng 4 bước (~5 phút) là có đường link HTTPS gửi cho 3 người bạn vào chơi ngay!

---

## Bước 1: Đẩy code `D:\COTYPHU` lên GitHub
1. Tạo 1 repository mới trên [GitHub](https://github.com/new) (đặt tên ví dụ `cotyphu-3d`, để Private hay Public đều được).
2. Mở PowerShell tại `D:\COTYPHU` và chạy:
   ```powershell
   cd D:\COTYPHU
   git init
   git add .
   git commit -m "Co Ty Phu 3D Vietnam - Ready to deploy"
   git branch -M main
   git remote add origin https://github.com/<TEN_GITHUB_CUA_BAN>/cotyphu-3d.git
   git push -u origin main
   ```

---

## Bước 2: Deploy Server C# lên Render (0 đồng)
1. Vào [render.com](https://render.com) → Đăng nhập bằng GitHub.
2. Bấm **New + → Blueprint** (hoặc **Web Service**) → chọn repo `cotyphu-3d`.
   - Nếu chọn **Blueprint**, Render tự đọc file `render.yaml` và tạo sẵn dịch vụ `cotyphu-server` gói **Free**!
   - Nếu chọn **Web Service** thủ công:
     - **Root Directory**: `server`
     - **Runtime**: `Docker`
     - **Instance Type**: `Free`
     - **Environment Variable**: thêm `CORS_ORIGINS` = `*` (sau khi có link Vercel thì đổi thành link Vercel của bạn cho chặt chẽ hơn).
3. Chờ ~2–3 phút Render build xong, bạn sẽ nhận được đường link dạng:
   `https://cotyphu-server.onrender.com`
   *(Mở `https://cotyphu-server.onrender.com/health` thấy `{"status":"ok",...}` là thành công!)*

---

## Bước 3: Deploy Client Web 3D lên Vercel (0 đồng)
1. Vào [vercel.com](https://vercel.com) → Đăng nhập bằng GitHub → **Add New… → Project** → chọn repo `cotyphu-3d`.
2. Cấu hình 2 chỗ duy nhất:
   - **Root Directory**: bấm **Edit** → chọn **`client`**
   - **Environment Variables**: thêm
     - Name: `VITE_SERVER_URL`
     - Value: `https://cotyphu-server.onrender.com` *(link Render ở Bước 2, **không** có dấu `/` ở cuối)*
3. Bấm **Deploy** → chờ ~30 giây là có đường link chính thức dạng:
   `https://cotyphu-3d.vercel.app`

---

## Bước 4: Rủ bạn bè iPhone / Android vào chơi Full màn hình + Bật Mic
1. Gửi link `https://cotyphu-3d.vercel.app` vào nhóm chat Zalo/Messenger.
2. **Trên iPhone (Safari)** để chơi **Full màn hình như app thật**:
   - Mở link bằng Safari → bấm nút **Chia sẻ (ô vuông có mũi tên lên)** → chọn **Thêm vào Màn hình chính**.
   - Từ đó bấm icon **Cờ Tỷ Phú 3D** ngoài màn hình là chạy full màn hình 100%, không thấy thanh Safari!
3. **Bật Mic nói chuyện 4 người**:
   - Cả nhóm vào chung mã phòng 4 số → bấm nút **🎙️ Bật Voice** → chọn **Cho phép Micro**.
   - *(Lưu ý: Lần đầu mở sau 15 phút không ai chơi, gói Render Free cần ~30–40 giây để server thức dậy; trong suốt ván chơi thì mượt 100%.)*
