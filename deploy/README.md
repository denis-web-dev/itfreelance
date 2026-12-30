# Развёртывание itfreelance

Сервер: Ubuntu 26.04, Node 24, PostgreSQL, nginx. Адрес: https://itfreelancers.ru

## Расположение

| Что                    | Где                                     |
| ---------------------- | --------------------------------------- |
| Код                    | /var/www/itfreelance (владелец deploy)  |
| Настройки и секреты    | backend/.env (в Git не хранится)        |
| Загрузки пользователей | /var/lib/itfreelance                    |
| Служба бэкенда         | /etc/systemd/system/itfreelance.service |
| Конфиг nginx           | /etc/nginx/sites-available/itfreelance  |

Бэкенд работает под пользователем itfreelance и слушает только 127.0.0.1:3000.

## Обновление

После слияния в main GitHub Actions прогоняет проверки и запускает на сервере
/usr/local/bin/itfreelance-deploy (копия: deploy/deploy.sh).

Запуск вручную, под пользователем deploy:

    itfreelance-deploy

Изменения deploy.sh сами на сервер не попадают: скрипт устанавливается вручную от root.

## Проверка и журнал

    curl https://itfreelancers.ru/api/health
    sudo journalctl -u itfreelance -n 50 --no-pager

## Резервные копии

Ежедневно в 03:30 по времени сервера: /var/backups/itfreelance, хранятся 7 дней.
На компьютер их забирает get-backups.ps1, там они хранятся 30 дней.

Проверка восстановления во временную базу:

    sudo -u postgres createdb itfreelance_restore_test
    cat ИМЯ_КОПИИ.dump | sudo -u postgres pg_restore --no-owner -d itfreelance_restore_test
    sudo -u postgres dropdb itfreelance_restore_test

## Мониторинг

.github/workflows/monitor.yml дважды в час проверяет сайт, API и срок сертификата.
