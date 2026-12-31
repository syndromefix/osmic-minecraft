package net.osmic.backend.auth;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import javax.sql.DataSource;
import net.osmic.backend.auth.Dtos.*;
import net.osmic.backend.common.ApiException;
import net.osmic.backend.common.RateLimiter;
import org.springframework.http.HttpStatus;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.annotation.EnableTransactionManagement;

/**
 * Захват неподтверждённого аккаунта и очистка — на настоящем PostgreSQL (блокировки, уникальные индексы, внешние ключи).
 * Запускается, если задан OSMIC_TEST_DB_URL (jdbc:postgresql://…), OSMIC_TEST_DB_USER, OSMIC_TEST_DB_PASSWORD.
 * Работает в собственной временной схеме и удаляет её после себя.
 */
@EnabledIfEnvironmentVariable(named = "OSMIC_TEST_DB_URL", matches = "jdbc:postgresql:.+")
class PendingRegistrationPostgresTest {
    private static final String SCHEMA = "osmic_test_" + UUID.randomUUID().toString().replace("-", "");
    private static final String MAIL = "victim@example.com", EVIL = "attacker-pass", GOOD = "victim-pass-1";
    private static final Map<String, String> CODES = new ConcurrentHashMap<>();   // почта -> последний код
    private static final List<String> SENT_TO = new java.util.concurrent.CopyOnWriteArrayList<>();
    private static final Map<String, Integer> HITS = new ConcurrentHashMap<>();
    private static AnnotationConfigApplicationContext ctx;
    private static JdbcTemplate jdbc;
    private static AuthService auth;
    private static PendingAccounts pending;

    @Configuration
    @EnableTransactionManagement(proxyTargetClass = true)
    static class Config {
        @Bean DataSource dataSource() {
            String url = System.getenv("OSMIC_TEST_DB_URL");
            return new DriverManagerDataSource(url + (url.contains("?") ? "&" : "?") + "currentSchema=" + SCHEMA,
                    System.getenv("OSMIC_TEST_DB_USER"), System.getenv("OSMIC_TEST_DB_PASSWORD"));
        }
        @Bean DataSourceTransactionManager tx(DataSource ds) { return new DataSourceTransactionManager(ds); }
        @Bean JdbcTemplate jdbc(DataSource ds) { return new JdbcTemplate(ds); }
        @Bean PendingAccounts pending(JdbcTemplate j) { return new PendingAccounts(j, 24); }
        @Bean AuthService auth(JdbcTemplate j, PendingAccounts p) {
            MailService mail = mock(MailService.class);
            doAnswer(i -> { SENT_TO.add(i.getArgument(0)); return CODES.put(i.<String>getArgument(0).toLowerCase(), i.getArgument(2)); })
                    .when(mail).sendVerificationCode(anyString(), anyString(), anyString());
            return new AuthService(j, mail, limiter(), p, "p".repeat(32), 30, 10, 5, 100);
        }
    }

