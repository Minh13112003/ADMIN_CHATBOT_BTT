#!/usr/bin/env bash
# Sao lưu mỗi đêm: database (nén) + ảnh/PDF của khách, đẩy lên Google Drive bằng rclone.
# Chạy bằng cron của root (cần đọc volume Docker), ví dụ:
#   30 2 * * * /opt/btt-chat-admin/deploy/backup.sh >> /var/log/btt-backup.log 2>&1
# Cài rclone và nối Google Drive một lần: xem deploy/HUONG-DAN-DEPLOY.md mục 5.
#
# Biến tuỳ chỉnh (đặt trước lệnh hoặc trong crontab):
#   BACKUP_DIR   thư mục bản sao lưu database trên VPS (mặc định /var/backups/btt)
#   KEEP_DAYS    số ngày giữ bản database, cả trên VPS lẫn Drive (mặc định 14)
#   RCLONE_DEST  nơi đến trên Drive (mặc định gdrive-mahoa: = kết nối mã hoá, file lên Drive đã bị mã hoá)
set -euo pipefail

DEST="${BACKUP_DIR:-/var/backups/btt}"
KEEP_DAYS="${KEEP_DAYS:-14}"
RCLONE_DEST="${RCLONE_DEST:-gdrive-mahoa:}"
RCLONE_DEST="${RCLONE_DEST%/}"

# Không chạy chồng 2 lần cùng lúc (ví dụ lần trước chưa xong đã tới giờ lần sau).
exec 9>/var/lock/btt-backup.lock
flock -n 9 || { echo "$(date -Is) đang có một lần sao lưu khác chạy, bỏ qua"; exit 0; }

command -v rclone >/dev/null || { echo "$(date -Is) LỖI: chưa cài rclone"; exit 1; }
rclone listremotes | grep -q "^${RCLONE_DEST%%:*}:$" || { echo "$(date -Is) LỖI: rclone chưa có kết nối '${RCLONE_DEST%%:*}'"; exit 1; }

mkdir -p "$DEST"

# 1. Database: xuất ra file nén, giữ trên VPS rồi đẩy lên Drive.
FILE="$DEST/btt-$(date +%Y%m%d-%H%M).sql.gz"
docker exec btt-postgres-1 pg_dump -U btt -d btt --no-owner | gzip > "$FILE"
chmod 600 "$FILE"   # bản sao lưu chứa tên, số điện thoại của khách
# File rỗng hoặc quá nhỏ nghĩa là pg_dump hỏng: dừng, không đẩy bản hỏng lên Drive.
[ "$(stat -c %s "$FILE")" -gt 1000 ] || { echo "$(date -Is) LỖI: bản database quá nhỏ, có thể pg_dump hỏng: $FILE"; exit 1; }
rclone copy "$FILE" "$RCLONE_DEST/database" --transfers 1
echo "$(date -Is) database: đã lưu $FILE ($(du -h "$FILE" | cut -f1)) và đẩy lên Drive"

# 2. Ảnh/PDF (volume files-data): chỉ chép file mới lên Drive, file đã có thì bỏ qua.
# `copy` không bao giờ xoá trên Drive, nên file xoá nhầm trên VPS vẫn còn bản ở Drive.
FILES_DIR="$(docker volume inspect btt_files-data --format '{{ .Mountpoint }}')"
rclone copy "$FILES_DIR" "$RCLONE_DEST/files" --transfers 4 --stats-one-line --stats 0 -v 2>&1 | tail -3
echo "$(date -Is) ảnh/PDF: đã đồng bộ lên Drive ($(du -sh "$FILES_DIR" | cut -f1) trên VPS)"

# 3. Dọn bản database cũ (VPS và Drive). Các bản files-*.tar.gz của script cũ cũng hết hạn dần theo.
find "$DEST" -name 'btt-*.sql.gz' -mtime +"$KEEP_DAYS" -delete
find "$DEST" -name 'files-*.tar.gz' -mtime +"$KEEP_DAYS" -delete
rclone delete "$RCLONE_DEST/database" --min-age "${KEEP_DAYS}d"
echo "$(date -Is) xong"
