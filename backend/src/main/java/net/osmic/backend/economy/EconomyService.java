package net.osmic.backend.economy;

import java.util.List;
import java.util.UUID;
import net.osmic.backend.common.ApiException;
import net.osmic.backend.economy.EconomyDtos.TxDto;
import net.osmic.backend.profile.ProfileDtos.PageDto;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Единственное место, где меняется баланс ORBIT (кроме начального гранта при подтверждении почты).
 * Все операции: внутри транзакции, строка аккаунта блокируется (FOR UPDATE), баланс не уходит в минус
 * (дополнительно CHECK в БД), каждая запись журнала имеет уникальный idempotency_key.
 * Суммы и цены берутся только на сервере — клиенту они не доверяются.
 */
@Service
public class EconomyService {
    private final JdbcTemplate jdbc;

    public EconomyService(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    /** Блокирует строку аккаунта до конца транзакции и возвращает баланс. */
    @Transactional(propagation = Propagation.MANDATORY)
    public long lockBalance(UUID account) {
        List<Long> r = jdbc.query("SELECT orbit_balance FROM accounts WHERE id=? FOR UPDATE", (rs, i) -> rs.getLong(1), account);
        if (r.isEmpty()) throw new ApiException(HttpStatus.NOT_FOUND, "not_found", "Аккаунт не найден");
        return r.get(0);
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public long debit(UUID account, long amount, String kind, String key) {
        if (amount <= 0) throw new IllegalArgumentException("amount must be positive");
        long balance = lockBalance(account);
        if (balance < amount) throw new ApiException(HttpStatus.PAYMENT_REQUIRED, "insufficient_funds", "Недостаточно ORBIT");
        return apply(account, -amount, kind, key);
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public long credit(UUID account, long amount, String kind, String key) {
        if (amount <= 0) throw new IllegalArgumentException("amount must be positive");
        lockBalance(account);
        return apply(account, amount, kind, key);
    }

    private long apply(UUID account, long delta, String kind, String key) {
        try {
            jdbc.update("INSERT INTO orbit_transactions (account_id, amount, balance_after, kind, idempotency_key) "
                    + "VALUES (?, ?, (SELECT orbit_balance FROM accounts WHERE id=?) + ?, ?, ?)",
                    account, delta, account, delta, kind, key);
        } catch (DuplicateKeyException e) {
            throw new ApiException(HttpStatus.CONFLICT, "duplicate_operation", "Операция уже выполнена");
        }
        Long after = jdbc.queryForObject("UPDATE accounts SET orbit_balance=orbit_balance+? WHERE id=? RETURNING orbit_balance",
                Long.class, delta, account);
        return after == null ? 0 : after;
    }

    public PageDto<TxDto> history(UUID account, int page) {
        int size = 20;
        page = Math.max(0, page);
        Long total = jdbc.queryForObject("SELECT count(*) FROM orbit_transactions WHERE account_id=?", Long.class, account);
        List<TxDto> items = jdbc.query("""
                SELECT amount, balance_after, kind, created_at FROM orbit_transactions
                WHERE account_id=? ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?""",
                (rs, i) -> new TxDto(rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getTimestamp(4).toInstant()),
                account, size, (long) page * size);
        return new PageDto<>(items, total == null ? 0 : total, page, size);
    }
}