    /** Считает как настоящий, но в памяти и без лимитов на IP: все тесты идут с одного адреса. */
    private static RateLimiter limiter() {
        return new RateLimiter(null) {
            @Override public void check(String key, int max, java.time.Duration window) {
                if (!key.contains(":ip:") && HITS.merge(key, 1, Integer::sum) > max)
                    throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "rate_limited", "");
            }
            @Override public void reset(String key) { HITS.remove(key); }
        };
    }

    @BeforeAll static void start() {
        ctx = new AnnotationConfigApplicationContext(Config.class);
        jdbc = ctx.getBean(JdbcTemplate.class);
        Flyway.configure().dataSource(ctx.getBean(DataSource.class)).schemas(SCHEMA).load().migrate();
        auth = ctx.getBean(AuthService.class);
        pending = ctx.getBean(PendingAccounts.class);
    }

    @AfterAll static void stop() {
        if (jdbc != null) jdbc.execute("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
        if (ctx != null) ctx.close();
    }

    @BeforeEach void clean() {
        jdbc.update("DELETE FROM payment_orders");
        jdbc.update("DELETE FROM orbit_transactions");
        jdbc.update("DELETE FROM accounts");
        CODES.clear(); SENT_TO.clear(); HITS.clear();
    }

    private static void register(String email, String password, String nick) { auth.register(new RegisterRequest(email, password, nick), "ip"); }
    private static String code(String email) { return CODES.get(email.toLowerCase()); }
    private static void verify(String email, String code, String password) { auth.verify(new VerifyRequest(email, code, password), "ip"); }
    private static void login(String email, String password) { auth.login(new LoginRequest(email, password), "10.0.0.1", "test"); }
    private static void fails(String expected, org.junit.jupiter.api.function.Executable e) {
        assertEquals(expected, assertThrows(ApiException.class, e).code());
    }
    private static int count(String nick) {
        return jdbc.queryForObject("SELECT count(*) FROM accounts WHERE lower(nickname)=lower(?)", Integer.class, nick);
    }
    private static void age(String nick, int hours) {
        jdbc.update("UPDATE accounts SET created_at=now()-make_interval(hours => ?) WHERE nickname=?", hours, nick);
        jdbc.update("UPDATE email_verification_codes SET expires_at=now()-interval '1 minute' WHERE account_id=(SELECT id FROM accounts WHERE nickname=?)", nick);
    }

    // ---------- захват ----------
    @Test void attackerFirst() {
        register(MAIL, EVIL, "Evil");
        String old = code(MAIL);
        register("Victim@Example.com", GOOD, "Victim");
        if (!old.equals(code(MAIL))) fails("invalid_code", () -> verify(MAIL, old, GOOD));
        verify(MAIL, code(MAIL), GOOD);
        fails("bad_credentials", () -> login(MAIL, EVIL));
        login(MAIL, GOOD);
        assertEquals(0, count("Evil"));
        fails("already_exists", () -> register(MAIL, EVIL, "Evil"));
        login(MAIL, GOOD);
    }

    @Test void attackerAgainAfterVictim() {
        register(MAIL, GOOD, "Victim");
        register(MAIL, EVIL, "Evil");
        fails("invalid_code", () -> verify(MAIL, code(MAIL), GOOD));   // свежий код, но пароль в заявке чужой
        fails("email_not_verified", () -> login(MAIL, EVIL));
        register(MAIL, GOOD, "Victim");
        verify(MAIL, code(MAIL), GOOD);
        fails("bad_credentials", () -> login(MAIL, EVIL));
        login(MAIL, GOOD);
    }

    @Test void resendDoesNotHelpAttacker() {
        register(MAIL, EVIL, "Evil");
        auth.resend(MAIL, "ip");
        fails("invalid_code", () -> verify(MAIL, code(MAIL), GOOD));
        fails("email_not_verified", () -> login(MAIL, EVIL));
    }

    @Test void wrongPasswordSpendsAttempts() {
        register(MAIL, GOOD, "Victim");
        String wrong = code(MAIL).equals("000000") ? "000001" : "000000";
        for (int i = 0; i < 3; i++) fails("invalid_code", () -> verify(MAIL, code(MAIL), EVIL));
        for (int i = 0; i < 2; i++) fails("invalid_code", () -> verify(MAIL, wrong, GOOD));
        fails("invalid_code", () -> verify(MAIL, code(MAIL), GOOD));
        auth.resend(MAIL, "ip");
        verify(MAIL, code(MAIL), GOOD);
        assertEquals(100L, jdbc.queryForObject("SELECT orbit_balance FROM accounts WHERE nickname='Victim'", Long.class));
    }

    // ---------- адреса-двойники ----------
    /** Строка, какой её могла сохранить прежняя версия: адрес не нормализован. */
    private static void legacy(String email, String nick, boolean verified) {
        jdbc.update("INSERT INTO accounts (email, nickname, password_hash, email_verified_at) VALUES (?,?,?,CASE WHEN ? THEN now() END)",
                email, nick, new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder(4).encode(GOOD), verified);
    }

    @Test void lookalikeCannotTouchPendingRegistration() {
        register(MAIL, GOOD, "Victim");
        String c = code(MAIL);
        for (String fake : List.of("v\u0130ctim@example.com", "v\u0131ctim@example.com", "vi\u0307ctim@example.com", "\uFF56ictim@example.com")) {
            fails("bad_email", () -> register(fake, EVIL, "Evil"));
            auth.resend(fake, "ip");
            fails("invalid_code", () -> verify(fake, c, GOOD));
        }
        assertEquals(List.of(MAIL), SENT_TO);
        verify(MAIL, c, GOOD);   // код не сменился, попытки не потрачены
        login(MAIL, GOOD);
    }

    /** Двойник, сохранённый прежней версией, тоже не выдаёт себя за обычный адрес. */
    @Test void storedLookalikeIsNotConfirmedThroughOrdinaryAddress() {
        legacy("v\u0130ctim@example.com", "Evil", false);
        Assumptions.assumeTrue(jdbc.queryForObject("SELECT lower('v\u0130ctim')='victim'", Boolean.class), "другая локаль БД");
        auth.resend(MAIL, "ip");
        fails("already_exists", () -> register(MAIL, GOOD, "Victim"));   // мешает уникальный индекс — до очистки
        assertEquals(List.of(), SENT_TO);
        age("Evil", 25);
        pending.purge();
        register(MAIL, GOOD, "Victim");
    }

    @Test void resendUsesStoredAddress() {
        legacy("Victim@Example.com", "Victim", false);
        auth.resend("VICTIM@example.COM", "ip");
        assertEquals(List.of("Victim@Example.com"), SENT_TO);
    }

    @Test void emailLimitCountsAllSpellings() {
        for (String e : List.of("user@example.com", "USER@example.com", "user@EXAMPLE.com", "user@e\u00ADxample.com", "user@\uFF45xample.com"))
            register(e, GOOD, "Victim");
        fails("rate_limited", () -> register("User@Example.com", GOOD, "Victim"));
        register("other@example.com", GOOD, "Other");
    }

    @Test void cyrillicDomainIsOneAddressInAnySpelling() {
        String puny = "user@xn--e1afmkfd.xn--p1ai";
        register("user@Пример.РФ", GOOD, "Cyr");
        assertEquals(List.of(puny), SENT_TO);
        register(puny, GOOD, "Cyr");
        verify("user@пример.рф", code(puny), GOOD);
        assertEquals("user@пример.рф", auth.login(new LoginRequest("user@ПРИМЕР.рф", GOOD), "ip", "t").account().email());
        login(puny, GOOD);
        fails("already_exists", () -> register("user@пример.рф", EVIL, "Evil"));
    }

    @Test void legacyAccountsStillLogInAndKeepTheirAddress() {
        legacy("User@Example.com", "Mixed", true);
        legacy("user@Пример.рф", "Cyr", true);
        legacy("почта@example.com", "CyrLocal", true);
        login("user@example.com", GOOD);
        login("user@пример.рф", GOOD);
        login("почта@example.com", GOOD);
        fails("already_exists", () -> register("user@xn--e1afmkfd.xn--p1ai", EVIL, "Evil"));
        fails("already_exists", () -> register("user@example.com", EVIL, "Evil"));
    }

    @Test void loginLimitCountsLookalikes() {
        legacy("kim@example.com", "Kim", true);
        for (int i = 0; i < 5; i++) fails("bad_credentials", () -> login("kim@example.com", EVIL));
        fails("rate_limited", () -> login("KIM@example.com", EVIL));
        if (jdbc.queryForObject("SELECT lower('\u212Aim')='kim'", Boolean.class))
            fails("rate_limited", () -> login("\u212Aim@example.com", EVIL));
    }

    // ---------- никнеймы и одновременные запросы ----------
    @Test void nicknameConflictKeepsPendingRegistration() {
        register("other@example.com", GOOD, "Taken");
        register(MAIL, GOOD, "Victim");
        fails("already_exists", () -> register(MAIL, EVIL, "tAKEN"));
        verify(MAIL, code(MAIL), GOOD);   // неудачная замена ничего не изменила, прежний код действует
        login(MAIL, GOOD);
    }

    @Test void expiredNicknameIsReusable() {
        register("squatter@example.com", EVIL, "Wanted");
        fails("already_exists", () -> register(MAIL, GOOD, "Wanted"));
        age("Wanted", 25);
        register(MAIL, GOOD, "Wanted");
        verify(MAIL, code(MAIL), GOOD);
        login(MAIL, GOOD);
    }

    @Test void expiredRegistrationCanBeRepeatedByItsOwner() {
        register(MAIL, GOOD, "Victim");
        age("Victim", 25);
        register(MAIL, GOOD, "Victim");
        verify(MAIL, code(MAIL), GOOD);
    }

    /** Одновременно выполняет задачи; возвращает коды ошибок (null — успех). Любая ошибка, кроме ApiException, роняет тест. */
    private static List<String> together(List<Runnable> tasks) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(tasks.size());
        CountDownLatch go = new CountDownLatch(1);
        try {
            List<Future<String>> fs = new ArrayList<>();
            for (Runnable t : tasks) fs.add(pool.submit((Callable<String>) () -> {
                go.await();
                try { t.run(); return null; } catch (ApiException e) { return e.code(); }
            }));
            go.countDown();
            List<String> out = new ArrayList<>();
            for (Future<String> f : fs) out.add(f.get());
            return out;
        } finally { pool.shutdownNow(); }
    }

    @Test void simultaneousSameEmailLeavesOneAccountAndOneCode() throws Exception {
        for (int round = 0; round < 5; round++) {
            clean();
            List<Runnable> t = new ArrayList<>();
            for (int i = 0; i < 4; i++) { int n = i; t.add(() -> register(MAIL, GOOD, "Nick" + n)); }
            for (String e : together(t)) assertNull(e);
            assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM accounts", Integer.class));
            assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM email_verification_codes WHERE consumed_at IS NULL", Integer.class));
        }
    }

    @Test void simultaneousSameNicknameGivesOneWinner() throws Exception {
        for (int round = 0; round < 5; round++) {
            clean();
            List<Runnable> t = new ArrayList<>();
            for (int i = 0; i < 4; i++) { int n = i; t.add(() -> register("u" + n + "@example.com", GOOD, "Same")); }
            List<String> r = together(t);
            assertEquals(1, r.stream().filter(java.util.Objects::isNull).count(), r.toString());
            assertEquals(3, r.stream().filter("already_exists"::equals).count(), r.toString());
        }
    }

    @Test void swappingNicknamesNeverFailsWithServerError() throws Exception {
        for (int round = 0; round < 3; round++) {
            clean();
            register("a@example.com", GOOD, "Aaa");
            register("b@example.com", GOOD, "Bbb");
            for (String e : together(List.of(() -> register("a@example.com", GOOD, "Bbb"), () -> register("b@example.com", GOOD, "Aaa"))))
                assertTrue(e == null || e.equals("already_exists"), e);
            assertEquals(2, jdbc.queryForObject("SELECT count(*) FROM accounts", Integer.class));
        }
    }

    @Test void replacingWhileVerifyingNeverConfirmsAttackersPassword() throws Exception {
        for (int round = 0; round < 8; round++) {
            clean();
            register(MAIL, GOOD, "Victim");
            String c = code(MAIL);
            together(List.of(() -> verify(MAIL, c, GOOD), () -> register(MAIL, EVIL, "Evil")));
            String e = assertThrows(ApiException.class, () -> login(MAIL, EVIL)).code();
            assertTrue(e.equals("bad_credentials") || e.equals("email_not_verified"), e);
        }
    }

    // ---------- очистка ----------
    @Test void purgeRemovesOnlyStalePending() {
        for (String n : List.of("Stale", "Fresh", "LiveCode", "Disabled", "HasOrbit", "HasOrder", "Verified"))
            register(n + "@example.com", GOOD, n);
        verify("Verified@example.com", code("Verified@example.com"), GOOD);
        for (String n : List.of("Stale", "LiveCode", "Disabled", "HasOrbit", "HasOrder", "Verified")) age(n, 24 * 365);
        auth.resend("LiveCode@example.com", "ip");
        jdbc.update("UPDATE accounts SET status='disabled' WHERE nickname='Disabled'");
        jdbc.update("INSERT INTO orbit_transactions (account_id, amount, balance_after, kind, idempotency_key) SELECT id, 1, 1, 'admin_grant', 'k1' FROM accounts WHERE nickname='HasOrbit'");
        Long pack = jdbc.queryForObject("INSERT INTO orbit_packages (code, name, orbit_amount, price_minor, currency) VALUES (?, 'p', 1, 1, 'RUB') RETURNING id",
                Long.class, UUID.randomUUID().toString().substring(0, 8));
        jdbc.update("INSERT INTO payment_orders (account_id, package_id, orbit_total, amount_minor, currency) SELECT id, ?, 1, 1, 'RUB' FROM accounts WHERE nickname='HasOrder'", pack);

        // Ничто, кроме отметки о подтверждении, этот аккаунт не защищает: стартовых ORBIT по умолчанию нет.
        legacy("bare@example.com", "BareVerified", true);
        age("BareVerified", 24 * 365);

        assertEquals(1, pending.purge());
        assertEquals(0, count("Stale"));
        for (String n : List.of("BareVerified", "Fresh", "LiveCode", "Disabled", "HasOrbit", "HasOrder", "Verified")) assertEquals(1, count(n), n);
        assertEquals(0, pending.purge());

        fails("already_exists", () -> register("Disabled@example.com", GOOD, "Other"));
        fails("already_exists", () -> register(MAIL, GOOD, "HasOrbit"));
        fails("already_exists", () -> register(MAIL, GOOD, "BareVerified"));
    }

    @Test void purgeSurvivesUnknownForeignKey() {
        register("a@example.com", GOOD, "Blocked");
        register("b@example.com", GOOD, "Stale");
        age("Blocked", 48); age("Stale", 47);
        jdbc.execute("CREATE TABLE future_ref (account_id UUID REFERENCES accounts(id))");
        try {
            jdbc.update("INSERT INTO future_ref SELECT id FROM accounts WHERE nickname='Blocked'");
            assertEquals(1, pending.purge());
            assertEquals(1, count("Blocked"));
            assertEquals(0, count("Stale"));
        } finally { jdbc.execute("DROP TABLE future_ref"); }
    }
}
