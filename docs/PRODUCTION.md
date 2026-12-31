# Запуск для игроков (production)

Пошаговая инструкция: от пустого VPS до работающего сайта с HTTPS, бэкапами и лаунчером для скачивания.

- [1. Что нужно](#1-что-нужно) · [2. Сервер](#2-подготовка-сервера-по-ssh) · [3. Проект](#3-загрузка-проекта) · [4. Секреты](#4-секреты-и-настройки-env) · [5. HTTPS](#5-https-сертификат) · [6. Запуск](#6-запуск)
- [7. Первый админ](#7-первый-главный-админ-и-начальное-наполнение) · [8. Логотип](#8-логотип-и-картинки) · [9. Бэкапы](#9-резервные-копии) · [10. Обновление](#10-обновление) · [11. Мониторинг](#11-мониторинг-и-обслуживание) · [12. Чек-лист](#12-чек-лист-перед-открытием-для-всех) · [13. Игровые серверы](#13-игровые-серверы) · [14. Лаунчер](#14-лаунчер-для-игроков)

> Честно о готовности: сайт и backend проверены вручную (Фаза A), игровых серверов (Фаза B) пока нет, автоматические тесты есть только у backend,
> нагрузочное тестирование не проводилось. Используйте этот документ для закрытого теста и подготовки к запуску.
> Прежде чем открывать сайт всем, пройдите чек-лист в разделе 12.

## 1. Что нужно
- Сервер (VPS) на Linux, Ubuntu 22.04/24.04. Минимум для начала: 2 vCPU, 4 ГБ RAM, 40 ГБ диска.
- Домен (например `osmic.example`), A-запись на IP сервера.
- Почтовый SMTP-сервис (для кодов подтверждения): любой почтовый сервис или свой SMTP. Нужны хост, порт (587), логин, пароль, адрес отправителя на вашем домене.
- Защита от DDoS на стороне провайдера/CDN (приложение само полноценной DDoS-защиты не обеспечивает).

## 2. Подготовка сервера (по SSH)
```bash
sudo apt update && sudo apt -y upgrade
curl -fsSL https://get.docker.com | sudo sh            # установка Docker и docker compose
sudo usermod -aG docker $USER                           # затем выйдите и зайдите по SSH заново
sudo ufw allow OpenSSH && sudo ufw allow 80/tcp && sudo ufw allow 443/tcp
sudo ufw enable
```
Порты 5432 (база), 6379 (Redis), 8080 (backend), 3000 (сайт) в проекте привязаны к `127.0.0.1`: снаружи недоступны. Не открывайте их в файрволе.
Позже для Minecraft понадобится порт 25565 (Фаза B).

## 3. Загрузка проекта
```bash
sudo mkdir -p /opt/osmic && sudo chown $USER /opt/osmic
# с вашего компьютера, Linux: scp -r ./osmic-minecraft/* ./osmic-minecraft/.env.example user@IP_СЕРВЕРА:/opt/osmic/
# Windows (PowerShell): scp -r C:\путь\к\проекту\* C:\путь\к\проекту\.env.example user@IP_СЕРВЕРА:/opt/osmic/
# или на сервере: git clone https://github.com/syndromefix/osmic-minecraft.git /opt/osmic
cd /opt/osmic
```
`.env.example` указан отдельно, потому что `*` не захватывает файлы с точкой в начале имени. Не копируйте на сервер файл `.env` со своего компьютера: на сервере создайте свой (шаг 4).

## 4. Секреты и настройки (.env)
```bash
cp .env.example .env
# сгенерировать случайные значения:
openssl rand -hex 32    # используйте для OSMIC_PEPPER, OSMIC_SERVER_API_KEY, PAYMENT_WEBHOOK_SECRET, POSTGRES_PASSWORD (по отдельному значению на каждое)
nano .env
```
Что заполнить:
| Переменная | Значение |
|---|---|
| `POSTGRES_PASSWORD` | длинный случайный пароль |
| `OSMIC_PEPPER` | случайная строка 32+ символов. **Не менять после запуска**: иначе не подойдут выданные коды подтверждения |
| `OSMIC_SERVER_API_KEY` | случайная строка 32+ символов, нужна игровым серверам |
| `OSMIC_INITIAL_ORBIT` | сколько ORBIT выдавать при подтверждении почты (обычно 0) |
| `OSMIC_REACTION_MIN_AGE_HOURS` | **24** (защита лайков от накрутки; в dev стоит 0) |
| `MAIL_HOST`, `MAIL_PORT`, `MAIL_USER`, `MAIL_PASSWORD`, `MAIL_FROM` | данные вашего SMTP; `MAIL_AUTH=true`, `MAIL_STARTTLS=true` (порт 587) |
| `PAYMENT_WEBHOOK_SECRET` | заполняйте при подключении платёжной системы ([PAYMENTS](PAYMENTS.md)) |
Файл `.env` никому не показывайте и не коммитьте в репозиторий.

## 5. HTTPS-сертификат
Замените `YOUR_DOMAIN` на ваш домен в шаблоне nginx и получите сертификат (порт 80 должен быть свободен, nginx пока не запущен):
```bash
sed -i 's/YOUR_DOMAIN/osmic.example/g' infra/nginx.conf
mkdir -p infra/certs infra/certbot-www
docker run --rm -p 80:80 -v "$PWD/infra/certs:/etc/letsencrypt:z" certbot/certbot certonly --standalone \
  -d osmic.example --email you@example.com --agree-tos --no-eff-email
```
Продление (сертификаты живут 90 дней). Добавьте в cron (`crontab -e`) раз в неделю:
```bash
0 3 * * 1 cd /opt/osmic && docker run --rm -v "$PWD/infra/certs:/etc/letsencrypt:z" -v "$PWD/infra/certbot-www:/var/www/certbot:z" certbot/certbot renew --webroot -w /var/www/certbot --quiet && docker compose -f docker-compose.yml -f docker-compose.prod.yml exec nginx nginx -s reload
```

> **SELinux (Fedora, RHEL, Rocky, Alma).** Флаг `z` у томов (здесь и в compose-файлах) ставит файлам метку `container_file_t`, иначе контейнеры получают `Permission denied`. Отключать SELinux не нужно; без SELinux флаг ничего не меняет.
> - Именно `z`, а не `Z`: папку `infra/certs` используют два контейнера — nginx и certbot. Продлённые сертификаты получают метку сами.
> - Метка остаётся на файлах хоста. Не подставляйте вместо `infra/certs` системные папки вроде `/etc/letsencrypt`: Docker переразметит и их, и службы хоста могут потерять к ним доступ.
> - Права на ключи (`600`, root) не меняются, том nginx остаётся только для чтения.

> Размер загрузок: nginx пропускает тела запросов до 4 МБ (`client_max_body_size 4m` в `infra/nginx.conf`), backend принимает файлы до 3 МБ. Это нужно для картинок форума и баннеров гильдий.

## 6. Запуск
```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
docker compose ps                                  # все сервисы Up; у postgres и redis — ещё и (healthy)
docker compose logs backend --tail 50              # в конце: Started OsmicBackendApplication
curl -s http://127.0.0.1:8080/actuator/health      # в ответе есть "status":"UP"
```
Откройте `https://ваш-домен`. Миграции базы применяются автоматически при старте backend.
MailHog в production не запускается (он в профиле dev).

## 7. Первый Главный Админ и начальное наполнение
1. Зарегистрируйтесь на сайте, подтвердите почту кодом из письма.
2. Выдайте себе должность Главного Админа ([ADMIN](ADMIN.md#1-как-получить-первого-главного-админа-один-раз-через-базу)).
3. В `/admin` заведите: цены привилегий (Магазин → Привилегии), цены плаща и разбана/размута, пакеты ORBIT, новости, достижения, сезон. Структура форума уже создана миграцией; её можно менять.
Тестовый SQL `infra/dev-seed-shop.sql` на production **не запускать**.

## 8. Логотип и картинки
Положите файлы в `website/public/brand/` ([BRANDING](BRANDING.md)) и пересоберите сайт: `docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build website`.

## 9. Резервные копии
```bash
./infra/backup.sh                    # копия в backups/ (хранятся 14 последних)
crontab -e                           # раз в сутки в 04:00:
0 4 * * * cd /opt/osmic && ./infra/backup.sh >> backups/backup.log 2>&1
./infra/restore.sh backups/osmic_2026-11-14_0400.dump     # восстановление (спросит подтверждение)
```
Копируйте папку `backups/` на другой сервер/хранилище: копия на том же диске не спасёт от потери диска. **Проверьте восстановление на тестовом сервере до запуска.**
Также сохраните `.env` в безопасном месте отдельно (без `OSMIC_PEPPER` старые коды и подписи не пройдут).

## 10. Обновление
```bash
cd /opt/osmic
./infra/backup.sh                                                       # всегда сначала копия!
# загрузите новые файлы проекта (не затирая .env, infra/certs и backups)
sed -i 's/YOUR_DOMAIN/osmic.example/g' infra/nginx.conf                  # новый шаблон снова без домена: подставьте свой, как в разделе 5
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
# первое обновление с исправлением сброса пароля: здесь выполните разовую команду, см. ниже
docker compose -f docker-compose.yml -f docker-compose.prod.yml run --rm --no-deps nginx nginx -t \
  && docker compose -f docker-compose.yml -f docker-compose.prod.yml restart nginx
docker compose logs backend --tail 50
```
Перезапуск nginx обязателен, если изменился `infra/nginx.conf`: ни `up -d --build`, ни `nginx -s reload` не подхватывают заменённый файл, и сервер продолжает работать по старым правилам. Если `nginx -t` сообщает об ошибке, перезапуска не будет: исправьте файл и повторите команду.

> **Один раз: при первом обновлении на версию с исправлением сброса пароля (#18).** Сразу после `up -d --build`, когда старый backend уже заменён, отмените все выданные коды:
> ```bash
> docker compose exec postgres psql -U osmic -d osmic -c "UPDATE security_codes SET consumed_at=now() WHERE consumed_at IS NULL;"
> ```
> Коды, выданные старой версией, действуют ещё до 15 минут, и ими можно злоупотребить. Игроки, которые ждали код для сброса пароля или смены почты, просто запрашивают новый. При следующих обновлениях этот шаг не нужен.

Миграции применяются сами. Откат: `./infra/restore.sh` последней копии и возврат прежних файлов проекта. Не редактируйте уже применённые файлы `V*.sql`, только добавляйте новые.

## 11. Мониторинг и обслуживание
```bash
docker compose ps
docker compose logs -f backend            # логи в реальном времени (Ctrl+C)
docker stats --no-stream                  # нагрузка CPU/RAM по контейнерам
df -h                                     # место на диске
```
Ограничьте рост логов Docker: создайте `/etc/docker/daemon.json` со строкой `{"log-driver":"json-file","log-opts":{"max-size":"20m","max-file":"5"}}` и перезапустите Docker (`sudo systemctl restart docker`, затем `docker compose ... up -d`).
Проверка доступности снаружи: настройте любой внешний монитор (UptimeRobot и т. п.) на `https://ваш-домен/api/v1/network/status`.

## 12. Чек-лист перед открытием для всех
- [ ] Все секреты в `.env` случайные и уникальные; `OSMIC_REACTION_MIN_AGE_HOURS=24`.
- [ ] Реальная почта отправляет коды (зарегистрируйте тестовый аккаунт с внешней почтой).
- [ ] HTTPS работает, HTTP перенаправляется на HTTPS.
- [ ] `https://ваш-домен/api/v1/internal/matches` и `/api/v1/internal/launcher/verify` отвечают 404 (внутренний API закрыт nginx). Так же отвечают обходные формы: `/api/v1/internal;x/matches`, `/api/v1;x/internal/matches`, `/API/v1/internal/matches`, `/_next/image?w=640&q=75&url=%2Fapi%2Fv1%2Finternal%2Fmatches`.
  Проверяйте `curl -i --path-as-is` с путём в кавычках: 404 должна быть страницей nginx, а не JSON от backend.
- [ ] Порты 5432, 6379, 8080, 3000 недоступны снаружи (проверка: `nmap` с другого компьютера или онлайн-сканер).
- [ ] Восстановление из резервной копии проверено.
- [ ] Включена защита от DDoS (CDN/провайдер).
- [ ] Главный Админ назначен; роли персонала выданы по минимуму прав.
- [ ] Цены привилегий, плаща и разбана/размута, пакеты ORBIT и правила форума заполнены; юридические страницы (оферта, политика обработки данных) подготовлены, если принимаете платежи.
- [ ] Платёжный провайдер подключён и проверен тестовыми платежами ([PAYMENTS](PAYMENTS.md)), иначе пополнение отключено.
- [ ] Лаунчер опубликован: `https://ваш-домен/download` показывает установщики и контрольные суммы; обновление проверено (раздел 14).
- [ ] Пройдены тесты backend, включая тесты с PostgreSQL ([DEVELOPMENT](DEVELOPMENT.md#тесты)), и нагрузочная проверка на ожидаемое число игроков.

## 13. Игровые серверы
Начнутся в Фазе B (OSMIC Core, Velocity, лобби, см. [ROADMAP](../ROADMAP.md)). Они будут обращаться к backend по внутреннему адресу с заголовком `X-Osmic-Server-Key` ([INTERNAL_API](INTERNAL_API.md)). Порт Minecraft (25565) открывается только на proxy (Velocity), backend-серверы закрываются от прямого доступа.

## 14. Лаунчер для игроков
Кнопка «Скачать лаунчер» на сайте ведёт на `/download`, где лежат установщики Windows и Linux. Релизы хранятся в папке `downloads/` на сервере (смонтирована в контейнер сайта только для чтения — см. `docker-compose.yml`).
1. Один раз создайте ключи подписи обновлений и настройте GitHub Actions — [LAUNCHER → Релиз](LAUNCHER.md#релиз-и-публикация-на-сайте).
2. Соберите релиз (тег `launcher-vX.Y.Z`), скачайте артефакты на сервер и опубликуйте:
   ```bash
   SITE_URL=https://ваш-домен infra/publish-launcher.sh 0.1.0 /opt/osmic/artifacts "Заметки к релизу"
   ```
   Перезапуск не нужен. Проверьте `https://ваш-домен/download`.
3. Адреса, вшитые в лаунчер при сборке (`OSMIC_API_BASE`, `OSMIC_SITE_URL`, `OSMIC_SERVER_ADDRESS`), должны указывать на боевой домен и **`https://`**.
4. Папку `downloads/` включайте в резервное копирование вместе с `.env`; приватный ключ подписи обновлений храните отдельно и офлайн.
