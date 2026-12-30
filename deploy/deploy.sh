#!/usr/bin/env bash
# Обновление itfreelance из ветки main
set -euo pipefail

# Не даём двум обновлениям идти одновременно
exec 9> /tmp/itfreelance-deploy.lock
flock -n 9 || { echo "Обновление уже идёт"; exit 1; }

cd /var/www/itfreelance
git pull --ff-only origin main

cd backend
npm ci
npx prisma generate
npx prisma migrate deploy

cd ../frontend
npm ci
npm run build -- --outDir dist.new --emptyOutDir
rm -rf dist.old
if [ -d dist ]; then mv dist dist.old; fi
mv dist.new dist

sudo /usr/bin/systemctl restart itfreelance
curl -fsS --retry 10 --retry-delay 1 --retry-connrefused http://127.0.0.1:3000/api/health
echo
echo "Готово: $(git -C .. log -1 --oneline)"
