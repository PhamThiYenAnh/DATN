# Hướng Dẫn Triển Khai & Vận Hành Production — Hệ Thống Quản Lý Sự Kiện Sinh Viên (UniEvent)

Tài liệu hướng dẫn từng bước triển khai hệ thống **Student Event Management System (UniEvent)** lên **Cloud VPS Ubuntu 22.04 / 24.04 LTS** với Docker Compose, cấu hình bảo mật thực tế (JWT, PostgreSQL, SMTP Gmail App Password), chứng chỉ **SSL Let's Encrypt tự động gia hạn**, và lịch **sao lưu/khôi phục tự động**.

---

## 1. Kiến trúc Production & Yêu cầu Hạ tầng

### Yêu cầu Cloud VPS tối thiểu
- **Hệ điều hành:** Ubuntu 22.04 LTS hoặc 24.04 LTS (64-bit)
- **Cấu hình:** tối thiểu **2 vCPU / 4 GB RAM / 40 GB SSD NVMe** (đáp ứng ~500–2.000 sinh viên điểm danh đồng thời)
- **Tên miền (Domain):** Đã trỏ bản ghi DNS `A` về IP công khai của VPS, ví dụ:
  - `events.university.edu.vn` → `<VPS_PUBLIC_IP>`

### Luồng mạng Production
```text
Internet (HTTPS :443 / HTTP :80 -> 301 HTTPS)
      │
      ▼
[Host Nginx + Let's Encrypt SSL (Certbot auto-renew)]
  ├── /api/     ──► student-event-api:8080 (internal only)
  ├── /hubs/    ──► student-event-api:8080 (WebSocket / SignalR)
  ├── /uploads/ ──► student-event-api:8080 (Persistent Volume: uploads_data)
  ├── /health   ──► student-event-api:8080 (Monitoring)
  └── /         ──► student-event-frontend:80 (React SPA)
                         │
                         ▼
               student-event-postgres:5432 (Internal Docker network ONLY — KHÔNG mở ra Internet)
```

---

## 2. Bước 1: Chuẩn bị VPS Ubuntu, Cài Docker & Cấu hình Tường lửa (UFW)

Đăng nhập SSH vào VPS (khuyến nghị dùng tài khoản `sudo` không phải `root` + SSH Key):

```bash
# 1. Cập nhật hệ thống & cài các tiện ích cơ bản
sudo apt update && sudo apt upgrade -y
sudo apt install -y ca-certificates curl gnupg git ufw fail2ban

# 2. Cài đặt Docker Engine & Docker Compose Plugin chính thức
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg

echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker "$USER"
newgrp docker

# 3. Cấu hình tường lửa UFW — CHỈ mở SSH (22), HTTP (80), HTTPS (443)
# TUYỆT ĐỐI KHÔNG mở cổng 5432 (PostgreSQL) hay 5000 (API) ra Internet!
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable
sudo ufw status verbose
```

Clone mã nguồn về thư mục `/opt/unievent`:

```bash
sudo mkdir -p /opt/unievent
sudo chown -R "$USER:$USER" /opt/unievent
git clone <YOUR_GIT_REPOSITORY_URL> /opt/unievent
cd /opt/unievent
```

---

## 3. Bước 2: Cấu hình File `.env` Production Bảo Mật Thật

### 3.1. Sinh mật khẩu mạnh & khóa bí mật JWT
Tuyệt đối **không dùng lại** giá trị mẫu trong `.env.example`. Hãy sinh khóa ngẫu nhiên chuẩn mật mã học:

```bash
# Sinh POSTGRES_PASSWORD mạnh (32 ký tự hex)
openssl rand -hex 24

# Sinh JWT_SECRET mạnh (tối thiểu 64 ký tự ngẫu nhiên)
openssl rand -base64 48
```

