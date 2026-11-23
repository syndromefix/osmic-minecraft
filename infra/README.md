# infra — эксплуатация

- `nginx.conf` — nginx для production: HTTPS, проксирование на сайт и backend, закрытие внутреннего API снаружи (docs/PRODUCTION.md).
- `backup.sh` / `restore.sh` — резервная копия базы и восстановление (Linux-сервер, запускать из корня проекта).
- `dev-seed-shop.sql` — тестовые товары и пакеты ORBIT, **только для разработки**.
