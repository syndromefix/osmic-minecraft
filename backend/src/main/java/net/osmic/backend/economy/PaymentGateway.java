package net.osmic.backend.economy;

import java.util.UUID;

/**
 * Адаптер платёжного провайдера. Реализаций пока НЕТ (провайдер не выбран): пока в контексте нет ни одного
 * бина этого типа, приём платежей честно отключён (PackagesResponse.available=false, создание заказа = 503).
 * Чтобы подключить провайдера: реализуйте интерфейс как @Component, верните ссылку на оплату, а подтверждение
 * оплаты отправляйте на POST /api/v1/payments/webhook (см. docs/PAYMENTS.md).
 */
public interface PaymentGateway {
    String createPayment(UUID orderId, long amountMinor, String currency, String description);
}
