# Hướng Dẫn Demo Quét Camera QR Động 30s & GPS Trên Điện Thoại Thật Qua Wi-Fi (Buổi Bảo Vệ ĐATN)

## 1. Tại sao BẮT BUỘC phải dùng HTTPS khi demo trên điện thoại thật?

Theo chuẩn bảo mật **Secure Context** của trình duyệt di động (**Safari trên iOS** và **Chrome trên Android**):
- Truy cập qua `http://localhost` chỉ hoạt động trên chính máy tính phát triển.
- Khi điện thoại thật truy cập qua IP mạng LAN không mã hóa (`http://192.168.x.x`), trình duyệt sẽ **CHẶN CỨNG**:
  1. `navigator.mediaDevices.getUserMedia()` → thư viện `html5-qrcode` không thể mở Camera quét mã QR.
  2. `navigator.geolocation.getCurrentPosition()` → không thể lấy tọa độ GPS thực tế của sinh viên.

Giải pháp **One-Click LAN HTTPS Demo** trong thư mục `ops/lan-https-demo/` sẽ:
- Tự động phát hiện địa chỉ IPv4 Wi-Fi/Hotspot hiện tại của Laptop.
- Tự động tạo chứng chỉ SSL có **Subject Alternative Name (`SAN`)** khớp với `localhost`, `127.0.0.1`, và **IP Wi-Fi thực tế** của Laptop (thời hạn 365 ngày theo chuẩn bảo mật Apple iOS).
- Dùng Docker Compose Override (`docker-compose.lan-https.yml`) bọc Nginx HTTPS cổng `443` phía trước toàn bộ hệ thống (hỗ trợ đầy đủ `/api/`, `/uploads/`, `/hangfire`, WebSocket `/hubs/` cho SignalR và React SPA) mà **không sửa bất kỳ file nào trong `student-event-system/`**.

---

## 2. Bước 1: Chuẩn bị mạng Wi-Fi / Hotspot ổn định tại phòng Bảo vệ ĐATN

> **Kinh nghiệm sống còn tại phòng bảo vệ đồ án:**
> Mạng Wi-Fi công cộng của trường đại học thường bật tính năng **AP / Client Isolation** (chặn thiết bị trong cùng Wi-Fi nhìn thấy nhau) hoặc thay đổi IP liên tục.

**Phương án khuyến nghị số 1 (Ổn định 100%):**
1. Dùng chính điện thoại (hoặc 1 điện thoại phụ có 4G/5G) bật **Điểm phát sóng cá nhân (Personal Hotspot / Mobile Hotspot)**.
2. Kết nối **Laptop trình chiếu** và **điện thoại demo** vào cùng mạng Hotspot đó.
   *(Lưu ý: Chính chiếc điện thoại đang phát Hotspot vẫn truy cập được `https://<IP-Laptop>` hoàn toàn bình thường!)*
3. Trên Windows Laptop, đảm bảo mạng Wi-Fi đó được đặt ở chế độ **Private network** (*Settings → Network & internet → Wi-Fi → Properties → Private network*).
4. **Mở cổng Firewall Windows (chỉ cần làm 1 lần duy nhất trước ngày bảo vệ)**:
   Mở **PowerShell bằng quyền Administrator** và chạy:
   ```powershell
   New-NetFirewallRule `
     -DisplayName "UniEvent LAN HTTPS Demo (443/80)" `
     -Direction Inbound `
     -Protocol TCP `
     -LocalPort 443,80 `
     -Action Allow `
     -Profile Private,Domain
   ```

---

## 3. Bước 2: Khởi chạy One-Click LAN HTTPS Demo

