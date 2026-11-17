package net.osmic.backend.economy;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;
import net.osmic.backend.common.ApiException;
import net.osmic.backend.common.RateLimiter;
import net.osmic.backend.economy.EconomyDtos.NicknameInfo;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class NicknameService {
    private static final Pattern NICK = Pattern.compile("^[A-Za-z0-9_]{3,16}$");
    private final JdbcTemplate jdbc;
    private final EconomyService economy;
    private final RateLimiter limiter;

    public NicknameService(JdbcTemplate jdbc, EconomyService economy, RateLimiter limiter) {
        this.jdbc = jdbc; this.economy = economy; this.limiter = limiter;
    }

    private long setting(String key, long def) {
        List<String> r = jdbc.query("SELECT value FROM settings WHERE key=?", (rs, i) -> rs.getString(1), key);
        try { return r.isEmpty() ? def : Long.parseLong(r.get(0).trim()); } catch (NumberFormatException e) { return def; }
    }

    public NicknameInfo info(UUID account) {
        long cost = setting("nickname_change_cost", 100);
        int days = (int) setting("nickname_change_cooldown_days", 30);
        List<Instant> last = jdbc.query("SELECT max(changed_at) FROM nickname_history WHERE account_id=?",
                (rs, i) -> rs.getTimestamp(1) == null ? null : rs.getTimestamp(1).toInstant(), account);
        Instant next = null;
        if (!last.isEmpty() && last.get(0) != null && days > 0) {
            Instant candidate = last.get(0).plus(Duration.ofDays(days));
            if (candidate.isAfter(Instant.now())) next = candidate;
        }
        return new NicknameInfo(cost, days, next);
    }

    @Transactional
    public void change(UUID account, String newNick) {
        if (!NICK.matcher(newNick).matches())
            throw new ApiException(HttpStatus.BAD_REQUEST, "invalid_nickname", "Никнейм: 3-16 символов, латиница, цифры, _");
        limiter.check("nickchange:" + account, 5, Duration.ofHours(1));
        economy.lockBalance(account);   // сериализуем повторные нажатия

        String old = jdbc.queryForObject("SELECT nickname FROM accounts WHERE id=?", String.class, account);
        if (newNick.equals(old)) throw new ApiException(HttpStatus.BAD_REQUEST, "same_nickname", "Это ваш текущий никнейм");

        NicknameInfo info = info(account);
        if (info.nextChangeAt() != null)
            throw new ApiException(HttpStatus.FORBIDDEN, "cooldown", "Сменить никнейм можно после " + info.nextChangeAt());

        Integer taken = jdbc.queryForObject("SELECT count(*) FROM accounts WHERE lower(nickname)=lower(?) AND id<>?",
                Integer.class, newNick, account);
        if (taken != null && taken > 0) throw new ApiException(HttpStatus.CONFLICT, "nickname_taken", "Никнейм занят");

        if (info.cost() > 0) economy.debit(account, info.cost(), "nickname_change", "nick:" + UUID.randomUUID());
        try {
            jdbc.update("UPDATE accounts SET nickname=? WHERE id=?", newNick, account);
        } catch (DuplicateKeyException e) {
            throw new ApiException(HttpStatus.CONFLICT, "nickname_taken", "Никнейм занят");  // откат вместе со списанием
        }
        jdbc.update("INSERT INTO nickname_history (account_id, old_nickname, new_nickname, cost) VALUES (?,?,?,?)",
                account, old, newNick, info.cost());
        jdbc.update("INSERT INTO audit_log (actor_account_id, action, target) VALUES (?,?,?)",
                account, "account.nickname_change", old + " -> " + newNick);
    }
}