### 3.2. Tạo Gmail App Password thật cho MailKit SMTP
Hệ thống sử dụng `MailKitEmailService` (nhận cấu hình qua section `Smtp:*`):
1. Đăng nhập tài khoản Google dùng gửi thông báo (ví dụ `unievent.notify@gmail.com`) tại `https://myaccount.google.com/security`.
2. Bật **Xác minh 2 bước (2-Step Verification)**.
3. Tìm mục **Mật khẩu ứng dụng (App passwords)** → nhập tên ứng dụng `UniEvent Production` → nhấn **Tạo (Create)**.
4. Sao chép chuỗi **16 ký tự** Google cấp (bỏ dấu cách, ví dụ `abcd efgh ijkl mnop` → `abcdefghijklmnop`) để điền vào `SMTP_PASSWORD`.

### 3.3. Tạo file `/opt/unievent/student-event-system/.env`
```bash
cd /opt/unievent/student-event-system
cp .env.example .env
chmod 600 .env
nano .env
```

Nội dung chuẩn Production cho `.env`:

```dotenv
# ==========================================
# UniEvent - PRODUCTION Environment Config
# Quyền file bắt buộc: chmod 600 .env
# ==========================================

# 1. PostgreSQL 16 (KHÔNG expose ra Internet)
POSTGRES_DB=student_event_db
POSTGRES_USER=unievent_prod
POSTGRES_PASSWORD=<DAN_MAT_KHAU_MANH_VUA_SINH>
POSTGRES_PORT=5432

# 2. ASP.NET Core 8 Web API
ASPNETCORE_ENVIRONMENT=Production
API_PORT=5000
JWT_SECRET=<DAN_CHUOI_JWT_64_KY_TU_VUA_SINH>
JWT_ISSUER=StudentEventSystem
JWT_AUDIENCE=StudentEventClients
JWT_EXPIRY_MINUTES=60

# Tắt Hangfire Dashboard công khai (hoặc chỉ bật nếu giới hạn IP nội bộ / Admin auth)
HANGFIRE_DASHBOARD_ENABLED=false

# Khóa cứng CORS chỉ cho phép đúng tên miền HTTPS chính thức
CORS_ALLOWED_ORIGINS=https://events.university.edu.vn
PUBLIC_BASE_URL=https://events.university.edu.vn

# 3. SMTP Email thật (Gmail App Password - MailKit StartTLS cổng 587)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USE_SSL=true
SMTP_USERNAME=unievent.notify@gmail.com
SMTP_PASSWORD=<DAN_GMAIL_APP_PASSWORD_16_KY_TU>
SMTP_FROM_EMAIL=unievent.notify@gmail.com
SMTP_FROM_NAME=UniEvent - Hệ thống Sự kiện Sinh viên

# 4. React Frontend (Nginx reverse proxy cùng domain)
VITE_API_BASE_URL=/api

# 5. Cổng nội bộ cho container Nginx (bind 127.0.0.1 phía sau Host Nginx SSL)
NGINX_PORT=8080
```

---

## 4. Bước 3: File Override Production (`docker-compose.prod.yml`) & Chạy Migrations

> **Lưu ý kiến trúc quan trọng:**
> 1. Trong `student-event-system/docker-compose.yml` gốc, `postgres` mở cổng `5432`, `backend` mở cổng `5000`, và chưa gắn volume riêng cho `/app/wwwroot/uploads`.
> 2. Trong `Program.cs`, hàm `InitializeDatabaseInDevelopmentAsync()` **chỉ tự chạy khi `ASPNETCORE_ENVIRONMENT=Development`**. Do đó trên **Production**, bạn cần chủ động áp dụng EF Core Migrations và gắn persistent volume `uploads_data`!

Tạo file override `/opt/unievent/ops/production/docker-compose.prod.yml` trên VPS (không cần sửa file gốc của repo):

