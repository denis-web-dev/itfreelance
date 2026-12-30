# Скачивает резервные копии itfreelance с сервера
$dest = Join-Path $env:USERPROFILE 'Backups\itfreelance'

# BatchMode: не ждать ввода пароля, когда скрипт запущен по расписанию
scp -p -o BatchMode=yes "itfreelance:/var/backups/itfreelance/*" $dest
if ($LASTEXITCODE -ne 0) { Write-Error 'Не удалось скачать копии'; exit 1 }

# На компьютере храним 30 дней
Get-ChildItem $dest -File |
	Where-Object { $_.Name -match '^(db|files)_' -and $_.LastWriteTime -lt (Get-Date).AddDays(-30) } |
	Remove-Item