Mở PowerShell tại thư mục `d:\DATN\ops\lan-https-demo\`:

```powershell
cd d:\DATN\ops\lan-https-demo
.\start-defense-demo.ps1
```

Các tùy chọn hữu ích:
- **Rebuild image mới nhất sau khi sửa code**:
  ```powershell
  .\start-defense-demo.ps1 -Rebuild
  ```
- **Chỉ định thủ công IP mạng LAN** (nếu máy có nhiều card mạng):
  ```powershell
  .\start-defense-demo.ps1 -LanIp 192.168.137.1
  ```
- **Tạo lại chứng chỉ SSL mới** (nếu bạn vừa cài thêm `mkcert`):
  ```powershell
  .\start-defense-demo.ps1 -ForceRegenerateCert
  ```
- **Dừng hệ thống sau buổi bảo vệ** (dữ liệu database vẫn giữ nguyên):
  ```powershell
  .\start-defense-demo.ps1 -Stop
  ```

> **Lưu ý khi chuyển địa điểm (từ nhà → phòng bảo vệ):**
> Mỗi khi đổi mạng Wi-Fi/Hotspot, IP của Laptop sẽ thay đổi (ví dụ `192.168.1.12` → `172.20.10.3`). Bạn chỉ cần chạy lại `.\start-defense-demo.ps1`, script sẽ **tự động phát hiện IP mới, tự tạo lại chứng chỉ SSL SAN khớp IP mới, tự cập nhật CORS & PublicBaseUrl và khởi động lại Nginx**.

---

## 4. Bước 3: Mở hệ thống HTTPS trên Điện thoại thật (iOS & Android)

Sau khi script chạy xong, màn hình sẽ in rõ địa chỉ (ví dụ `https://172.20.10.3`). Bạn có **2 cách** để điện thoại chấp nhận chứng chỉ HTTPS nội bộ:

### Cách A: Bấm Proceed nhanh (Không cần cài đặt gì — mất 5 giây)

Phù hợp khi đưa đường dẫn cho **Giảng viên Hội đồng** dùng ngay điện thoại cá nhân:

- **Trên Android (Google Chrome):**
  1. Truy cập `https://<IP-Laptop>`.
  2. Màn hình cảnh báo *"Kết nối của bạn không phải là kết nối riêng tư"* hiện ra.
  3. Nhấn **Nâng cao (Advanced)** → nhấn **Tiếp tục truy cập `<IP-Laptop>` (không an toàn) / Proceed to `<IP-Laptop>`**.
  4. Khi hệ thống yêu cầu quyền **Camera** và **Vị trí (Location)**, nhấn **Cho phép (Allow)**.

- **Trên iPhone / iPad (Safari iOS):**
  1. Truy cập `https://<IP-Laptop>`.
  2. Màn hình cảnh báo *"Kết nối này không riêng tư"* hiện ra.
  3. Nhấn **Hiển thị chi tiết (Show Details)** → nhấn **truy cập trang web này (visit this website)** → xác nhận **Truy cập trang web (Visit Website)**.
  4. Nhấn **Cho phép (Allow)** khi Safari hỏi quyền truy cập Camera và Vị trí.

> **Lưu ý nhỏ với Safari iOS ở Cách A:** Camera + GPS + REST API hoạt động bình thường. Tuy nhiên một số phiên bản iOS có thể không cho nâng cấp WebSocket (`wss://`) đối với chứng chỉ tự ký chưa tin cậy CA. Nếu muốn **ổ khóa xanh hoàn toàn không cảnh báo** và **full `wss://` SignalR trên iPhone**, hãy chuẩn bị trước **Cách B** cho điện thoại demo chính!

---

### Cách B: Cài `mkcert` Root CA (Khuyên dùng cho buổi Bảo vệ — Ổ khóa xanh, không cảnh báo đỏ)

Chỉ mất 3 phút chuẩn bị ở nhà trước buổi bảo vệ:

1. **Cài `mkcert` trên Windows Laptop:**
   ```powershell
   winget install FiloSottile.mkcert
   ```
   *(Mở lại cửa sổ PowerShell mới để nhận lệnh `mkcert`, sau đó chạy `.\start-defense-demo.ps1 -ForceRegenerateCert`.)*
2. Script tự động xuất file Root CA tại:
   `d:\DATN\ops\lan-https-demo\certs\mkcert-rootCA.crt`
3. Gửi file `mkcert-rootCA.crt` sang điện thoại demo (qua Zalo, AirDrop, Telegram hoặc dây cáp).
4. **Cài đặt trên iOS (iPhone/iPad):**
   - Mở file `mkcert-rootCA.crt` → nhấn **Cho phép** tải hồ sơ cấu hình.
   - Vào **Cài đặt (Settings)** → **Đã tải về hồ sơ (Profile Downloaded)** → nhấn **Cài đặt (Install)** và nhập mật khẩu máy.
   - **BƯỚC QUAN TRỌNG NHẤT TRÊN iOS**: Vào **Cài đặt → Cài đặt chung (General) → Giới thiệu (About) → Cài đặt tin cậy chứng nhận (Certificate Trust Settings)** → **Bật công tắc màu xanh** cho `mkcert ...`!
