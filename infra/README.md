# infra — эксплуатация

| Файл | Для чего |
|---|---|
| `nginx.conf` | nginx для production: HTTPS, проксирование на сайт и backend, закрытие внутреннего API снаружи — [PRODUCTION](../docs/PRODUCTION.md) |
| `backup.sh`, `restore.sh` | Резервная копия базы и восстановление (Linux-сервер, запускать из корня проекта) |
| `publish-launcher.sh` | Публикация релиза лаунчера на сайт: копирует установщики в `downloads/`, пишет `latest.json` и `updater.json` — [LAUNCHER → Релиз](../docs/LAUNCHER.md#релиз-и-публикация-на-сайте) |
| `dev-seed-shop.sql` | Тестовые товары и пакеты ORBIT, **только для разработки** |

Скрипты `*.sh` — исполняемые (`+x`) и всегда с окончаниями строк LF.
