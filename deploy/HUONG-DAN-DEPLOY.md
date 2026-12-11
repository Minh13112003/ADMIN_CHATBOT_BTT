# Deploy btt-chat-admin cạnh VinhSang (dùng thẳng tên miền)

Mọi lệnh chạy trên server (SSH vào). Địa chỉ dùng: **https://chatadmin.benthanhtourist.com**, đi qua proxy Cloudflare (đám mây cam), bản ghi A trỏ về IP server, chế độ SSL/TLS của Cloudflare là **Full**.

## 1. Tải mã và điền cấu hình

```bash
cd /opt && sudo git clone https://github.com/Minh13112003/ADMIN_CHATBOT_BTT.git btt-chat-admin
sudo chown -R $USER btt-chat-admin && cd btt-chat-admin && git checkout giao-dien-moi
cd deploy
cp .env.example .env
nano .env
chmod 600 .env
```

Trong `.env` điền:
- `DB_PASSWORD`: `openssl rand -hex 24`
- `JWT_SECRET`: `openssl rand -hex 48`
- `INGEST_API_KEY`: `openssl rand -hex 32`
- `FRONTEND_URL=https://chatadmin.benthanhtourist.com` (đã có sẵn trong file mẫu)

## 2. Chạy các container

```bash
docker compose up -d --build
docker compose ps          # postgres, backend, web đều phải "Up"
```

Lần build đầu mất vài phút và làm server chậm một lúc, nên chạy lúc ít người dùng VinhSang.

## 3. Cho nginx của VinhSang chuyển tên miền về dự án

1. Mở `docker/nginx/vinhsang.conf` của VinhSang, dán vào **cuối file** toàn bộ nội dung `deploy/nginx-vinhsang-chat.conf`.
2. Kiểm tra cú pháp trước, đúng mới nạp lại (từ thư mục của VinhSang):
   ```bash
   docker compose -f docker-compose.prod.yml exec nginx nginx -t
   docker compose -f docker-compose.prod.yml exec nginx nginx -s reload
   ```
   Nếu `nginx -t` báo lỗi thì **không** nạp lại, báo mình dòng lỗi. VinhSang vẫn chạy bình thường.
3. Kiểm tra: mở https://chatadmin.benthanhtourist.com/api/v1/health phải thấy `{"ok":true}`, và https://chatadmin.benthanhtourist.com thấy trang đăng nhập.

## 4. Nạp dữ liệu từ Supabase

Làm theo các bước nạp dữ liệu (`scp` file `.sql` lên server, nạp vào Postgres, `prisma migrate deploy`, khởi động lại backend). Sau đó đăng nhập bằng tài khoản cũ.

## 5. Sao lưu hằng đêm lên Google Drive

Mỗi đêm `backup.sh` xuất database (nén), đẩy lên Drive, rồi chép các ảnh/PDF mới lên Drive. Chỉ file mới được chép, file xoá nhầm trên VPS vẫn còn trên Drive.

**Làm một lần:**

1. Cài rclone trên VPS: `curl https://rclone.org/install.sh | sudo bash`
2. Trên máy Windows: cài rclone (`winget install Rclone.Rclone`), mở PowerShell chạy `rclone authorize "drive"`. Trình duyệt mở ra, đăng nhập Google, bấm cho phép. PowerShell in ra một đoạn bắt đầu bằng `{"access_token"...`, chép nguyên đoạn đó.
3. Trên VPS: `sudo rclone config`, chọn `n` (new remote), tên `gdrive`, loại `drive`, bỏ trống client_id và client_secret, scope chọn `drive.file`, bỏ trống các mục còn lại, trả lời `n` cho "Use web browser to automatically authenticate" (VPS không có trình duyệt), dán đoạn token ở bước 2, trả lời `n` cho Shared Drive, rồi `y` để lưu.
4. Thử: `sudo rclone lsd gdrive:` không báo lỗi là nối được.
5. **Mã hoá** (nên làm, vì bản sao lưu chứa tên và số điện thoại khách): `sudo rclone config`, chọn `n`, tên `gdrive-mahoa`, loại `crypt`, ô `remote` điền `gdrive:btt-backup-mahoa`, mã hoá tên file chọn `standard`, mã hoá tên thư mục `true`, mật khẩu chọn `g` (rclone tự tạo mật khẩu mạnh) hoặc `y` (tự nhập), mật khẩu muối chọn `g`, rồi `y` để lưu. Khi rclone in mật khẩu ra, **chép cất ở nơi an toàn ngoài VPS** (trình quản lý mật khẩu, giấy). Mất mật khẩu này là không khôi phục được bản sao lưu.
6. Chạy thử một lần: `sudo /opt/btt-chat-admin/deploy/backup.sh`, rồi xem thư mục `btt-backup-mahoa` trên Drive: tên file là chuỗi ký tự lạ, mở ra không đọc được. Muốn xem nội dung thật thì dùng `sudo rclone ls gdrive-mahoa:`.
7. Bật tự động: nếu báo `crontab: command not found` thì cài trước `sudo apt install -y cron && sudo systemctl enable --now cron`. Rồi `chmod +x /opt/btt-chat-admin/deploy/backup.sh`, `sudo crontab -e`, thêm dòng (VPS dùng giờ UTC nên `19` giờ là 2 giờ sáng giờ Việt Nam):
   `30 19 * * * /opt/btt-chat-admin/deploy/backup.sh >> /var/log/btt-backup.log 2>&1`

Phải dùng `sudo rclone config` (không phải `rclone config`) vì cron chạy bằng root, root mới đọc được kết nối vừa tạo. Kiểm tra mỗi sáng: `sudo tail -5 /var/log/btt-backup.log`.

