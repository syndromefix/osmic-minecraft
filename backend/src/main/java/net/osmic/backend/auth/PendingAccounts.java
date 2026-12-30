package net.osmic.backend.auth;

import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Регистрации с неподтверждённой почтой: удаление брошенных, чтобы они не занимали почту и никнейм.
 * Подтверждённые аккаунты не затрагиваются ни при каких условиях.
 */
@Component
public class PendingAccounts {
    private static final Logger log = LoggerFactory.getLogger(PendingAccounts.class);
    private static final int BATCH = 5000;

    /**
     * Просроченная регистрация. Не удаляем: пока действует высланный код; если аккаунт отключён администратором
     * (иначе блокировку можно обойти повторной регистрацией); если есть операции ORBIT или заказы (FK без CASCADE).
     */
    private static final String EXPIRED = """
            a.email_verified_at IS NULL AND a.status='active' AND a.created_at < now() - make_interval(hours => ?)
            AND NOT EXISTS (SELECT 1 FROM email_verification_codes c
                            WHERE c.account_id=a.id AND c.consumed_at IS NULL AND c.expires_at>now())
            AND NOT EXISTS (SELECT 1 FROM orbit_transactions t WHERE t.account_id=a.id)
            AND NOT EXISTS (SELECT 1 FROM payment_orders o WHERE o.account_id=a.id)
            """;

    private final JdbcTemplate jdbc;
    private final int ttlHours;

    public PendingAccounts(JdbcTemplate jdbc, @Value("${osmic.security.pending-ttl-hours:24}") int ttlHours) {
        if (ttlHours < 1) throw new IllegalStateException("osmic.security.pending-ttl-hours должен быть не меньше 1");
        this.jdbc = jdbc; this.ttlHours = ttlHours;
    }

    /** Освобождает никнейм, если его держит просроченная регистрация (не дожидаясь очистки по расписанию). */
    void releaseNickname(String nickname) {
        jdbc.update("DELETE FROM accounts a WHERE lower(a.nickname)=lower(?) AND " + EXPIRED, nickname, ttlHours);
    }

    @Scheduled(initialDelayString = "${osmic.security.pending-cleanup-initial-delay:PT1M}",
            fixedDelayString = "${osmic.security.pending-cleanup-interval:PT1H}")
    public void scheduledPurge() {
        int n = purge();
        if (n > 0) log.info("Удалено просроченных неподтверждённых регистраций: {}", n);
    }

    /** Каждый аккаунт удаляется отдельно: ошибка на одном не мешает остальным. Возвращает число удалённых. */
    public int purge() {
        List<UUID> ids = jdbc.query("SELECT a.id FROM accounts a WHERE " + EXPIRED + " ORDER BY a.created_at LIMIT " + BATCH,
                (rs, i) -> rs.getObject(1, UUID.class), ttlHours);
        int n = 0;
        for (UUID id : ids) {
            try {
                // Условия проверяются заново; строка, занятая регистрацией или подтверждением, пропускается до следующего раза.
                n += jdbc.update("DELETE FROM accounts WHERE id=(SELECT a.id FROM accounts a WHERE a.id=? AND " + EXPIRED
                        + " FOR UPDATE SKIP LOCKED)", id, ttlHours);
            } catch (DataAccessException e) {
                log.warn("Не удалось удалить неподтверждённую регистрацию {}", id, e);
            }
        }
        return n;
    }

    @Configuration
    @EnableScheduling
    static class Scheduling {}
}
