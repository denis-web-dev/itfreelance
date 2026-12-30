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