```yaml
services:
  postgres:
    # Chỉ lắng nghe loopback nội bộ, tuyệt đối không expose cổng 5432 ra public IP
    ports: !override
      - "127.0.0.1:5432:5432"
    logging:
      driver: json-file
      options:
        max-size: "10m"
        max-file: "5"

  backend:
    ports: !override
      - "127.0.0.1:5000:8080"
    environment:
      ASPNETCORE_ENVIRONMENT: Production
      ConnectionStrings__DefaultConnection: Host=postgres;Port=5432;Database=${POSTGRES_DB};Username=${POSTGRES_USER};Password=${POSTGRES_PASSWORD}
      App__PublicBaseUrl: ${PUBLIC_BASE_URL}
      Cors__AllowedOrigins: ${CORS_ALLOWED_ORIGINS}
      Hangfire__DashboardEnabled: ${HANGFIRE_DASHBOARD_ENABLED:-false}
      Smtp__Host: ${SMTP_HOST}
      Smtp__Port: ${SMTP_PORT:-587}
      Smtp__UseSsl: ${SMTP_USE_SSL:-true}
      Smtp__Username: ${SMTP_USERNAME}
      Smtp__Password: ${SMTP_PASSWORD}
      Smtp__FromEmail: ${SMTP_FROM_EMAIL}
      Smtp__FromName: ${SMTP_FROM_NAME}
    volumes:
      # BẮT BUỘC: lưu bền vững poster sự kiện, minh chứng và PDF chứng nhận đã cấp
      - uploads_data:/app/wwwroot/uploads
    healthcheck:
      test: ["CMD-SHELL", "curl -fsS http://localhost:8080/health || exit 1"]
      interval: 15s
      timeout: 5s
      retries: 5
      start_period: 20s
    logging:
      driver: json-file
      options:
        max-size: "10m"
        max-file: "5"

  nginx:
    # Bind nội bộ 127.0.0.1:8080 để Host Nginx (SSL Let's Encrypt) proxy vào
    ports: !override
      - "127.0.0.1:8080:80"
    logging:
      driver: json-file
      options:
        max-size: "10m"
        max-file: "5"

volumes:
  uploads_data:
```

### Khởi chạy hệ thống & Áp dụng EF Core Migrations trên Production

```bash
cd /opt/unievent

# 1. Khởi chạy PostgreSQL trước để áp dụng EF Core Migrations
docker compose \
  -f student-event-system/docker-compose.yml \
  -f ops/production/docker-compose.prod.yml \
  --env-file student-event-system/.env \
  up -d postgres

# 2. Áp dụng EF Core Migrations an toàn bằng container SDK tạm (không cần cài .NET lên VPS host)
set -a && source student-event-system/.env && set +a
docker run --rm --network student-event-system_student-event-net \
  -v /opt/unievent/student-event-system/backend:/src \
  -w /src \
  -e "ConnectionStrings__DefaultConnection=Host=postgres;Port=5432;Database=${POSTGRES_DB};Username=${POSTGRES_USER};Password=${POSTGRES_PASSWORD}" \
  mcr.microsoft.com/dotnet/sdk:8.0 \
  bash -c "dotnet tool install --global dotnet-ef --version 8.0.11 && export PATH=\$PATH:/root/.dotnet/tools && dotnet ef database update --project src/StudentEvent.Infrastructure/StudentEvent.Infrastructure.csproj --startup-project src/StudentEvent.API/StudentEvent.API.csproj"

# 3. Build và khởi chạy toàn bộ stack Production
docker compose \
  -f student-event-system/docker-compose.yml \
  -f ops/production/docker-compose.prod.yml \
  --env-file student-event-system/.env \
  up -d --build

# 4. Kiểm tra trạng thái tất cả container
docker compose \
  -f student-event-system/docker-compose.yml \
  -f ops/production/docker-compose.prod.yml \
  ps
```

---

## 5. Bước 4: Cấu hình Tên Miền & Chứng Chỉ SSL Let's Encrypt Tự Động Gia Hạn

Cài đặt **Nginx** và **Certbot** trên Ubuntu Host để quản lý TLS/SSL tách bạch và gia hạn tự động không gián đoạn:

```bash
sudo apt install -y nginx certbot python3-certbot-nginx
```

