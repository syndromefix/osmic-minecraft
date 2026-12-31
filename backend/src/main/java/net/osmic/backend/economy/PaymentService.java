package net.osmic.backend.economy;

import java.time.Duration;
import java.util.List;
import java.util.UUID;
import net.osmic.backend.auth.Hashing;
import net.osmic.backend.common.ApiException;
import net.osmic.backend.common.RateLimiter;
import net.osmic.backend.economy.EconomyDtos.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

@Service
public class PaymentService {
    private static final Logger log = LoggerFactory.getLogger(PaymentService.class);
    private final JdbcTemplate jdbc;
    private final ObjectProvider<PaymentGateway> gateway;
    private final EconomyService economy;
    private final RateLimiter limiter;
    private final ObjectMapper mapper;
    private final String webhookSecret;

    public PaymentService(JdbcTemplate jdbc, ObjectProvider<PaymentGateway> gateway, EconomyService economy,
                          RateLimiter limiter, ObjectMapper mapper,
                          @Value("${osmic.payments.webhook-secret:}") String webhookSecret) {
        this.jdbc = jdbc; this.gateway = gateway; this.economy = economy; this.limiter = limiter;
        this.mapper = mapper; this.webhookSecret = webhookSecret;
    }

    public PackagesResponse packages() {
        List<PackageDto> list = jdbc.query("""
                SELECT code, name, orbit_amount, bonus_orbit, price_minor, currency FROM orbit_packages
                WHERE active ORDER BY sort_order, price_minor""",
                (rs, i) -> new PackageDto(rs.getString(1), rs.getString(2), rs.getLong(3), rs.getLong(4), rs.getLong(5), rs.getString(6).trim()));
        return new PackagesResponse(gateway.getIfAvailable() != null, list);
    }

    @Transactional
    public OrderResponse createOrder(UUID account, String packageCode) {
        PaymentGateway gw = gateway.getIfAvailable();
        if (gw == null) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "payments_not_configured", "Приём платежей ещё не подключён");
        limiter.check("order:" + account, 10, Duration.ofHours(1));
        List<Object[]> p = jdbc.query("SELECT id, name, orbit_amount + bonus_orbit, price_minor, currency FROM orbit_packages WHERE code=? AND active",
                (rs, i) -> new Object[]{rs.getLong(1), rs.getString(2), rs.getLong(3), rs.getLong(4), rs.getString(5).trim()}, packageCode);
        if (p.isEmpty()) throw new ApiException(HttpStatus.NOT_FOUND, "not_found", "Пакет не найден");
        Object[] pk = p.get(0);
        UUID orderId = jdbc.queryForObject(
                "INSERT INTO payment_orders (account_id, package_id, orbit_total, amount_minor, currency) VALUES (?,?,?,?,?) RETURNING id",
                UUID.class, account, pk[0], pk[2], pk[3], pk[4]);
        String url = gw.createPayment(orderId, (Long) pk[3], (String) pk[4], "ORBIT: " + pk[1]);
        return new OrderResponse(url);
    }

    /**
     * Подтверждение платежа от провайдера. Подпись: hex HMAC-SHA256 от сырого тела с секретом из окружения.
     * Идемпотентно: повторный вызов не зачисляет ORBIT второй раз. Сумма проверяется по заказу в БД.
     * failed не окончателен: игрок может оплатить тот же заказ со второй попытки, а события — прийти не по порядку.
     * Окончателен только paid.
     */
    @Transactional
    public void webhook(String rawBody, String signature) {
        if (webhookSecret.isBlank())
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "payments_not_configured", "Приём платежей не настроен");
        if (signature == null || !Hashing.constantTimeEquals(Hashing.hmacHex(webhookSecret, rawBody), signature.trim().toLowerCase()))
            throw new ApiException(HttpStatus.UNAUTHORIZED, "bad_signature", "Неверная подпись");

        WebhookEvent ev;
        UUID orderId;
        try {
            ev = mapper.readValue(rawBody, WebhookEvent.class);
            orderId = UUID.fromString(ev.orderRef());
        } catch (Exception e) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "bad_request", "Некорректное тело запроса");
        }
        if ("failed".equals(ev.status())) {
            jdbc.update("UPDATE payment_orders SET status='failed' WHERE id=? AND status='pending'", orderId);
            return;
        }
        if (!"paid".equals(ev.status()) || ev.providerPaymentId() == null || ev.providerPaymentId().isBlank())
            throw new ApiException(HttpStatus.BAD_REQUEST, "bad_request", "Неподдерживаемый статус");

        List<Object[]> upd = jdbc.query("""
                UPDATE payment_orders SET status='paid', paid_at=now(), provider_payment_id=?
                WHERE id=? AND status IN ('pending','failed') AND amount_minor=? AND currency=? RETURNING account_id, orbit_total""",
                (rs, i) -> new Object[]{rs.getObject(1, UUID.class), rs.getLong(2)},
                ev.providerPaymentId(), orderId, ev.amountMinor(), ev.currency());
        if (upd.isEmpty()) {
            List<String> st = jdbc.query("SELECT status FROM payment_orders WHERE id=?", (rs, i) -> rs.getString(1), orderId);
            if (st.isEmpty()) throw new ApiException(HttpStatus.NOT_FOUND, "not_found", "Заказ не найден");
            if ("paid".equals(st.get(0))) return;   // повторная доставка — уже зачислено
            log.warn("Webhook mismatch for order {}", orderId);
            throw new ApiException(HttpStatus.BAD_REQUEST, "mismatch", "Сумма или валюта не совпадают с заказом");
        }
        economy.credit((UUID) upd.get(0)[0], (Long) upd.get(0)[1], "topup", "payment:" + orderId);
    }
}
