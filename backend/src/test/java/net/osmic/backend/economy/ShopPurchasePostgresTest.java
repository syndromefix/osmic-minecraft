package net.osmic.backend.economy;

import static org.junit.jupiter.api.Assertions.*;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import javax.sql.DataSource;
import net.osmic.backend.activity.ActivityService;
import net.osmic.backend.admin.AdminService;
import net.osmic.backend.common.ApiException;
import net.osmic.backend.common.AuditService;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.EnableTransactionManagement;

/**
 * Покупка, отзыв и повторная покупка на настоящем PostgreSQL (блокировки и транзакции подменить нечем).
 * Без TEST_DB_URL (jdbc:postgresql://host:port/db), TEST_DB_USER, TEST_DB_PASSWORD тест пропускается.
 * Работает в собственной временной схеме и удаляет её за собой.
 */
@EnabledIfEnvironmentVariable(named = "TEST_DB_URL", matches = "jdbc:postgresql:.+")
class ShopPurchasePostgresTest {
    private static final String SCHEMA = "shop_test_" + UUID.randomUUID().toString().replace("-", "");
    private static final long PRICE = 100;
    private static final int THREADS = 16;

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
        @Bean ShopService shop(JdbcTemplate jdbc, EconomyService economy) {
            return new ShopService(jdbc, economy, new ActivityService(jdbc), new AuditService(jdbc));
        }
        /** Для отзыва предмета нужны только база и журнал аудита. */
        @Bean AdminService admin(JdbcTemplate jdbc, EconomyService economy) {
            return new AdminService(jdbc, null, new AuditService(jdbc), economy, new ActivityService(jdbc), null, null, null);
        }
    }

    private static AnnotationConfigApplicationContext ctx;
    private static JdbcTemplate jdbc;
    private static ShopService shop;
    private static AdminService admin;
    private UUID account;
    private String nick, code;
    private long itemId;

    @BeforeAll static void start() {
        ctx = new AnnotationConfigApplicationContext(Config.class);
        Flyway.configure().dataSource(ctx.getBean(DataSource.class)).schemas(SCHEMA).load().migrate();
        jdbc = ctx.getBean(JdbcTemplate.class);
        shop = ctx.getBean(ShopService.class);
        admin = ctx.getBean(AdminService.class);
    }

    @AfterAll static void stop() {
        if (ctx == null) return;
        ctx.getBean(JdbcTemplate.class).execute("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
        ctx.close();
    }

    @BeforeEach void player() {
        String id = UUID.randomUUID().toString().substring(0, 8);
        nick = "p_" + id;
        code = "wings_" + id;
        account = jdbc.queryForObject("INSERT INTO accounts (email, nickname, password_hash) VALUES (?,?,'x') RETURNING id",
                UUID.class, id + "@example.test", nick);
        itemId = jdbc.queryForObject("INSERT INTO cosmetic_items (code, name, type, price_orbit) VALUES (?,'Крылья','wings',?) RETURNING id",
                Long.class, code, PRICE);
    }

    private void fund(long amount) {
        jdbc.update("UPDATE accounts SET orbit_balance=orbit_balance+? WHERE id=?", amount, account);
        jdbc.update("INSERT INTO orbit_transactions (account_id, amount, balance_after, kind, idempotency_key) "
                + "VALUES (?,?,(SELECT orbit_balance FROM accounts WHERE id=?),'test',?)", account, amount, account, "test:" + UUID.randomUUID());
    }

    private void buy() { shop.purchase(account, code); }
    private void revoke() { admin.revokeItem(null, nick, code); }
    private String buyError() { return assertThrows(ApiException.class, this::buy).code(); }

    private void assertState(long balance, int debits, int owned) {
        assertEquals(balance, jdbc.queryForObject("SELECT orbit_balance FROM accounts WHERE id=?", Long.class, account), "баланс");
        assertEquals(balance, jdbc.queryForObject("SELECT COALESCE(sum(amount),0) FROM orbit_transactions WHERE account_id=?", Long.class, account), "сумма журнала");
        assertEquals(debits, jdbc.queryForObject("SELECT count(*) FROM orbit_transactions WHERE account_id=? AND kind='purchase'", Integer.class, account), "списания");
        assertEquals(owned, jdbc.queryForObject("SELECT count(*) FROM account_items WHERE account_id=?", Integer.class, account), "предметы");
    }

    /** Одновременные покупки: ровно одна успешна, остальные получают already_owned. */
    private void buyInParallel() throws Exception {
        CountDownLatch go = new CountDownLatch(1);
        List<Future<String>> results = new ArrayList<>();
        try (ExecutorService pool = Executors.newFixedThreadPool(THREADS)) {
            for (int i = 0; i < THREADS; i++) results.add(pool.submit(() -> {
                go.await();
                try { buy(); return "ok"; } catch (ApiException e) { return e.code(); }
            }));
            go.countDown();
            int ok = 0;
            for (Future<String> r : results) {
                if ("ok".equals(r.get())) ok++; else assertEquals("already_owned", r.get());
            }
            assertEquals(1, ok);
        }
    }

    @Test void canBuyAgainAfterEveryRevoke() {
        fund(1000);
        buy(); assertState(900, 1, 1);
        revoke(); assertState(900, 1, 0);
        buy(); assertState(800, 2, 1);
        revoke();
        buy(); assertState(700, 3, 1);
    }

    @Test void parallelRequestsAreDebitedOnce() throws Exception {
        fund(10_000);
        buyInParallel(); assertState(9900, 1, 1);
        revoke();
        buyInParallel(); assertState(9800, 2, 1);
    }

    @Test void ownedItemIsRejected() {
        fund(1000);
        buy();
        assertEquals("already_owned", buyError());
        assertState(900, 1, 1);
    }

    @Test void notEnoughBalanceChangesNothing() {
        fund(150);
        buy(); revoke();
        assertEquals("insufficient_funds", buyError());
        assertState(50, 1, 0);
    }

    /** Записи, сделанные до исправления, имеют ключ без уникальной части: они остаются и покупке не мешают. */
    @Test void oldLedgerRowDoesNotBlockPurchase() {
        fund(1000);
        String oldKey = "purchase:" + account + ":" + itemId;
        jdbc.update("INSERT INTO orbit_transactions (account_id, amount, balance_after, kind, idempotency_key) VALUES (?,?,900,'purchase',?)", account, -PRICE, oldKey);
        jdbc.update("UPDATE accounts SET orbit_balance=900 WHERE id=?", account);
        Map<String, Object> before = jdbc.queryForMap("SELECT * FROM orbit_transactions WHERE idempotency_key=?", oldKey);
        buy();
        assertEquals(before, jdbc.queryForMap("SELECT * FROM orbit_transactions WHERE idempotency_key=?", oldKey));
        assertState(800, 2, 1);
    }

    /**
     * Администратор выдаёт предмет, пока игрок его покупает. Пауза в триггере держит покупку между блокировкой аккаунта
     * и вставкой предмета: раньше выдача успевала вставить строку первой и обе транзакции ждали друг друга.
     */
    @Test void grantDuringPurchaseDoesNotDeadlock() throws Exception {
        fund(1000);
        jdbc.execute("""
                CREATE FUNCTION slow_purchase() RETURNS trigger LANGUAGE plpgsql AS $$
                BEGIN IF NEW.price_paid > 0 THEN PERFORM pg_sleep(1); END IF; RETURN NEW; END $$""");
        jdbc.execute("CREATE TRIGGER slow_purchase BEFORE INSERT ON account_items FOR EACH ROW EXECUTE FUNCTION slow_purchase()");
        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            Future<?> purchase = pool.submit(this::buy);
            Thread.sleep(300);
            Future<?> grant = pool.submit(() -> admin.grantItem(null, nick, code));
            purchase.get();
            grant.get();
        } finally {
            jdbc.execute("DROP TRIGGER slow_purchase ON account_items");
            jdbc.execute("DROP FUNCTION slow_purchase()");
        }
        assertState(900, 1, 1);
    }
}
