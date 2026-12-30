#!/usr/bin/env bash
# Копия базы и загруженных файлов, хранится 7 дней
set -euo pipefail
umask 027

DIR=/var/backups/itfreelance
STAMP=$(date +%Y-%m-%d_%H%M)

# Сначала пишем во временный файл, чтобы оборванная копия не выглядела целой
runuser -u postgres -- pg_dump -Fc itfreelance > "$DIR/db_$STAMP.dump.tmp"
mv "$DIR/db_$STAMP.dump.tmp" "$DIR/db_$STAMP.dump"

tar -czf "$DIR/files_$STAMP.tar.gz.tmp" -C /var/lib itfreelance
mv "$DIR/files_$STAMP.tar.gz.tmp" "$DIR/files_$STAMP.tar.gz"

find "$DIR" -type f -mtime +7 -delete
echo "Копия готова: $STAMP"
