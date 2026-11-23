# Платежи и ORBIT

## Что работает сейчас
- Журнал ORBIT (`orbit_transactions`), баланс меняется только на сервере: транзакция, блокировка аккаунта `FOR UPDATE`,
  запрет отрицательного баланса (проверка в коде + CHECK в БД), уникальный `idempotency_key` у каждой записи.
- Магазин: цена берётся из БД, не от клиента; покупка предмета единоразовая (первичный ключ на владение), повторный клик
  даёт 409 `already_owned` без повторного списания.
- Смена ника за ORBIT: стоимость и пауза между сменами — в таблице `settings`.
- Пакеты пополнения и заказы (`orbit_packages`, `payment_orders`), вебхук подтверждения платежа с подписью.

## Чего нет
**Платёжный провайдер не подключён** (не выбран). Пока нет реализации интерфейса `PaymentGateway`, страница пополнения
честно сообщает «приём платежей не подключён», а создание заказа отвечает 503.

## Как подключить провайдера
1. Реализуйте `PaymentGateway` (`backend/.../economy/PaymentGateway.java`) как `@Component`: метод создаёт платёж у провайдера
   и возвращает ссылку на оплату.
2. Провайдер сообщает об оплате вашему серверу. Если формат его вебхука отличается, добавьте небольшой адаптер,
   который проверяет подпись провайдера и вызывает `PaymentService.webhook` (или его аналог) с нашим форматом ниже.
3. В `.env` задайте `PAYMENT_WEBHOOK_SECRET` (длинная случайная строка).

## Формат вебхука
`POST /api/v1/payments/webhook`, заголовок `X-Osmic-Signature` = hex HMAC-SHA256 от сырого тела с секретом.
```json
{"orderRef":"<uuid заказа>","providerPaymentId":"<id платежа у провайдера>","status":"paid","amountMinor":10000,"currency":"RUB"}
```
- Сумма и валюта сверяются с заказом в БД (подмена цены невозможна).
- Повторная доставка того же платежа не зачисляет ORBIT повторно (статус заказа + уникальные `provider_payment_id`
  и `idempotency_key = payment:<id заказа>`).
- `status: "failed"` помечает заказ неуспешным.

## Начислить ORBIT вручную
Обычно — в админ-панели (право `players.orbit`, docs/ADMIN.md): действие попадёт в журнал аудита.
Для разработки через SQL (запись в журнал ORBIT делается вместе с изменением баланса):
```bash
docker compose exec postgres psql -U osmic -d osmic -c "WITH u AS (UPDATE accounts SET orbit_balance=orbit_balance+1000 WHERE lower(nickname)=lower('Tester') RETURNING id, orbit_balance) INSERT INTO orbit_transactions (account_id, amount, balance_after, kind, idempotency_key) SELECT id, 1000, orbit_balance, 'admin_grant', 'dev-' || gen_random_uuid() FROM u;"
```
