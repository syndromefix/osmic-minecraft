package net.osmic.backend.auth;

import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import net.osmic.backend.common.ApiException;
import net.osmic.backend.common.AuditService;
import net.osmic.backend.common.RateLimiter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.interceptor.TransactionAspectSupport;

/** Сброс пароля по почте, смена пароля и смена почты (с подтверждением кодом на НОВУЮ почту). */
@Service
public class SecurityService {
    private static final SecureRandom RNG = new SecureRandom();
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
        String problem = NewPassword.Rule.problem(p);
        if (problem != null) throw err(HttpStatus.BAD_REQUEST, "bad_password", problem);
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
    private record Resettable(UUID id, String email, String nickname) {}

    /** Аккаунт с этим нормализованным адресом или null. lower() в PostgreSQL находит и двойников, их отсекает точное сравнение. */
    private Resettable findForReset(String normalized) {
        if (normalized == null) return null;
        return jdbc.query("""
                SELECT id, email, nickname FROM accounts
                WHERE lower(email) IN (?, lower(?)) AND email_verified_at IS NOT NULL AND status='active' ORDER BY id""",
                (rs, i) -> new Resettable(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3)),
                normalized, Emails.display(normalized))
                .stream().filter(a -> normalized.equals(Emails.normalize(a.email()))).findFirst().orElse(null);
    }

    /** Сохранённый адрес как есть. Только домен кириллицей из старых записей — в punycode: JavaMail его исказил бы. */
    private static String deliverable(String stored) {
        return stored.chars().allMatch(c -> c < 0x80) ? stored : Emails.normalize(stored);
    }

    @Transactional
    public void requestReset(String email, String ip) {
        limiter.check("reset:ip:" + ip, 10, Duration.ofHours(1));
        String normalized = Emails.normalize(email);
        // Непринимаемый адрес тоже считается, чтобы ответы не отличались; с нормализованным такой ключ не совпадёт.
        limiter.check("reset:email:" + (normalized == null ? email.strip() : normalized), 3, Duration.ofMinutes(15));
        Resettable a = findForReset(normalized);
        // Ответ одинаков независимо от того, есть ли такой аккаунт. Код — только на адрес из базы, не из запроса.
        if (a != null) issue(a.id(), "reset", null, deliverable(a.email()), a.nickname(), "OSMIC: сброс пароля");
    }

    @Transactional(noRollbackFor = ApiException.class)
    public void reset(String email, String code, String newPassword, String ip) {
        limiter.check("resetconfirm:ip:" + ip, 20, Duration.ofMinutes(15));
        checkPassword(newPassword);
        Resettable a = findForReset(Emails.normalize(email));
        if (a == null) throw BAD_CODE;
        UUID acc = a.id();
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
    /** Здесь двойник считается занятым адресом намеренно: сохранить оба не даст уникальный индекс по lower(email). */
    private boolean taken(String normalized, UUID except) {
        return Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM accounts WHERE lower(email) IN (?, lower(?)) AND id IS DISTINCT FROM ?::uuid)",
                Boolean.class, normalized, Emails.display(normalized), except));
    }

    @Transactional
    public void requestEmailChange(UUID acc, String newEmail, String password) {
        limiter.check("emailchange:" + acc, 5, Duration.ofHours(1));
        String email = Emails.normalize(newEmail);   // этот же адрес получит код и будет сохранён
        if (email == null) throw err(HttpStatus.BAD_REQUEST, "bad_email",
                "Некорректный адрес почты: до @ допустимы только латинские буквы, цифры и знаки");
        List<Object[]> a = jdbc.query("SELECT password_hash, nickname FROM accounts WHERE id=?", (rs, i) -> new Object[]{rs.getString(1), rs.getString(2)}, acc);
        if (password == null || !encoder.matches(password, (String) a.get(0)[0])) throw err(HttpStatus.FORBIDDEN, "bad_credentials", "Пароль неверный");
        if (taken(email, null)) throw err(HttpStatus.CONFLICT, "already_exists", "Эта почта уже используется");
        issue(acc, "email", email, email, (String) a.get(0)[1], "OSMIC: подтверждение новой почты");   // код уходит на НОВУЮ почту
    }

    @Transactional(noRollbackFor = ApiException.class)
    public void confirmEmailChange(UUID acc, String code) {
        limiter.check("emailconfirm:" + acc, 20, Duration.ofMinutes(15));
        Object[] row = activeCode(acc, "email");
        if (!checkCode(acc, "email", code, row)) throw BAD_CODE;
        String email = Emails.normalize((String) row[2]);   // код мог быть выдан до обновления сервера
        if (email == null) throw BAD_CODE;
        if (taken(email, acc)) throw err(HttpStatus.CONFLICT, "already_exists", "Эта почта уже используется");
        try {
            jdbc.update("UPDATE accounts SET email=? WHERE id=?", email, acc);
        } catch (DuplicateKeyException e) {   // этот же адрес одновременно занял другой аккаунт
            // После ошибки PostgreSQL не даст зафиксировать транзакцию, а ApiException сама её не откатывает (noRollbackFor).
            TransactionAspectSupport.currentTransactionStatus().setRollbackOnly();
            throw err(HttpStatus.CONFLICT, "already_exists", "Эта почта уже используется");
        }
        audit.log(acc, "auth.email_change", null);
    }
}
