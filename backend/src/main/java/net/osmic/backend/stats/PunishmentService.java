package net.osmic.backend.stats;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import net.osmic.backend.admin.PermissionService;
import net.osmic.backend.common.ApiException;
import net.osmic.backend.common.AuditService;
import net.osmic.backend.profile.ProfileDtos.PageDto;
import net.osmic.backend.stats.StatsDtos.PunishmentDto;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PunishmentService {
    static final String STATUS_SQL = "CASE WHEN p.revoked_at IS NOT NULL THEN 'revoked' WHEN p.expires_at IS NOT NULL AND p.expires_at <= now() THEN 'expired' ELSE 'active' END";
    private static final Set<String> TYPES = Set.of("ban", "mute", "kick", "warn");
    private static final Pattern NICK = Pattern.compile("^[A-Za-z0-9_]{3,16}$");
    static final String DISABLED_REASON = "Аккаунт отключён администрацией";
    private static final String DTO_SQL = "SELECT p.type, p.reason, p.scope, i.nickname, p.issued_at, p.expires_at, " + STATUS_SQL + ", p.bought_out"
            + " FROM punishments p LEFT JOIN accounts i ON i.id=p.issued_by";
    private static final RowMapper<PunishmentDto> DTO_MAPPER = (rs, n) -> new PunishmentDto(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4),
            rs.getTimestamp(5).toInstant(), rs.getTimestamp(6) == null ? null : rs.getTimestamp(6).toInstant(), rs.getString(7), rs.getBoolean(8));

    record Account(UUID id, String status) {}

    private final JdbcTemplate jdbc;
    private final AuditService audit;
    private final PermissionService perms;

    public PunishmentService(JdbcTemplate jdbc, AuditService audit, PermissionService perms) {
        this.jdbc = jdbc; this.audit = audit; this.perms = perms;
    }

    /** Публичный список: служебная заметка (internal_note) не отдаётся. */
    public List<PunishmentDto> publicList(UUID account) {
        return jdbc.query(DTO_SQL + " WHERE p.account_id=? ORDER BY p.issued_at DESC LIMIT 100", DTO_MAPPER, account);
    }

    /**
     * Активные баны и муты для игровых серверов. Отбор целиком в SQL и без LIMIT: иначе действующий бан
     * мог бы скрыться за более новыми записями.
     */
    public List<PunishmentDto> active(UUID account) {
        return jdbc.query(DTO_SQL + " WHERE p.account_id=? AND p.type IN ('ban','mute') AND p.revoked_at IS NULL"
                + " AND (p.expires_at IS NULL OR p.expires_at > now()) ORDER BY p.issued_at DESC", DTO_MAPPER, account);
    }

    /**
     * Проверка при входе на игровой сервер. В отличие от PlayerService.requireId находит и отключённые аккаунты:
     * для них первым в списке идёт бан {@link #DISABLED_REASON}, которого нет в таблице punishments.
     * Поэтому серверу достаточно искать в ответе ban. 404 — только если игрока с таким ником нет
     * (или он не подтвердил почту).
     */
    public List<PunishmentDto> activeForServer(String nickname) {
        if (nickname == null || !NICK.matcher(nickname).matches()) throw playerNotFound();
        List<Account> found = jdbc.query("SELECT id, status FROM accounts WHERE lower(nickname)=lower(?)"
                        + " AND (email_verified_at IS NOT NULL OR status<>'active')",
                (rs, n) -> new Account(rs.getObject(1, UUID.class), rs.getString(2)), nickname);
        if (found.isEmpty()) throw playerNotFound();
        Account account = found.get(0);
        List<PunishmentDto> real = active(account.id());
        if ("active".equals(account.status())) return real;
        List<PunishmentDto> all = new ArrayList<>(real.size() + 1);
        // Время отключения в БД не хранится, поэтому issuedAt — момент проверки.
        all.add(new PunishmentDto("ban", DISABLED_REASON, "network", null, Instant.now(), null, "active", false));
        all.addAll(real);
        return all;
    }

    private static ApiException playerNotFound() { return new ApiException(HttpStatus.NOT_FOUND, "not_found", "Игрок не найден"); }

    @Transactional
    public void issue(UUID actor, UUID target, String type, String reason, String scope, Integer durationHours, String note, boolean noBuyout) {
        if (!TYPES.contains(type)) throw new ApiException(HttpStatus.BAD_REQUEST, "bad_request", "Тип: ban, mute, kick, warn");
        if (reason == null || reason.isBlank() || reason.length() > 300) throw new ApiException(HttpStatus.BAD_REQUEST, "bad_request", "Укажите причину (до 300 символов)");
        if (durationHours != null && durationHours <= 0) throw new ApiException(HttpStatus.BAD_REQUEST, "bad_request", "Срок должен быть положительным");
        if (!actor.equals(target) && perms.isChief(target) && !perms.isChief(actor))
            throw new ApiException(HttpStatus.FORBIDDEN, "forbidden", "Нельзя наказывать Главного Админа");
        Instant expires = switch (type) {
            case "kick", "warn" -> Instant.now();
            default -> durationHours == null ? null : Instant.now().plus(durationHours, ChronoUnit.HOURS);
        };
        jdbc.update("INSERT INTO punishments (account_id, type, reason, scope, issued_by, expires_at, internal_note, no_buyout) VALUES (?,?,?,?,?,?,?,?)",
                target, type, reason.trim(), scope == null || scope.isBlank() ? "network" : scope, actor,
                expires == null ? null : Timestamp.from(expires), note, noBuyout);
        audit.log(actor, "punish." + type, jdbc.queryForObject("SELECT nickname FROM accounts WHERE id=?", String.class, target), null);
    }

    @Transactional
    public void revoke(UUID actor, long id) {
        int n = jdbc.update("UPDATE punishments SET revoked_at=now(), revoked_by=? WHERE id=? AND revoked_at IS NULL", actor, id);
        if (n == 0) throw new ApiException(HttpStatus.NOT_FOUND, "not_found", "Наказание не найдено или уже снято");
        audit.log(actor, "punish.revoke", "#" + id);
    }

    public record AdminPunishment(long id, String nickname, String type, String reason, String scope, String issuedBy,
                                  Instant issuedAt, Instant expiresAt, String status, String note, boolean noBuyout, boolean boughtOut) {}

    public PageDto<AdminPunishment> adminList(String query, int page) {
        int size = 25;
        page = Math.max(0, page);
        String q = query == null ? "" : query.trim();
        String like = "%" + q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
        Long total = jdbc.queryForObject("SELECT count(*) FROM punishments p JOIN accounts a ON a.id=p.account_id WHERE (?='' OR a.nickname ILIKE ? ESCAPE '\\')",
                Long.class, q, like);
        List<AdminPunishment> items = jdbc.query("SELECT p.id, a.nickname, p.type, p.reason, p.scope, i.nickname, p.issued_at, p.expires_at, "
                        + STATUS_SQL + ", p.internal_note, p.no_buyout, p.bought_out FROM punishments p JOIN accounts a ON a.id=p.account_id LEFT JOIN accounts i ON i.id=p.issued_by "
                        + "WHERE (?='' OR a.nickname ILIKE ? ESCAPE '\\') ORDER BY p.issued_at DESC LIMIT ? OFFSET ?",
                (rs, n) -> new AdminPunishment(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5), rs.getString(6),
                        rs.getTimestamp(7).toInstant(), rs.getTimestamp(8) == null ? null : rs.getTimestamp(8).toInstant(), rs.getString(9), rs.getString(10),
                        rs.getBoolean(11), rs.getBoolean(12)),
                q, like, size, (long) page * size);
        return new PageDto<>(items, total == null ? 0 : total, page, size);
    }
}