**Khôi phục database:** lấy `btt-*.sql.gz` từ `/var/backups/btt` hoặc tải từ Drive, rồi `gunzip -c file.sql.gz | docker exec -i btt-postgres-1 psql -U btt -d btt` vào database trống. **Khôi phục ảnh:** `sudo rclone copy gdrive-mahoa:/files "$(docker volume inspect btt_files-data --format '{{ .Mountpoint }}')"` (và `sudo rclone copy gdrive-mahoa:/database /tmp/db` để tải file database). Máy khôi phục phải có đúng kết nối `gdrive-mahoa` với cùng mật khẩu mã hoá.

### Xem ảnh/PDF đã sao lưu, hoặc khôi phục trên máy khác (nhập mật khẩu Crypt và Salt)

Trên Drive, ảnh và tên file đã bị mã hoá nên mở bằng trình duyệt chỉ thấy chuỗi ký tự lạ. Muốn xem thật, phải có kết nối `gdrive-mahoa` với **đúng 2 mật khẩu** lúc tạo: mật khẩu Crypt (`password`) và mật khẩu Salt (`password2`). Hai mật khẩu này chủ dự án tự cất ngoài VPS, không lưu trong repo và không gửi cho ai.

**Cách 1, ngay trên VPS (dễ nhất, kết nối đã có sẵn, không phải nhập lại mật khẩu):**
1. Xem có những file nào: `sudo rclone ls gdrive-mahoa:/files | head -20`
2. Tải về một thư mục tạm: `sudo rclone copy gdrive-mahoa:/files /tmp/xem-anh`
3. Từ máy Windows tải về bằng WinSCP hoặc `scp -r btt-admin@<IP VPS>:/tmp/xem-anh .`, xem xong thì xoá thư mục tạm: `sudo rm -rf /tmp/xem-anh`

**Cách 2, trên máy Windows hoặc VPS mới (phải nhập lại 2 mật khẩu):**
1. Cài rclone: `winget install Rclone.Rclone`, mở PowerShell.
2. Tạo kết nối Drive: `rclone config`, `n`, tên `gdrive`, loại `drive`, dán client_id và client_secret của chủ dự án, scope `drive.file`, câu "Use web browser to automatically authenticate" trả lời `y` (Windows có trình duyệt), đăng nhập đúng tài khoản Google đã dùng để sao lưu, `n` cho Shared Drive, `y` lưu.
3. Tạo kết nối mã hoá: `rclone config`, `n`, tên `gdrive-mahoa`, loại `crypt`, `remote>` điền `gdrive:btt-backup-mahoa`, mã hoá tên file `standard`, tên thư mục `true`.
4. Ở câu **Password or pass phrase for encryption** chọn **`y`** (Yes, type in my own password), gõ mật khẩu Crypt, gõ lại lần nữa để xác nhận. Khi gõ chữ không hiện ra là bình thường.
5. Ở câu **Password or pass phrase for salt** cũng chọn **`y`**, gõ mật khẩu Salt, xác nhận lại. **Không chọn `g`** (sẽ tạo mật khẩu mới, không khớp bản đã mã hoá) và **không chọn `n`** (để trống thì không giải mã được).
6. `n` cho advanced config, `y` lưu, `q` thoát. Thử: `rclone ls gdrive-mahoa:/files`. Hiện tên file thật là đúng; báo lỗi giải mã hoặc không ra gì thì sai mật khẩu, tạo lại kết nối này.
7. Tải về xem: `rclone copy gdrive-mahoa:/files C:\xem-anh`

**Quên mật khẩu nhưng VPS còn chạy:** `sudo rclone config show gdrive-mahoa` in ra `password` và `password2` dạng đã che; giải che từng cái bằng `sudo rclone reveal <chuỗi vừa in>`. Làm xong nhớ cất mật khẩu vào nơi an toàn và xoá lịch sử màn hình. Nếu cả VPS lẫn mật khẩu đều mất thì bản sao lưu trên Drive không mở lại được.

## Cập nhật bản mới sau này

```bash
cd /opt/btt-chat-admin && git pull && cd deploy
docker compose up -d --build
docker compose run --rm backend ./node_modules/.bin/prisma migrate deploy   # khi có migration mới
docker compose restart backend
```

Bản 2026-11-12 có migration mới `channel_secrets` và cần biến `ENCRYPTION_KEY` trong `deploy/.env`:
```bash
grep -q '^ENCRYPTION_KEY=.' .env || echo "ENCRYPTION_KEY=$(openssl rand -hex 32)" >> .env
```
Khoá này giữ nguyên về sau (đổi khoá thì phải nhập lại thông tin Zalo/Facebook) và nên sao lưu cùng file `.env`.

## Chatbot bttAI (chatbot.benthanhtourist.com)

Chatbot nằm ở repo riêng (`ChatBOT-BTT`), chạy trên cùng server ở `/opt/btt-chatbot`, container `bttbot-chatbot-1`. Nó nối vào mạng `btt_internal` để gọi `btt-backend-1` (ingest) và `btt-postgres-1` (ghi thẳng khi backend tắt), nên **trang quản trị phải chạy trước**. Hướng dẫn đầy đủ ở `deploy/HUONG-DAN-DEPLOY.md` của repo chatbot. Cập nhật trang quản trị trước, chatbot sau (chatbot gửi thêm trường `contactReply`).

## Phương án dự phòng khi tên miền chưa chạy được

Dùng `docker-compose.test.yml` (cổng 8081 chỉ mở trong server) và đường hầm SSH từ máy bạn:
`docker compose -f docker-compose.yml -f docker-compose.test.yml up -d --build`, `ssh -L 8081:127.0.0.1:8081 <user>@<IP>`, rồi mở http://localhost:8081 (đặt tạm `FRONTEND_URL=http://localhost:8081`).
