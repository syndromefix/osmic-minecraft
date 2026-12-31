package net.osmic.backend.auth;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.sql.DataSource;
import net.osmic.backend.common.ApiException;
import net.osmic.backend.common.AuditService;
import net.osmic.backend.common.RateLimiter;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.transaction.annotation.EnableTransactionManagement;

/**
 * Сброс пароля и смена почты по адресу-двойнику — на настоящем PostgreSQL: буквы сводит именно его lower().
 * Запускается, если задан OSMIC_TEST_DB_URL (jdbc:postgresql://…), OSMIC_TEST_DB_USER, OSMIC_TEST_DB_PASSWORD.
 * Работает в собственной временной схеме и удаляет её после себя.
 */
@EnabledIfEnvironmentVariable(named = "OSMIC_TEST_DB_URL", matches = "jdbc:postgresql:.+")
class ResetEmailPostgresTest {
    private static final String SCHEMA = "osmic_test_" + UUID.randomUUID().toString().replace("-", "");
    private static final String VICTIM = "kim.victim@mail.test", OLD = "old-password", NEW = "new-password";
    /** İ и знак кельвина: lower() в PostgreSQL превращает их в обычные i и k. */
    private static final List<String> LOOKALIKES = List.of(
            "kim.v\u0130ctim@mail.test", "\u212Aim.victim@mail.test", "kim.victim@ma\u0130l.test");
    private static final String CYRILLIC = "user@пример.рф", PUNYCODE = "user@xn--e1afmkfd.xn--p1ai";