5. **Cài đặt trên Android:**
   - Vào **Cài đặt (Settings) → Bảo mật & Quyền riêng tư → Cài đặt bảo mật khác → Cài đặt từ bộ nhớ thiết bị → Chứng chỉ CA (CA certificate)**.
   - Chọn **Vẫn cài đặt (Install anyway)** → chọn file `mkcert-rootCA.crt`.

Từ lúc này, mọi chứng chỉ do Laptop tạo ra (kể cả khi đổi IP sang Hotspot phòng bảo vệ!) đều được điện thoại tin cậy tuyệt đối như HTTPS thật ngoài Internet!

---

## 5. Bước 4: Lấy tọa độ GPS thực tế NGAY TẠI PHÒNG BẢO VỆ ĐATN chuẩn xác từng mét

Trong hệ thống UniEvent, mỗi sự kiện có 3 thông số định vị:
- **Latitude (Vĩ độ)**
- **Longitude (Kinh độ)**
- **CheckInRadiusMeters (Bán kính điểm danh hợp lệ, đơn vị mét)**

### Cách 1 (CHÍNH XÁC NHẤT — Khuyên dùng trước giờ G 5 phút)
Lấy tọa độ từ **chính trang Điểm danh trên điện thoại** đứng ngay tại phòng bảo vệ:
1. Mở điện thoại truy cập `https://<IP-Laptop>/login`, đăng nhập tài khoản Sinh viên (`sv01@university.edu.vn` / `Student@123`).
2. Vào mục **Điểm danh QR** (`https://<IP-Laptop>/student/checkin`).
3. Cho phép quyền Vị trí và nhấn nút **Cập nhật GPS**.
4. Đọc chính xác cặp tọa độ hiện trên thanh trạng thái:
   > `GPS sẵn sàng: 10.77689, 106.70081`
5. Trên Laptop (đăng nhập tài khoản **Organizer** `organizer.it@university.edu.vn` / `Organizer@123` hoặc **Admin** `admin@university.edu.vn` / `Admin@123`), tạo hoặc cập nhật sự kiện demo với đúng cặp tọa độ `Latitude` & `Longitude` vừa đọc!

*Lý do Cách 1 chính xác nhất:* Tọa độ này phản ánh đúng sai số thực tế của chip GPS/Wi-Fi định vị trong tòa nhà phòng bảo vệ → khi quét QR, khoảng cách đo bằng công thức Haversine sẽ gần như `0m - 15m`!

### Cách 2 (Lấy bằng Google Maps trên điện thoại)
1. Mở ứng dụng **Google Maps** ngay tại phòng bảo vệ.
2. Nhấn nút định vị chấm xanh, sau đó **nhấn giữ (long press)** đúng vị trí chấm xanh để ghim một điểm đỏ.
3. Kéo thanh thông tin bên dưới lên → chạm vào cặp số thập phân (ví dụ `10.776889, 106.700806`) để sao chép.
   - Số đứng trước là **Latitude (Vĩ độ)**.
   - Số đứng sau là **Longitude (Kinh độ)**.

### Lưu ý cấu hình bán kính (`CheckInRadiusMeters`) trong phòng kín
- Ở trong nhà bê tông (phòng học / hội trường), độ chính xác GPS của điện thoại thường dao động **15m – 50m**.
- **Khuyến nghị cho sự kiện Demo chính**: Đặt `CheckInRadiusMeters = 100` đến `150` mét để sinh viên / Hội đồng đứng mọi vị trí trong phòng đều Check-in thành công ngay lập tức.
- **Mẹo trình diễn tính năng CHỐNG GIAN LẬN GPS (ngoài bán kính)** cho Hội đồng:
  - Tạo sẵn 1 sự kiện phụ có tọa độ cách xa phòng bảo vệ ~1 km (chỉ cần cộng thêm `+0.01` vào `Latitude` hoặc dùng sẵn sự kiện mẫu ở tọa độ khác).
  - Khi quét mã QR của sự kiện phụ ngay tại phòng bảo vệ, hệ thống sẽ tính khoảng cách Haversine và **từ chối điểm danh ngay lập tức** kèm thông báo khoảng cách thực tế vượt quá bán kính cho phép!