Tạo cấu hình Virtual Host `/etc/nginx/sites-available/unievent.conf`:

```nginx
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

server {
    listen 80;
    listen [::]:80;
    server_name events.university.edu.vn;

    # Cho phép Certbot xác thực HTTP-01 challenge khi gia hạn tự động
    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }

    location / {
        return 301 https://$host$request_uri;
    }
}

server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name events.university.edu.vn;

    # Đường dẫn chứng chỉ Let's Encrypt (tạo ở bước certbot bên dưới)
    ssl_certificate     /etc/letsencrypt/live/events.university.edu.vn/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/events.university.edu.vn/privkey.pem;
    include             /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam         /etc/letsencrypt/ssl-dhparams.pem;

    # Security Headers chuẩn Production (vẫn cấp phép Camera & GPS trên same-origin)
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains; preload" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Permissions-Policy "camera=(self), geolocation=(self)" always;

    client_max_body_size 20M;

    # Chặn Swagger công khai trên Production (lớp phòng vệ thứ 2)
    location /swagger {
        return 404;
    }

    # SignalR WebSocket Hubs (giữ kết nối lâu dài, tắt buffering)
    location /hubs/ {
        proxy_pass http://127.0.0.1:5000/hubs/;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_buffering off;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }

    # REST API, Static Uploads & React SPA đi qua Nginx nội bộ (127.0.0.1:8080)
    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $host;
        proxy_read_timeout 90s;
    }
}
```

### Cấp chứng chỉ SSL lần đầu & kiểm thử tự động gia hạn

```bash
# Tạo thư mục webroot cho ACME challenge
sudo mkdir -p /var/www/certbot

# Cấp chứng chỉ Let's Encrypt lần đầu (thay email và tên miền thật)
sudo certbot certonly --nginx \
  -d events.university.edu.vn \
  --email admin@university.edu.vn \
  --agree-tos \
  --no-eff-email

# Kích hoạt cấu hình Nginx Production
sudo ln -sf /etc/nginx/sites-available/unievent.conf /etc/nginx/sites-enabled/unievent.conf
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx

# Kiểm tra systemd timer tự động gia hạn chứng chỉ mỗi 12 giờ
sudo systemctl status certbot.timer

# Kiểm thử diễn tập gia hạn (dry-run) — bắt buộc phải PASS trước khi go-live!
sudo certbot renew --dry-run
```

---

## 6. Bước 5: Lập Lịch Sao Lưu Tự Động Hàng Đêm & Diễn Tập Khôi Phục

Cấp quyền thực thi cho bộ script vận hành tại `ops/production/`:

```bash
chmod +x /opt/unievent/ops/production/backup-system.sh
chmod +x /opt/unievent/ops/production/restore-system.sh
```

### Chạy thử sao lưu thủ công lần đầu
```bash
sudo mkdir -p /var/backups/unievent
sudo chown "$USER:$USER" /var/backups/unievent

/opt/unievent/ops/production/backup-system.sh \
  --backup-root /var/backups/unievent \
  --retention-days 14
```

Kiểm tra kết quả sinh ra:
- `/var/backups/unievent/backup_YYYYMMDD_HHMMSS/db_YYYYMMDD_HHMMSS.dump` (PostgreSQL custom archive)
- `/var/backups/unievent/backup_YYYYMMDD_HHMMSS/uploads_YYYYMMDD_HHMMSS.tar.gz` (Poster, minh chứng, PDF chứng nhận)
- `/var/backups/unievent/backup_YYYYMMDD_HHMMSS/SHA256SUMS` & `manifest.json`

### Thiết lập Cronjob chạy tự động 02:00 sáng mỗi ngày
Mở crontab (`crontab -e`) và thêm dòng sau:

```cron
# Sao luu tu dong UniEvent (PostgreSQL + Uploads) luc 02:00 moi ngay, tu dong don ban cu > 14 ngay
0 2 * * * /opt/unievent/ops/production/backup-system.sh --backup-root /var/backups/unievent --retention-days 14 >> /var/log/unievent-backup.log 2>&1
```

