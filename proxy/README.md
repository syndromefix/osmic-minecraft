# proxy — Velocity *(Фаза B, не написан)*

Единственная публичная точка входа в игровую сеть: offline-режим, forwarding-секрет и **проверка токена входа из лаунчера**.

Контракт со стороны backend уже готов:
1. Лаунчер получает токен: `POST /api/v1/me/launcher-session` (действует 120 секунд) и передаёт его игре в переменной окружения `OSMIC_LAUNCH_TOKEN`.
2. Прокси проверяет токен: `POST /api/v1/internal/launcher/verify` с ключом `X-Osmic-Server-Key` → `{nickname, mode}`; токен одноразовый.

Подробности — [docs/INTERNAL_API.md](../docs/INTERNAL_API.md#post-apiv1internallauncherverify--проверка-токена-входа), план — [ROADMAP](../ROADMAP.md).