---

## 6. Kịch bản Demo 3 phút ấn tượng trước Hội đồng Bảo vệ ĐATN

| Bước | Thiết bị | Thao tác trình diễn |
|---|---|---|
| **1** | Laptop (máy chiếu) | Mở `https://<IP-Laptop>`, đăng nhập **Organizer** (`organizer.it@university.edu.vn` / `Organizer@123`), vào **Sự kiện của tôi** → mở màn hình **Chiếu QR động 30s** (`/admin/events/<id>/live-qr`) và bấm **Toàn màn hình**. |
| **2** | Điện thoại thật | Mở `https://<IP-Laptop>/student/checkin`, đăng nhập **Sinh viên** (`sv01@university.edu.vn` / `Student@123`). Cho Hội đồng thấy banner **GPS sẵn sàng** hiển thị đúng tọa độ phòng bảo vệ. |
| **3** | Điện thoại thật | Bấm **Bật Camera quét QR**, đưa điện thoại hướng vào màn hình chiếu QR động 30s trên Laptop → hệ thống xác thực chữ ký **HMAC-SHA256 động + khoảng cách GPS Haversine** và hiện thông báo **Check-in thành công** kèm số mét thực tế! |
| **4** | Chống gian lận (tuỳ chọn) | Chụp ảnh màn hình mã QR rồi đợi qua 30 giây quét lại → hệ thống từ chối do mã QR đã hết hạn. |
| **5** | Laptop / Điện thoại | Chuyển sang chế độ **QR Check-out** (nếu sự kiện bật `RequireCheckOut`) → quét lại lần 2 → hoàn thành sự kiện, cộng **Điểm rèn luyện (ĐRL)** và tải **Giấy chứng nhận PDF có QR xác thực công khai** (`/verify/<code>`). |

---

## 7. Xử lý nhanh sự cố thường gặp (Troubleshooting)

| Sự cố | Nguyên nhân | Cách xử lý nhanh |
|---|---|---|
| Điện thoại quay mãi không vào được `https://<IP>` | Wi-Fi trường bật Client Isolation hoặc Windows Firewall chặn cổng 443. | Chuyển sang dùng **Personal Hotspot từ điện thoại**, chuyển mạng Windows sang **Private**, và chạy lệnh mở Firewall TCP `443,80` ở Bước 1. |
| Lỗi `CORS` hoặc `Network Error` khi đăng nhập từ điện thoại | Laptop vừa đổi mạng Wi-Fi làm đổi IP nhưng chưa chạy lại script. | Chạy lại `.\start-defense-demo.ps1` (script tự cập nhật `LAN_CORS_ALLOWED_ORIGINS` & chứng chỉ SSL theo IP mới). |
| Camera báo lỗi không mở được trên iOS/Android | Đang mở bằng `http://` thay vì `https://`, hoặc đã lỡ bấm *Từ chối (Deny)* quyền Camera trước đó. | Đảm bảo thanh địa chỉ có `https://`. Trên Chrome: chạm biểu tượng góc trái thanh URL → *Permissions → Camera → Allow*. Trên Safari iOS: chạm nút `AA` góc trái thanh URL → *Cài đặt trang web → Camera: Cho phép*. |
| GPS báo timeout / không lấy được tọa độ | Tắt dịch vụ định vị trên máy hoặc đang ở phòng kín yếu sóng GPS. | Bật **Location / Dịch vụ định vị** trên điện thoại, bật Wi-Fi để hỗ trợ định vị A-GPS, sau đó nhấn **Cập nhật GPS** lại. |
| Docker báo lỗi cổng `443` hoặc `80` đang bị chiếm | IIS, XAMPP, VMware Workstation hoặc Skype đang giữ cổng 80/443 trên Windows. | Tắt dịch vụ đang chiếm cổng, hoặc chạy kiểm tra bằng `netstat -ano \| findstr :443` và giải phóng cổng trước khi chạy lại script. |