*(Khuyến nghị nâng cao: cài thêm `rclone` để đồng bộ `/var/backups/unievent` ra lưu trữ đám mây off-site như Google Drive / AWS S3 / Backblaze B2 theo nguyên tắc sao lưu **3-2-1**.)*

### Quy trình Khôi phục khi có sự cố
```bash
# Chế độ tương tác: tự liệt kê các bản backup, kiểm tra SHA-256 và yêu cầu gõ 'RESTORE'
/opt/unievent/ops/production/restore-system.sh --backup-root /var/backups/unievent

# Hoặc khôi phục trực tiếp từ 1 bản cụ thể
/opt/unievent/ops/production/restore-system.sh \
  --backup-dir /var/backups/unievent/backup_20261219_020000
```

---

## 7. Checklist Bảo Mật & Vận Hành Trước Khi Go-Live

Đánh dấu đầy đủ **100% các mục sau** trước khi công bố hệ thống cho sinh viên sử dụng:

- [ ] **Secrets & Credentials:** Đã thay toàn bộ `POSTGRES_PASSWORD` và `JWT_SECRET` (≥ 64 ký tự ngẫu nhiên); file `.env` có quyền `chmod 600` và **không** được commit lên Git.
- [ ] **Môi trường Production:** `ASPNETCORE_ENVIRONMENT=Production` đã được kích hoạt (tự động tắt Swagger UI, ẩn stacktrace chi tiết, không chạy seed tài khoản mẫu `Admin@123`).
- [ ] **Đóng cổng nội bộ:** `sudo ufw status` và `ss -tulnp` xác nhận chỉ cổng `22`, `80`, `443` mở ra public; PostgreSQL (`5432`) và API (`5000`) chỉ lắng nghe trên `127.0.0.1` / mạng nội bộ Docker.
- [ ] **HTTPS & HSTS:** Truy cập `http://events.university.edu.vn` tự chuyển hướng `301` sang `https://`; chứng chỉ Let's Encrypt hợp lệ (TLS 1.2/1.3) và `sudo certbot renew --dry-run` thành công.
- [ ] **Camera QR & GPS trên điện thoại thật:** Đã test mở `/student/checkin` bằng cả iPhone (Safari) và Android (Chrome) qua 4G/Wi-Fi, bật Camera quét QR động 30s và lấy tọa độ GPS thành công.
- [ ] **CORS & PublicBaseUrl:** `CORS_ALLOWED_ORIGINS` chỉ chứa đúng tên miền `https://events.university.edu.vn`; QR xác thực in trên PDF chứng nhận trỏ đúng về `https://events.university.edu.vn/verify/<code>`.
- [ ] **Hangfire Dashboard:** Đã tắt công khai (`HANGFIRE_DASHBOARD_ENABLED=false`) hoặc giới hạn nghiêm ngặt quyền Admin & IP quản trị.
- [ ] **Persistent Volume Uploads:** Đã xác nhận `docker inspect student-event-api` có mount volume `uploads_data:/app/wwwroot/uploads`; thử `docker compose restart backend` không bị mất poster và PDF chứng nhận.
- [ ] **Email SMTP thật:** Đã gửi thử email thông báo đăng ký/nhắc lịch sự kiện qua Gmail App Password và nhận được thư trong hộp thư đến (không rơi vào fallback log).
- [ ] **Sao lưu & Diễn tập Khôi phục:** Đã cài Cronjob `backup-system.sh` (retention 14 ngày), kiểm tra log không lỗi và **đã chạy thử `restore-system.sh`** trên môi trường staging để chắc chắn phục hồi được 100% dữ liệu.
- [ ] **Log Rotation & Giám sát:** Đã cấu hình Docker `json-file` (`max-size: 10m`, `max-file: 5`) và thiết lập Uptime Monitor (UptimeRobot / BetterStack) kiểm tra định kỳ `https://events.university.edu.vn/health`.
