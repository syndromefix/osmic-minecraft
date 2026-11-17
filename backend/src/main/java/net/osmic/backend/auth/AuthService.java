package net.osmic.backend.auth;

import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import net.osmic.backend.auth.Dtos.*;
import net.osmic.backend.common.ApiException;
import net.osmic.backend.common.RateLimiter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {
    private static final SecureRandom RNG = new SecureRandom();
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder(12);
    // Фиктивный хеш выравнивает время ответа, чтобы не выдавать существование email.
    private final String dummyHash = encoder.encode("dummy-password-for-timing");

    private final JdbcTemplate jdbc;
    private final MailService mail;
    private final RateLimiter limiter;
    private final String pepper;
    private final int sessionTtlDays;
    private final int codeTtlMinutes;
    private final int codeMaxAttempts;
    private final long initialOrbit;

    public AuthService(JdbcTemplate jdbc, MailService mail, RateLimiter limiter,
                       @Value("${osmic.security.pepper}") String pepper,
                       @Value("${osmic.security.session-ttl-days}") int sessionTtlDays,
                       @Value("${osmic.security.code-ttl-minutes}") int codeTtlMinutes,
                       @Value("${osmic.security.code-max-attempts}") int codeMaxAttempts,
                       @Value("${osmic.economy.initial-orbit}") long initialOrbit) {
        if (pepper == null || pepper.length() < 32)
            throw new IllegalStateException("OSMIC_PEPPER должен быть не короче 32 символов");
        this.jdbc = jdbc; this.mail = mail; this.limiter = limiter; this.pepper = pepper;
        this.sessionTtlDays = sessionTtlDays; this.codeTtlMinutes = codeTtlMinutes;
        this.codeMaxAttempts = codeMaxAttempts; this.initialOrbit = initialOrbit;
    }

    @Transactional
    public void register(RegisterRequest r, String ip) {
        limiter.check("register:ip:" + ip, 10, Duration.ofHours(1));
        UUID id;
        try {
            id = jdbc.queryForObject(
                    "INSERT INTO accounts (email, nickname, password_hash) VALUES (?,?,?) RETURNING id",
                    UUID.class, r.email().trim(), r.nickname(), encoder.encode(r.password()));
        } catch (DuplicateKeyException e) {
            throw new ApiException(HttpStatus.CONFLICT, "already_exists", "Почта или никнейм уже заняты");
        }
        issueCode(id, r.email().trim(), r.nickname());
        audit(id, "account.register", r.nickname(), ip);
    }

    @Transactional
    public void resend(String email, String ip) {
        limiter.check("resend:" + email.toLowerCase(), 3, Duration.ofMinutes(10));
        List<Object[]> rows = jdbc.query(
                "SELECT id, nickname FROM accounts WHERE lower(email)=lower(?) AND email_verified_at IS NULL",
                (rs, i) -> new Object[]{rs.getObject("id", UUID.class), rs.getString("nickname")}, email.trim());
        if (!rows.isEmpty()) issueCode((UUID) rows.get(0)[0], email.trim(), (String) rows.get(0)[1]);
    }

    private void issueCode(UUID accountId, String email, String nickname) {
        jdbc.update("UPDATE email_verification_codes SET consumed_at=now() WHERE account_id=? AND consumed_at IS NULL", accountId);
        String code = String.format("%06d", RNG.nextInt(1_000_000));
        jdbc.update("INSERT INTO email_verification_codes (account_id, code_hash, expires_at) VALUES (?,?,?)",
                accountId, codeHash(accountId, code), Timestamp.from(Instant.now().plus(Duration.ofMinutes(codeTtlMinutes))));
        mail.sendVerificationCode(email, nickname, code);
    }

    String codeHash(UUID accountId, String code) {
        return Hashing.hmacHex(pepper, accountId + ":" + code);
    }

    @Transactional(noRollbackFor = ApiException.class)
    public void verify(VerifyRequest r, String ip) {
        limiter.check("verify:ip:" + ip, 30, Duration.ofMinutes(15));
        List<Object[]> acc = jdbc.query("SELECT id, email_verified_at FROM accounts WHERE lower(email)=lower(?)",
                (rs, i) -> new Object[]{rs.getObject("id", UUID.class), rs.getTimestamp("email_verified_at")}, r.email().trim());
        ApiException bad = new ApiException(HttpStatus.BAD_REQUEST, "invalid_code", "Неверный или просроченный код");
        if (acc.isEmpty() || acc.get(0)[1] != null) throw bad;
        UUID accountId = (UUID) acc.get(0)[0];

        List<Object[]> rows = jdbc.query("""
                SELECT id, code_hash, attempts FROM email_verification_codes
                WHERE account_id=? AND consumed_at IS NULL AND expires_at>now()
                ORDER BY created_at DESC LIMIT 1 FOR UPDATE""",
                (rs, i) -> new Object[]{rs.getLong("id"), rs.getString("code_hash"), rs.getInt("attempts")}, accountId);
        if (rows.isEmpty()) throw bad;
        long codeId = (Long) rows.get(0)[0];
        int attempts = (Integer) rows.get(0)[2];
        if (attempts >= codeMaxAttempts) throw bad;

        if (!Hashing.constantTimeEquals((String) rows.get(0)[1], codeHash(accountId, r.code()))) {
            jdbc.update("UPDATE email_verification_codes SET attempts=attempts+1 WHERE id=?", codeId);
            throw bad;
        }
        int upd = jdbc.update("UPDATE email_verification_codes SET consumed_at=now() WHERE id=? AND consumed_at IS NULL", codeId);
        if (upd != 1) throw bad;
        jdbc.update("UPDATE accounts SET email_verified_at=now() WHERE id=?", accountId);
        if (initialOrbit > 0) creditOrbit(accountId, initialOrbit, "initial_grant", "initial:" + accountId);
        audit(accountId, "account.email_verified", null, ip);
    }

    private void creditOrbit(UUID accountId, long amount, String kind, String key) {
        Long bal = jdbc.queryForObject("UPDATE accounts SET orbit_balance=orbit_balance+? WHERE id=? RETURNING orbit_balance",
                Long.class, amount, accountId);
        jdbc.update("INSERT INTO orbit_transactions (account_id, amount, balance_after, kind, idempotency_key) VALUES (?,?,?,?,?)",
                accountId, amount, bal, kind, key);
    }

    public LoginResponse login(LoginRequest r, String ip, String userAgent) {
        String key = "login:" + ip + ":" + r.email().toLowerCase();
        limiter.check(key, 5, Duration.ofMinutes(15));
        List<Object[]> rows = jdbc.query("SELECT id, password_hash, email_verified_at, status FROM accounts WHERE lower(email)=lower(?)",
                (rs, i) -> new Object[]{rs.getObject("id", UUID.class), rs.getString("password_hash"),
                        rs.getTimestamp("email_verified_at"), rs.getString("status")}, r.email().trim());
        String hash = rows.isEmpty() ? dummyHash : (String) rows.get(0)[1];
        boolean ok = encoder.matches(r.password(), hash) && !rows.isEmpty();
        if (!ok) throw new ApiException(HttpStatus.UNAUTHORIZED, "bad_credentials", "Неверная почта или пароль");
        Object[] acc = rows.get(0);
        if (acc[2] == null) throw new ApiException(HttpStatus.FORBIDDEN, "email_not_verified", "Подтвердите почту");
        if (!"active".equals(acc[3])) throw new ApiException(HttpStatus.FORBIDDEN, "account_disabled", "Аккаунт недоступен");
        limiter.reset(key);

        UUID id = (UUID) acc[0];
        byte[] raw = new byte[32];
        RNG.nextBytes(raw);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
        Instant exp = Instant.now().plus(Duration.ofDays(sessionTtlDays));
        jdbc.update("INSERT INTO sessions (account_id, token_hash, expires_at, user_agent, ip) VALUES (?,?,?,?,?)",
                id, Hashing.sha256Hex(token), Timestamp.from(exp),
                userAgent == null ? null : userAgent.substring(0, Math.min(255, userAgent.length())), ip);
        audit(id, "auth.login", null, ip);
        return new LoginResponse(token, exp, me(id));
    }

    public UUID resolveSession(String token) {
        String h = Hashing.sha256Hex(token);
        List<UUID> ids = jdbc.query("""
                SELECT s.account_id FROM sessions s JOIN accounts a ON a.id=s.account_id
                WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>now() AND a.status='active'""",
                (rs, i) -> rs.getObject(1, UUID.class), h);
        if (ids.isEmpty()) return null;
        jdbc.update("UPDATE sessions SET last_used_at=now() WHERE token_hash=?", h);
        return ids.get(0);
    }

    public void logout(String token) {
        jdbc.update("UPDATE sessions SET revoked_at=now() WHERE token_hash=? AND revoked_at IS NULL", Hashing.sha256Hex(token));
    }

    public MeResponse me(UUID id) {
        return jdbc.queryForObject("""
                SELECT a.nickname, a.email, r.code, r.display_name, r.kind, r.color_from, r.color_via, r.color_to, r.nick_color,
                       a.orbit_balance, a.email_verified_at, a.created_at, a.status_text, s.version, s.model
                FROM accounts a JOIN account_ranks r ON r.account_id=a.id
                LEFT JOIN skins s ON s.account_id=a.id WHERE a.id=?""",
                (rs, i) -> {
                    int v = rs.getInt(14);
                    Integer skin = rs.wasNull() ? null : v;
                    return new MeResponse(rs.getString(1), rs.getString(2),
                            new RankDto(rs.getString(3), rs.getString(4), rs.getString(5), rs.getString(6),
                                    rs.getString(7), rs.getString(8), rs.getString(9)),
                            rs.getLong(10), rs.getTimestamp(11) != null, rs.getTimestamp(12).toInstant(),
                            rs.getString(13), skin, rs.getString(15));
                }, id);
    }

    private void audit(UUID actor, String action, String target, String ip) {
        jdbc.update("INSERT INTO audit_log (actor_account_id, action, target, ip) VALUES (?,?,?,?)", actor, action, target, ip);
    }
}
