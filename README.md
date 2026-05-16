# IMAP Mail Reader — T-Online

Web app đơn giản đọc IMAP mail T-Online. Giao diện trắng minimalist, 3 cột (accounts / mail list / nội dung).

## Tính năng

- Nhập danh sách `mail|password` (mỗi dòng 1 tài khoản)
- Click vào account → kết nối IMAP, hiển thị 50 mail gần nhất
- Click vào mail → đọc nội dung HTML/text + đính kèm
- Giao diện trắng, icon đơn giản (SVG line, không màu mè)
- Tự động kết nối tới `secureimap.t-online.de:993` (SSL)

## Chạy local

```bash
npm install
npm start
```

Mở `http://localhost:3000`.

Yêu cầu: Node.js 18+

## Cấu trúc project

```
imap-reader/
├── server.js           # Express + ImapFlow backend
├── package.json
├── Dockerfile
└── public/
    ├── index.html
    ├── style.css
    └── app.js
```

## Cách deploy

### Cách 1: Render.com (miễn phí, dễ nhất)

1. Push code lên GitHub
2. Vào https://render.com → New → Web Service
3. Connect repo
4. Setting:
   - **Environment**: Node
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
5. Deploy → có URL public ngay

### Cách 2: Railway.app

1. Push code lên GitHub
2. https://railway.app → New Project → Deploy from GitHub
3. Chọn repo → Railway tự detect Node.js
4. Generate domain trong Settings → có URL public

### Cách 3: VPS (Ubuntu/Debian) với PM2

```bash
# Cài Node.js 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo bash -
sudo apt install -y nodejs

# Clone & cài
git clone <your-repo>
cd imap-reader
npm install

# Chạy với PM2 (giữ tiến trình)
sudo npm install -g pm2
pm2 start server.js --name imap-reader
pm2 save
pm2 startup
```

Mở firewall:
```bash
sudo ufw allow 3000
```

Truy cập: `http://<server-ip>:3000`

**Nginx reverse proxy (khuyến khích)** — để dùng domain + HTTPS:

```nginx
server {
    listen 80;
    server_name yourdomain.com;
    location / {
        proxy_pass http://localhost:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

Sau đó:
```bash
sudo certbot --nginx -d yourdomain.com
```

### Cách 4: Docker

```bash
docker build -t imap-reader .
docker run -d -p 3000:3000 --name imap-reader imap-reader
```

### Cách 5: Fly.io

```bash
# Cài flyctl
curl -L https://fly.io/install.sh | sh

# Login & deploy
fly auth login
fly launch        # tự detect Dockerfile, làm theo prompt
fly deploy
```

## Lưu ý bảo mật

- Mật khẩu chỉ truyền tới backend khi cần fetch mail, **không lưu trữ** ở server.
- Nếu deploy public, **nên đặt HTTPS** (Cloudflare, Let's Encrypt, hoặc dùng Render/Railway sẵn HTTPS).
- T-Online yêu cầu bật "IMAP-Zugriff" trong tài khoản Email Center trước khi dùng IMAP.

## Format input

```
user1@t-online.de|password1
user2@t-online.de|password2
user3@t-online.de|password3
```

Mỗi dòng 1 tài khoản, ngăn cách bởi `|`.
