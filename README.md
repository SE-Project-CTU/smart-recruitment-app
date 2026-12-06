# SmartHire — Hướng dẫn cài đặt và chạy dự án

Tài liệu này hướng dẫn cài đặt và khởi chạy hệ thống **SmartHire** (Frontend React + Backend ASP.NET Core 10 + PostgreSQL/pgvector + Redis).

---

## Cách 1: Chạy toàn bộ bằng Docker Compose (Khuyên dùng)

### 1. Yêu cầu

- [Git](https://git-scm.com/) *(nếu clone từ repository)*
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) *(đảm bảo Docker đang chạy)*

> Không cần cài đặt riêng .NET SDK hay Node.js trên máy host.

### 2. Chuẩn bị mã nguồn

Nếu clone từ Git:

```bash
git clone https://github.com/SE-Project-CTU/smart-recruitment-app.git
cd smart-recruitment-app
```

*(Nếu dùng file nén, giải nén và mở terminal tại thư mục gốc `smart-recruitment-app`.)*

### 3. Cấu hình biến môi trường

Tạo file `Backend/.env` từ file mẫu `.env.example` ở thư mục gốc:

**Windows PowerShell**

```powershell
Copy-Item .env.example Backend/.env
```

**Windows CMD**

```cmd
copy .env.example Backend\.env
```

**Linux / macOS / Git Bash**

```bash
cp .env.example Backend/.env
```

Mở `Backend/.env` và điền các thông tin cấu hình cần thiết:

- **Bắt buộc:**
  - `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` (mật khẩu database)
  - `Jwt__SigningKey` (khóa ký JWT)
  - `Cors__AllowedOrigins` (ví dụ: `http://localhost:5173`)
  - `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_FULL_NAME` (tài khoản Admin khởi tạo)
- **Tùy theo tính năng sử dụng:**
  - `Cloudinary__CloudName`, `Cloudinary__ApiKey`, `Cloudinary__ApiSecret` (upload ảnh/CV)
  - `Gemini__ApiKey` (tính năng AI)
  - `REDIS_PASSWORD` / `Redis__*` (nếu bật bảo mật Redis)
  - `Firebase__*` và `VITE_FIREBASE_*` (đăng nhập Google qua Firebase)
- **Frontend build arg:**
  - `VITE_API_BASE_URL=http://localhost:5190/api/v1`

> **Lưu ý:** Không commit file `.env` hoặc các khóa bí mật thật lên Git.

### 4. Khởi chạy ứng dụng

Tại thư mục gốc `smart-recruitment-app`:

```bash
docker compose --env-file Backend/.env up --build
```

Hoặc chạy ngầm (detached mode):

```bash
docker compose --env-file Backend/.env up --build -d
```

EF Core migrations sẽ tự động được áp dụng khi container `api` khởi động.

### 5. Truy cập các dịch vụ

| Dịch vụ               | URL                                                                            |
| --------------------- | ------------------------------------------------------------------------------ |
| Frontend              | [http://localhost:5173](http://localhost:5173)                                 |
| Swagger UI            | [http://localhost:5190/swagger](http://localhost:5190/swagger)                 |
| OpenAPI Specification | [http://localhost:5190/openapi/v1.json](http://localhost:5190/openapi/v1.json) |
| Hangfire Dashboard    | [http://localhost:5190/hangfire](http://localhost:5190/hangfire)               |

### 6. Các lệnh Docker thường dùng

```bash
# Kiểm tra trạng thái các container
docker compose --env-file Backend/.env ps

# Xem log Backend / Frontend
docker compose --env-file Backend/.env logs api --tail=50
docker compose --env-file Backend/.env logs frontend --tail=30

# Dừng ứng dụng (giữ lại dữ liệu database)
docker compose --env-file Backend/.env down

# Dừng ứng dụng và xóa toàn bộ dữ liệu database / Redis (reset sạch)
docker compose --env-file Backend/.env down -v
```

---

## Cách 2: Chạy trực tiếp trên máy (Local Development)

Dùng khi bạn muốn chạy hot-reload cho Frontend hoặc debug trực tiếp Backend trên IDE.

### 1. Yêu cầu

- [.NET SDK 10](https://dotnet.microsoft.com/)
- [Node.js](https://nodejs.org/) và **pnpm** (`corepack enable` hoặc `npm install -g pnpm`)
- **PostgreSQL 16 (kèm extension `pgvector`)** và **Redis**
  *(Có thể dùng Docker để chạy nhanh chỉ Database và Redis)*

### 2. Khởi chạy Database & Redis (bằng Docker)

Từ thư mục gốc (sau khi đã tạo `Backend/.env`):

```bash
docker compose --env-file Backend/.env up -d db redis
```

> Trong `compose.yaml`, PostgreSQL được mở ra máy host tại `localhost:5433` và Redis tại `localhost:6379`.

### 3. Chạy Backend (.NET 10)

```powershell
cd Backend

# Cấu hình Connection Strings kết nối tới PostgreSQL trên host (port 5433 nếu dùng Docker ở bước trên)
dotnet user-secrets set "ConnectionStrings:DefaultConnection" `
  "Host=localhost;Port=5433;Database=smarthire_dev;Username=smarthire_app;Password=<mat-khau-trong-env>" `
  --project src/SmartHire.API/SmartHire.Api.csproj

dotnet user-secrets set "ConnectionStrings:HangfireConnection" `
  "Host=localhost;Port=5433;Database=smarthire_dev;Username=smarthire_app;Password=<mat-khau-trong-env>" `
  --project src/SmartHire.API/SmartHire.Api.csproj

# Khôi phục package và chạy API (mặc định http://localhost:5190)
dotnet restore
dotnet run --project src/SmartHire.API/SmartHire.Api.csproj
```

### 4. Cài đặt và chạy Frontend (Vite + React)

Mở một terminal khác tại thư mục gốc:

```bash
cd Frontend
```

Tạo `Frontend/.env` từ `Frontend/.env.example`:

```powershell
# Windows PowerShell
Copy-Item .env.example .env
```

```bash
# Linux / macOS / Git Bash
cp .env.example .env
```

Kiểm tra `VITE_API_BASE_URL=http://localhost:5190/api/v1/` (và điền các biến `VITE_FIREBASE_*` nếu dùng đăng nhập Google), sau đó cài đặt package và chạy dev server:

```bash
pnpm install
pnpm dev
```

Frontend sẽ chạy tại `http://localhost:5173`.

Để kiểm tra build production của Frontend:

```bash
pnpm build
```
