package net.osmic.backend.economy;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import javax.sql.DataSource;
import net.osmic.backend.auth.Hashing;
import net.osmic.backend.common.ApiException;
import net.osmic.backend.common.RateLimiter;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.EnableTransactionManagement;
import tools.jackson.databind.ObjectMapper;

/**
 * Порядок и повторы событий от платёжного провайдера на настоящем PostgreSQL.
 * Без TEST_DB_URL (jdbc:postgresql://host:port/db), TEST_DB_USER, TEST_DB_PASSWORD тест пропускается.
 * Работает в собственной временной схеме и удаляет её за собой.
 */
@EnabledIfEnvironmentVariable(named = "TEST_DB_URL", matches = "jdbc:postgresql:.+")
class PaymentWebhookPostgresTest {
    private static final String SCHEMA = "payment_test_" + UUID.randomUUID().toString().replace("-", "");
    private static final String SECRET = "test-webhook-secret";
    private static final long ORBIT = 550, PRICE = 10_000;

    @Configuration
    @EnableTransactionManagement(proxyTargetClass = true)
    static class Config {
        @Bean DataSource dataSource() {
            String url = System.getenv("TEST_DB_URL");
            return new DriverManagerDataSource(url + (url.contains("?") ? "&" : "?") + "currentSchema=" + SCHEMA,
                    System.getenv("TEST_DB_USER"), System.getenv("TEST_DB_PASSWORD"));
        }
        @Bean PlatformTransactionManager tx(DataSource ds) { return new DataSourceTransactionManager(ds); }
        @Bean JdbcTemplate jdbc(DataSource ds) { return new JdbcTemplate(ds); }
        @Bean EconomyService economy(JdbcTemplate jdbc) { return new EconomyService(jdbc); }
        /** Провайдер и лимиты нужны только при создании заказа, вебхук их не использует. */
        @Bean PaymentService payments(JdbcTemplate jdbc, EconomyService economy, ObjectProvider<PaymentGateway> gateway) {
            return new PaymentService(jdbc, gateway, economy, mock(RateLimiter.class), new ObjectMapper(), SECRET);
        }
    }

    private static AnnotationConfigApplicationContext ctx;
    private static JdbcTemplate jdbc;
    private static PaymentService payments;
    private UUID account, order;
    private String paymentId;

    @BeforeAll static void start() {
        ctx = new AnnotationConfigApplicationContext(Config.class);
        Flyway.configure().dataSource(ctx.getBean(DataSource.class)).schemas(SCHEMA).load().migrate();
        jdbc = ctx.getBean(JdbcTemplate.class);
        payments = ctx.getBean(PaymentService.class);
    }

    @AfterAll static void stop() {
        if (ctx == null) return;
        ctx.getBean(JdbcTemplate.class).execute("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
        ctx.close();
    }

    @BeforeEach void order() {
        String id = UUID.randomUUID().toString().substring(0, 8);
        paymentId = "pay_" + id;
        account = jdbc.queryForObject("INSERT INTO accounts (email, nickname, password_hash) VALUES (?,?,'x') RETURNING id",
                UUID.class, id + "@example.test", "p_" + id);
        Long pack = jdbc.queryForObject("INSERT INTO orbit_packages (code, name, orbit_amount, price_minor, currency) VALUES (?,'Пакет',?,?,'RUB') RETURNING id",
                Long.class, "pack_" + id, ORBIT, PRICE);
        order = jdbc.queryForObject("INSERT INTO payment_orders (account_id, package_id, orbit_total, amount_minor, currency) VALUES (?,?,?,?,'RUB') RETURNING id",
                UUID.class, account, pack, ORBIT, PRICE);
    }

    private void send(String status, long amount, String currency) {
        String body = """
                {"orderRef":"%s","providerPaymentId":"%s","status":"%s","amountMinor":%d,"currency":"%s"}"""
                .formatted(order, paymentId, status, amount, currency);
        payments.webhook(body, Hashing.hmacHex(SECRET, body));
    }
    private void paid() { send("paid", PRICE, "RUB"); }
    private void failed() { send("failed", PRICE, "RUB"); }

    private void refused(long amount, String currency) {
        ApiException e = assertThrows(ApiException.class, () -> send("paid", amount, currency));
        assertEquals(400, e.status().value());
        assertEquals("mismatch", e.code());
    }

    private void assertState(String status, int credits) {
        assertEquals(status, jdbc.queryForObject("SELECT status FROM payment_orders WHERE id=?", String.class, order), "статус заказа");
        assertEquals(credits, jdbc.queryForObject("SELECT count(*) FROM orbit_transactions WHERE account_id=?", Integer.class, account), "зачисления");
        assertEquals(credits * ORBIT, jdbc.queryForObject("SELECT orbit_balance FROM accounts WHERE id=?", Long.class, account), "баланс");
        boolean isPaid = "paid".equals(status);
        assertEquals(isPaid, jdbc.queryForObject("SELECT paid_at IS NOT NULL FROM payment_orders WHERE id=?", Boolean.class, order), "время оплаты");
        assertEquals(isPaid ? paymentId : null, jdbc.queryForObject("SELECT provider_payment_id FROM payment_orders WHERE id=?", String.class, order), "id платежа");
    }

    /** Отправляет события одновременно; ни одно не должно закончиться ошибкой. */
    private void inParallel(List<Runnable> events) throws Exception {
        CountDownLatch go = new CountDownLatch(1);
        List<Future<?>> results = new ArrayList<>();
        try (ExecutorService pool = Executors.newFixedThreadPool(events.size())) {
            for (Runnable e : events) results.add(pool.submit(() -> { go.await(); e.run(); return null; }));
            go.countDown();
            for (Future<?> r : results) r.get();
        }
    }

    @Test void repeatedPaidIsCreditedOnce() {
        paid(); assertState("paid", 1);
        paid(); assertState("paid", 1);
    }

    @Test void paidAfterFailedIsCreditedOnce() {
        failed(); assertState("failed", 0);
        failed(); assertState("failed", 0);
        paid(); assertState("paid", 1);
        paid(); assertState("paid", 1);
    }

    @Test void lateFailedDoesNotUndoPaid() {
        failed(); paid(); failed();
        assertState("paid", 1);
        paid(); assertState("paid", 1);
    }

    @Test void wrongAmountOrCurrencyIsRefused() {
        refused(PRICE - 1, "RUB"); refused(PRICE, "USD");
        assertState("pending", 0);
        failed();
        refused(PRICE - 1, "RUB"); refused(PRICE, "USD");
        assertState("failed", 0);
        paid(); assertState("paid", 1);   // отказ не мешает настоящей оплате
    }

    @Test void simultaneousPaidIsCreditedOnce() throws Exception {
        inParallel(List.of(this::paid, this::paid));
        assertState("paid", 1);
    }

    @Test void simultaneousPaidAfterFailedIsCreditedOnce() throws Exception {
        failed();
        inParallel(List.of(this::paid, this::paid));
        assertState("paid", 1);
    }

    /** В каком бы порядке база ни выполнила события, оплата побеждает. */
    @Test void simultaneousPaidAndFailedEndsPaid() throws Exception {
        for (int i = 0; i < 20; i++) {
            order();
            inParallel(List.of(this::failed, this::paid));
            assertState("paid", 1);
        }
    }
}
