package net.osmic.backend.auth;

import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;
import net.osmic.backend.common.ApiException;
import net.osmic.backend.common.AuditService;
import net.osmic.backend.common.RateLimiter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Сброс пароля по почте, смена пароля и смена почты (с подтверждением кодом на НОВУЮ почту). */
@Service
public class SecurityService {
    private static final SecureRandom RNG = new SecureRandom();
    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]{1,64}@[^@\\s]{1,189}\\.[^@\\s]{2,}$");
    private static final int MAX_ATTEMPTS = 5, CODE_MINUTES = 15;

    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder(12);
    private final JdbcTemplate jdbc;
    private final MailService mail;
    private final RateLimiter limiter;
    private final AuditService audit;
    private final String pepper;

    public SecurityService(JdbcTemplate jdbc, MailService mail, RateLimiter limiter, AuditService audit,
                           @Value("${osmic.security.pepper}") String pepper) {
        this.jdbc = jdbc; this.mail = mail; this.limiter = limiter; this.audit = audit; this.pepper = pepper;
    }

    private static ApiException err(HttpStatus s, String code, String msg) { return new ApiException(s, code, msg); }
    private static final ApiException BAD_CODE = new ApiException(HttpStatus.BAD_REQUEST, "invalid_code", "Неверный или просроченный код");

    private static void checkPassword(String p) {
        if (p == null || p.length() < 8 || p.length() > 72) throw err(HttpStatus.BAD_REQUEST, "bad_password", "Пароль: от 8 до 72 символов");
    }

    private String hash(String purpose, UUID account, String code) { return Hashing.hmacHex(pepper, purpose + ":" + account + ":" + code); }

    private void issue(UUID account, String purpose, String newEmail, String sendTo, String nickname, String subject) {
        jdbc.update("UPDATE security_codes SET consumed_at=now() WHERE account_id=? AND purpose=? AND consumed_at IS NULL", account, purpose);
        String code = String.format("%06d", RNG.nextInt(1_000_000));
        jdbc.update("INSERT INTO security_codes (account_id, purpose, code_hash, new_email, expires_at) VALUES (?,?,?,?,?)",
                account, purpose, hash(purpose, account, code), newEmail, Timestamp.from(Instant.now().plus(Duration.ofMinutes(CODE_MINUTES))));
        mail.send(sendTo, subject, "Привет, " + nickname + "!\n\nВаш код: " + code + "\nОн действует " + CODE_MINUTES
                + " минут. Если это были не вы, проигнорируйте письмо и при необходимости смените пароль.");
    }

    /** Возвращает {account_id, id кода, hash, new_email, attempts} последнего действующего кода или null. */
    private Object[] activeCode(UUID account, String purpose) {
        List<Object[]> r = jdbc.query("""
                SELECT id, code_hash, new_email, attempts FROM security_codes
                WHERE account_id=? AND purpose=? AND consumed_at IS NULL AND expires_at>now() ORDER BY created_at DESC LIMIT 1 FOR UPDATE""",
                (rs, i) -> new Object[]{rs.getLong(1), rs.getString(2), rs.getString(3), rs.getInt(4)}, account, purpose);
        return r.isEmpty() ? null : r.get(0);
    }

    private boolean checkCode(UUID account, String purpose, String code, Object[] row) {
        if (row == null || (Integer) row[3] >= MAX_ATTEMPTS) return false;
        if (!Hashing.constantTimeEquals((String) row[1], hash(purpose, account, code))) {
            jdbc.update("UPDATE security_codes SET attempts=attempts+1 WHERE id=?", row[0]);
            return false;
        }
        return jdbc.update("UPDATE security_codes SET consumed_at=now() WHERE id=? AND consumed_at IS NULL", row[0]) == 1;
    }

    // ---------- забыли пароль ----------
    @Transactional
    public void requestReset(String email, String ip) {
        limiter.check("reset:ip:" + ip, 10, Duration.ofHours(1));
        limiter.check("reset:email:" + email.toLowerCase(), 3, Duration.ofMinutes(15));
        List<Object[]> a = jdbc.query("SELECT id, nickname FROM accounts WHERE lower(email)=lower(?) AND email_verified_at IS NOT NULL AND status='active'",
                (rs, i) -> new Object[]{rs.getObject(1, UUID.class), rs.getString(2)}, email.trim());
        // Ответ одинаков независимо от того, есть ли такой аккаунт.
        if (!a.isEmpty()) issue((UUID) a.get(0)[0], "reset", null, email.trim(), (String) a.get(0)[1], "OSMIC: сброс пароля");
    }

    @Transactional(noRollbackFor = ApiException.class)
    public void reset(String email, String code, String newPassword, String ip) {
        limiter.check("resetconfirm:ip:" + ip, 20, Duration.ofMinutes(15));
        checkPassword(newPassword);
        List<UUID> a = jdbc.query("SELECT id FROM accounts WHERE lower(email)=lower(?) AND email_verified_at IS NOT NULL AND status='active'",
                (rs, i) -> rs.getObject(1, UUID.class), email.trim());
        if (a.isEmpty()) throw BAD_CODE;
        UUID acc = a.get(0);
        if (!checkCode(acc, "reset", code, activeCode(acc, "reset"))) throw BAD_CODE;
        jdbc.update("UPDATE accounts SET password_hash=? WHERE id=?", encoder.encode(newPassword), acc);
        jdbc.update("UPDATE sessions SET revoked_at=now() WHERE account_id=? AND revoked_at IS NULL", acc);   // везде нужно войти заново
        audit.log(acc, "auth.password_reset", null);
    }

    // ---------- смена пароля в кабинете ----------
    @Transactional
    public void changePassword(UUID acc, String current, String newPassword, String currentToken) {
        limiter.check("pwchange:" + acc, 5, Duration.ofMinutes(15));
        checkPassword(newPassword);
        String h = jdbc.queryForObject("SELECT password_hash FROM accounts WHERE id=?", String.class, acc);
        if (current == null || !encoder.matches(current, h)) throw err(HttpStatus.FORBIDDEN, "bad_credentials", "Текущий пароль неверный");
        jdbc.update("UPDATE accounts SET password_hash=? WHERE id=?", encoder.encode(newPassword), acc);
        jdbc.update("UPDATE sessions SET revoked_at=now() WHERE account_id=? AND token_hash<>? AND revoked_at IS NULL", acc, Hashing.sha256Hex(currentToken));
        audit.log(acc, "auth.password_change", null);
    }

    // ---------- смена почты ----------
    @Transactional
    public void requestEmailChange(UUID acc, String newEmail, String password) {
        limiter.check("emailchange:" + acc, 5, Duration.ofHours(1));
        String email = newEmail == null ? "" : newEmail.trim();
        if (email.length() > 254 || !EMAIL.matcher(email).matches()) throw err(HttpStatus.BAD_REQUEST, "bad_email", "Некорректный адрес почты");
        List<Object[]> a = jdbc.query("SELECT password_hash, nickname FROM accounts WHERE id=?", (rs, i) -> new Object[]{rs.getString(1), rs.getString(2)}, acc);
        if (password == null || !encoder.matches(password, (String) a.get(0)[0])) throw err(HttpStatus.FORBIDDEN, "bad_credentials", "Пароль неверный");
        Integer taken = jdbc.queryForObject("SELECT count(*) FROM accounts WHERE lower(email)=lower(?)", Integer.class, email);
        if (taken != null && taken > 0) throw err(HttpStatus.CONFLICT, "already_exists", "Эта почта уже используется");
        issue(acc, "email", email, email, (String) a.get(0)[1], "OSMIC: подтверждение новой почты");   // код уходит на НОВУЮ почту
    }

    @Transactional(noRollbackFor = ApiException.class)
    public void confirmEmailChange(UUID acc, String code) {
        limiter.check("emailconfirm:" + acc, 20, Duration.ofMinutes(15));
        Object[] row = activeCode(acc, "email");
        if (!checkCode(acc, "email", code, row)) throw BAD_CODE;
        String email = (String) row[2];
        Integer taken = jdbc.queryForObject("SELECT count(*) FROM accounts WHERE lower(email)=lower(?) AND id<>?", Integer.class, email, acc);
        if (taken != null && taken > 0) throw err(HttpStatus.CONFLICT, "already_exists", "Эта почта уже используется");
        jdbc.update("UPDATE accounts SET email=? WHERE id=?", email, acc);
        audit.log(acc, "auth.email_change", null);
    }
}