    private record Sent(String to, String code) {}
    private static final List<Sent> SENT = new CopyOnWriteArrayList<>();
    private static final Map<String, Integer> HITS = new ConcurrentHashMap<>();
    private static AnnotationConfigApplicationContext ctx;
    private static JdbcTemplate jdbc;
    private static SecurityService security;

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
        @Bean SecurityService security(JdbcTemplate j) {
            MailService mail = mock(MailService.class);
            doAnswer(i -> {
                Matcher m = Pattern.compile("\\b\\d{6}\\b").matcher(i.getArgument(2));
                assertTrue(m.find());
                return SENT.add(new Sent(i.getArgument(0), m.group()));
            }).when(mail).send(anyString(), anyString(), anyString());
            return new SecurityService(j, mail, limiter(), new AuditService(j), "p".repeat(32));
        }
    }

    /** Считает как настоящий, но в памяти и без лимитов на IP: все тесты идут с одного адреса. */
    private static RateLimiter limiter() {
        return new RateLimiter(null) {
            @Override public void check(String key, int max, Duration window) {
                if (!key.contains(":ip:") && HITS.merge(key, 1, Integer::sum) > max)
                    throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "rate_limited", "");
            }
        };
    }

    @BeforeAll static void start() {
        ctx = new AnnotationConfigApplicationContext(Config.class);
        jdbc = ctx.getBean(JdbcTemplate.class);
        Flyway.configure().dataSource(ctx.getBean(DataSource.class)).schemas(SCHEMA).load().migrate();
        security = ctx.getBean(SecurityService.class);
    }

    @AfterAll static void stop() {
        if (jdbc != null) jdbc.execute("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
        if (ctx != null) ctx.close();
    }

    @BeforeEach void clean() {
        jdbc.update("DELETE FROM accounts");
        SENT.clear(); HITS.clear();
    }

    private static UUID account(String email, String nick) {
        return jdbc.queryForObject("INSERT INTO accounts (email, nickname, password_hash, email_verified_at) VALUES (?,?,?,now()) RETURNING id",
                UUID.class, email, nick, new BCryptPasswordEncoder(4).encode(OLD));
    }
    private static boolean passwordIs(UUID id, String password) {
        return new BCryptPasswordEncoder().matches(password, jdbc.queryForObject("SELECT password_hash FROM accounts WHERE id=?", String.class, id));
    }
    private static String emailOf(UUID id) { return jdbc.queryForObject("SELECT email FROM accounts WHERE id=?", String.class, id); }
    private static List<String> recipients() { return SENT.stream().map(Sent::to).toList(); }
    private static String lastCode() { return SENT.get(SENT.size() - 1).code(); }
    private static void fails(String expected, org.junit.jupiter.api.function.Executable e) {
        assertEquals(expected, assertThrows(ApiException.class, e).code());
    }
    private static void assumeFolding() {
        Assumptions.assumeTrue(jdbc.queryForObject("SELECT lower('\u0130\u212A')='ik'", Boolean.class), "другая локаль БД");
    }

    // ---------- сброс пароля ----------
    @Test void lookalikeRequestSendsNothing() {
        assumeFolding();
        account(VICTIM, "Victim");
        for (String fake : LOOKALIKES) security.requestReset(fake, "ip");
        assertEquals(List.of(), SENT);
        assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM security_codes", Integer.class));
    }

    @Test void lookalikeCannotUseCodeOrSpendAttempts() {
        assumeFolding();
        UUID id = account(VICTIM, "Victim");
        security.requestReset(VICTIM, "ip");
        for (String fake : LOOKALIKES) {
            fails("invalid_code", () -> security.reset(fake, lastCode(), NEW, "ip"));
            fails("invalid_code", () -> security.reset(fake, "000000", NEW, "ip"));
        }
        assertTrue(passwordIs(id, OLD));
        security.reset(VICTIM, lastCode(), NEW, "ip");
        assertTrue(passwordIs(id, NEW));
    }

    /** Знак кельвина в домене по правилам IDNA — та же буква k. Аккаунт находится, но письмо уходит на сохранённый адрес. */
    @Test void sameDomainInAnotherUnicodeFormMailsStoredAddress() {
        account("user@kmail.test", "User");
        security.requestReset("user@\u212Amail.test", "ip");
        assertEquals(List.of("user@kmail.test"), recipients());
    }

    @Test void codeGoesToStoredSpelling() {
        UUID id = account("Kim.Victim@Mail.test", "Victim");
        security.requestReset("  KIM.victim@mail.TEST ", "ip");
        assertEquals(List.of("Kim.Victim@Mail.test"), recipients());
        String code = lastCode();
        security.reset(" kim.VICTIM@mail.test ", code, NEW, "ip");
        assertTrue(passwordIs(id, NEW));
        fails("invalid_code", () -> security.reset(VICTIM, code, OLD, "ip"));   // код одноразовый
        assertTrue(passwordIs(id, NEW));
    }

    @Test void cyrillicDomainWorksInBothSpellings() {
        for (String stored : List.of("user@Пример.рф", PUNYCODE)) {
            clean();
            UUID id = account(stored, "Cyr");
            security.requestReset(CYRILLIC, "ip");
            security.requestReset(PUNYCODE, "ip");
            assertEquals(List.of(PUNYCODE, PUNYCODE), recipients());   // JavaMail не умеет кириллицу в адресе
            security.reset("user@ПРИМЕР.РФ", lastCode(), NEW, "ip");
            assertTrue(passwordIs(id, NEW));
        }
    }

    @Test void unknownAddressLooksTheSame() {
        account(VICTIM, "Victim");
        for (String e : List.of("nobody@mail.test", LOOKALIKES.get(0), VICTIM)) {
            for (int i = 0; i < 3; i++) security.requestReset(e, "ip");
            fails("rate_limited", () -> security.requestReset(e, "ip"));
        }
        assertEquals(List.of(VICTIM, VICTIM, VICTIM), recipients());
        fails("invalid_code", () -> security.reset("nobody@mail.test", "000000", NEW, "ip"));
    }

    @Test void limitCountsAllSpellingsTogether() {
        account(VICTIM, "Victim");
        account(PUNYCODE, "Cyr");
        for (String e : List.of(VICTIM, " KIM.Victim@mail.test", "kim.victim@MAIL.test ")) security.requestReset(e, "ip");
        fails("rate_limited", () -> security.requestReset("Kim.Victim@Mail.Test", "ip"));
        for (String e : List.of(CYRILLIC, PUNYCODE, "USER@Пример.рф")) security.requestReset(e, "ip");
        fails("rate_limited", () -> security.requestReset(CYRILLIC, "ip"));
        for (String e : LOOKALIKES) security.requestReset(e, "ip");   // двойники ничего не отправляют
        assertEquals(6, SENT.size());
    }

    // ---------- смена почты ----------
    @Test void emailChangeRefusesLookalike() {
        UUID id = account("owner@mail.test", "Owner");
        for (String fake : LOOKALIKES.subList(0, 2)) fails("bad_email", () -> security.requestEmailChange(id, fake, OLD));
        assertEquals(List.of(), SENT);
    }

    /** Код уходит ровно на тот адрес, который потом сохраняется. */
    @Test void emailChangeSavesTheAddressThatGotTheCode() {
        for (String typed : List.of(" New.Name@Mail.test ", CYRILLIC, "user@\u212Amail.test")) {
            clean();
            UUID id = account("owner@mail.test", "Owner");
            security.requestEmailChange(id, typed, OLD);
            security.confirmEmailChange(id, lastCode());
            assertEquals(List.of(emailOf(id)), recipients());
            assertTrue(emailOf(id).chars().allMatch(c -> c < 0x80), emailOf(id));
        }
    }

    @Test void emailChangeSeesTakenAddressInAnySpelling() {
        UUID id = account("owner@mail.test", "Owner");
        account(VICTIM, "Victim");
        account("user@Пример.рф", "Cyr");
        for (String taken : List.of("KIM.Victim@mail.test", CYRILLIC, PUNYCODE))
            fails("already_exists", () -> security.requestEmailChange(id, taken, OLD));
        assertEquals(List.of(), SENT);
    }

    @Test void emailTakenWhileCodeWasOnTheWay() {
        UUID id = account("owner@mail.test", "Owner");
        security.requestEmailChange(id, CYRILLIC, OLD);
        account("user@Пример.рф", "Cyr");
        fails("already_exists", () -> security.confirmEmailChange(id, lastCode()));
        assertEquals("owner@mail.test", emailOf(id));
    }

    /** Старый аккаунт с кириллицей в имени: письма на такой адрес не доходят, сброса нет, но сменить почту можно. */
    @Test void legacyNonAsciiNameCannotResetButCanChangeEmail() {
        UUID id = account("почта@mail.test", "Legacy");
        security.requestReset("почта@mail.test", "ip");
        assertEquals(List.of(), SENT);
        fails("invalid_code", () -> security.reset("почта@mail.test", "000000", NEW, "ip"));
        security.requestEmailChange(id, "fresh@mail.test", OLD);
        security.confirmEmailChange(id, lastCode());
        assertEquals("fresh@mail.test", emailOf(id));
        security.requestReset("fresh@mail.test", "ip");
        security.reset("fresh@mail.test", lastCode(), NEW, "ip");
        assertTrue(passwordIs(id, NEW));
    }

    /** Код, выданный прежней версией на адрес-двойник, после обновления не действует. */
    @Test void oldCodeForLookalikeIsRefused() {
        UUID id = account("owner@mail.test", "Owner");
        security.requestEmailChange(id, "new@mail.test", OLD);
        jdbc.update("UPDATE security_codes SET new_email=? WHERE account_id=?", LOOKALIKES.get(0), id);
        fails("invalid_code", () -> security.confirmEmailChange(id, lastCode()));
        assertEquals("owner@mail.test", emailOf(id));
    }

    /** Два аккаунта подтверждают один адрес одновременно: второй ждёт первого на уникальном индексе и получает отказ. */
    @Test void sameAddressConfirmedByTwoAccountsAtOnce() throws Exception {
        UUID first = account("first@mail.test", "First"), second = account("second@mail.test", "Second");
        security.requestEmailChange(first, "shared@mail.test", OLD);
        String firstCode = lastCode();
        security.requestEmailChange(second, "shared@mail.test", OLD);
        String secondCode = lastCode();
        var tx = new org.springframework.transaction.support.TransactionTemplate(ctx.getBean(DataSourceTransactionManager.class));
        try (var pool = java.util.concurrent.Executors.newSingleThreadExecutor()) {
            var late = tx.execute(s -> {
                security.confirmEmailChange(first, firstCode);
                var f = pool.submit(() -> security.confirmEmailChange(second, secondCode));
                try { Thread.sleep(700); } catch (InterruptedException e) { throw new IllegalStateException(e); }
                assertFalse(f.isDone(), "второй запрос должен ждать первого");
                return f;
            });
            var e = assertThrows(java.util.concurrent.ExecutionException.class, late::get);
            assertEquals("already_exists", assertInstanceOf(ApiException.class, e.getCause()).code());
        }
        assertEquals("shared@mail.test", emailOf(first));
        assertEquals("second@mail.test", emailOf(second));
        fails("already_exists", () -> security.confirmEmailChange(second, secondCode));
    }
}
