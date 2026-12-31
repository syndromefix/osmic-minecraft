package net.osmic.backend.guild;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import net.osmic.backend.activity.ActivityService;
import net.osmic.backend.common.ApiException;
import net.osmic.backend.common.RateLimiter;
import net.osmic.backend.guild.GuildDtos.*;
import net.osmic.backend.media.ImageMetadata;
import net.osmic.backend.media.ImageSupport;
import net.osmic.backend.notify.NotificationService;
import net.osmic.backend.profile.Briefs;
import net.osmic.backend.profile.ProfileDtos.PageDto;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class GuildService {
    private static final Pattern NAME = Pattern.compile("^[\\p{L}\\p{N}_ ]{3,24}$");
    private static final Pattern TAG = Pattern.compile("^[A-Za-z0-9]{2,5}$");
    private static final Set<String> RESERVED = Set.of("mine", "invites");
    private static final int MAX_MEMBERS = 50;
    private static final String BRIEF_INNER = "SELECT g.name, g.tag, g.color, g.emblem, g.level, "
            + "(SELECT count(*) FROM guild_members m WHERE m.guild_id=g.id) AS members, "
            + "COALESCE((SELECT sum(e.wins) FROM guild_members m2 JOIN stat_events e ON e.account_id=m2.account_id WHERE m2.guild_id=g.id), 0) AS wins, "
            + "CASE WHEN g.avatar_data IS NULL THEN NULL ELSE g.avatar_version END AS avatar_version, g.created_at FROM guilds g";

    private final JdbcTemplate jdbc;
    private final StringRedisTemplate redis;
    private final RateLimiter limiter;
    private final NotificationService notifications;
    private final ActivityService activity;

    public GuildService(JdbcTemplate jdbc, StringRedisTemplate redis, RateLimiter limiter, NotificationService notifications, ActivityService activity) {
        this.jdbc = jdbc; this.redis = redis; this.limiter = limiter; this.notifications = notifications; this.activity = activity;
    }

    private static ApiException err(HttpStatus s, String code, String msg) { return new ApiException(s, code, msg); }

    private long guildId(String name) {
        List<Long> l = jdbc.query("SELECT id FROM guilds WHERE lower(name)=lower(?)", (rs, i) -> rs.getLong(1), name);
        if (l.isEmpty()) throw err(HttpStatus.NOT_FOUND, "not_found", "Гильдия не найдена");
        return l.get(0);
    }

    private Object[] membership(UUID acc) {
        List<Object[]> l = jdbc.query("SELECT guild_id, role FROM guild_members WHERE account_id=?",
                (rs, i) -> new Object[]{rs.getLong(1), rs.getString(2)}, acc);
        return l.isEmpty() ? null : l.get(0);
    }

    private Object[] requireMine(UUID acc) {
        Object[] m = membership(acc);
        if (m == null) throw err(HttpStatus.FORBIDDEN, "no_guild", "Вы не состоите в гильдии");
        return m;
    }

    private UUID accountByNick(String nick) {
        List<UUID> l = jdbc.query("SELECT id FROM accounts WHERE lower(nickname)=lower(?) AND email_verified_at IS NOT NULL AND status='active'",
                (rs, i) -> rs.getObject(1, UUID.class), nick);
        if (l.isEmpty()) throw err(HttpStatus.NOT_FOUND, "not_found", "Игрок не найден");
        return l.get(0);
    }

    private Totals totals(long guildId) {
        return jdbc.queryForObject("""
                SELECT COALESCE(SUM(e.games),0), COALESCE(SUM(e.wins),0), COALESCE(SUM(e.kills),0)
                FROM guild_members gm LEFT JOIN stat_events e ON e.account_id=gm.account_id WHERE gm.guild_id=?""",
                (rs, i) -> new Totals(rs.getLong(1), rs.getLong(2), rs.getLong(3)), guildId);
    }

    // ---------- чтение ----------
    /** Список с поиском, сортировкой (level, members, wins, new, name) и фильтрами по числу участников и уровню. */
    public PageDto<GuildBrief> list(String query, String sort, String dir, int minMembers, int minLevel, int page, int size) {
        size = Math.max(1, Math.min(size, 50));
        page = Math.max(0, page);
        String col = switch (sort == null ? "level" : sort) {
            case "members" -> "members";
            case "wins" -> "wins";
            case "new" -> "created_at";
            case "name" -> "lower(name)";
            default -> "level";
        };
        boolean asc = "asc".equalsIgnoreCase(dir) || (dir == null && "name".equals(sort));
        String q = query == null ? "" : query.trim();
        String like = "%" + q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
        String where = " WHERE (?='' OR name ILIKE ? ESCAPE '\\') AND members >= ? AND level >= ?";
        Long total = jdbc.queryForObject("SELECT count(*) FROM (" + BRIEF_INNER + ") t" + where, Long.class, q, like, Math.max(0, minMembers), Math.max(0, minLevel));
        List<GuildBrief> items = jdbc.query("SELECT name, tag, color, emblem, level, members, wins, avatar_version FROM (" + BRIEF_INNER + ") t" + where
                        + " ORDER BY " + col + (asc ? " ASC" : " DESC") + ", lower(name) LIMIT ? OFFSET ?",
                (rs, i) -> {
                    int av = rs.getInt(8);
                    Integer avatar = rs.wasNull() ? null : av;
                    return new GuildBrief(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getInt(5), rs.getInt(6), rs.getLong(7), avatar);
                }, q, like, Math.max(0, minMembers), Math.max(0, minLevel), size, (long) page * size);
        return new PageDto<>(items, total == null ? 0 : total, page, size);
    }

    public GuildDetail detail(String name, UUID viewer) {
        long id = guildId(name);
        List<MemberDto> members = jdbc.query("SELECT " + Briefs.COLUMNS + ", gm.role FROM guild_members gm JOIN accounts a ON a.id=gm.account_id "
                        + "JOIN account_ranks r ON r.account_id=a.id LEFT JOIN skins s ON s.account_id=a.id WHERE gm.guild_id=? "
                        + "ORDER BY CASE gm.role WHEN 'leader' THEN 0 WHEN 'officer' THEN 1 ELSE 2 END, lower(a.nickname)",
                (rs, i) -> {
                    var b = Briefs.map(rs, redis);
                    return new MemberDto(b.nickname(), b.rank(), b.skinVersion(), rs.getString("role"), b.online());
                }, id);
        GuildViewer gv = null;
        if (viewer != null) {
            Object[] m = membership(viewer);
            Integer inv = jdbc.queryForObject("SELECT count(*) FROM guild_invites WHERE guild_id=? AND account_id=?", Integer.class, id, viewer);
            gv = new GuildViewer(m != null && ((Long) m[0]) == id ? (String) m[1] : null, inv != null && inv > 0);
        }
        GuildViewer fgv = gv;
        return jdbc.queryForObject("""
                SELECT name, tag, color, emblem, description, level, xp, created_at,
                       CASE WHEN avatar_data IS NULL THEN NULL ELSE avatar_version END,
                       CASE WHEN banner_data IS NULL THEN NULL ELSE banner_version END
                FROM guilds WHERE id=?""",
                (rs, i) -> {
                    int av = rs.getInt(9);
                    Integer avatar = rs.wasNull() ? null : av;
                    int bv = rs.getInt(10);
                    Integer banner = rs.wasNull() ? null : bv;
                    return new GuildDetail(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5), rs.getInt(6),
                            rs.getLong(7), rs.getTimestamp(8).toInstant(), avatar, banner, members, totals(id), fgv);
                }, id);
    }

    public PlayerGuild ofPlayer(UUID account) {
        List<PlayerGuild> l = jdbc.query("""
                SELECT g.id, g.name, g.tag, g.color, g.emblem, CASE WHEN g.avatar_data IS NULL THEN NULL ELSE g.avatar_version END,
                       g.level, (SELECT count(*) FROM guild_members m WHERE m.guild_id=g.id), gm.role
                FROM guild_members gm JOIN guilds g ON g.id=gm.guild_id WHERE gm.account_id=?""",
                (rs, i) -> {
                    int av = rs.getInt(6);
                    Integer avatar = rs.wasNull() ? null : av;
                    return new PlayerGuild(rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5), avatar, rs.getInt(7), rs.getInt(8), rs.getString(9),
                            totals(rs.getLong(1)));
                }, account);
        return l.isEmpty() ? null : l.get(0);
    }

    public List<InviteDto> invites(UUID acc) {
        return jdbc.query("SELECT g.name, g.emblem, g.color, i.created_at FROM guild_invites i JOIN guilds g ON g.id=i.guild_id WHERE i.account_id=? ORDER BY i.created_at DESC",
                (rs, i) -> new InviteDto(rs.getString(1), rs.getString(2), rs.getString(3), rs.getTimestamp(4).toInstant()), acc);
    }

    // ---------- картинки гильдии (аватар и баннер): ставит лидер ----------
    private static String kind(String k) {
        if (!"avatar".equals(k) && !"banner".equals(k)) throw err(HttpStatus.BAD_REQUEST, "bad_request", "Тип: avatar или banner");
        return k;
    }

    @Transactional
    public void setImage(UUID acc, String kind, byte[] raw) {
        String k = kind(kind);
        Object[] m = requireMine(acc);
        if (!"leader".equals(m[1])) throw err(HttpStatus.FORBIDDEN, "forbidden", "Менять картинки гильдии может только лидер");
        limiter.check("guildimg:" + acc, 10, Duration.ofHours(1));
        ImageSupport.Detected d = "avatar".equals(k) ? ImageSupport.validate(raw, 512 * 1024, 1024) : ImageSupport.validate(raw, 1024 * 1024, 2400);
        byte[] clean = ImageMetadata.strip(raw, d.type());       // картинка публичная: без координат и прочих метаданных
        jdbc.update("UPDATE guilds SET " + k + "_data=?, " + k + "_type=?, " + k + "_version=" + k + "_version+1 WHERE id=?", clean, d.type(), m[0]);
    }

    @Transactional
    public void clearImage(UUID acc, String kind) {
        String k = kind(kind);
        Object[] m = requireMine(acc);
        if (!"leader".equals(m[1])) throw err(HttpStatus.FORBIDDEN, "forbidden", "Менять картинки гильдии может только лидер");
        jdbc.update("UPDATE guilds SET " + k + "_data=NULL, " + k + "_type=NULL WHERE id=?", m[0]);
    }

    /** {байты, тип, версия} или null. */
    public Object[] image(String name, String kind) {
        String k = kind(kind);
        List<Object[]> r = jdbc.query("SELECT " + k + "_data, " + k + "_type, " + k + "_version FROM guilds WHERE lower(name)=lower(?) AND " + k + "_data IS NOT NULL",
                (rs, i) -> new Object[]{rs.getBytes(1), rs.getString(2), rs.getInt(3)}, name);
        return r.isEmpty() ? null : r.get(0);
    }

    // ---------- действия игроков на сайте (создание гильдии здесь НЕТ: только в игре) ----------
    private static String cleanEmblem(String e) {
        String c = e == null ? "" : e.replaceAll("\\p{Cntrl}", "").trim();
        if (c.isEmpty()) return "🛡️";
        if (c.codePointCount(0, c.length()) > 4) throw err(HttpStatus.BAD_REQUEST, "bad_request", "Эмблема: один-два символа или эмодзи");
        return c;
    }

    private static String cleanDesc(String d) {
        String c = d == null ? "" : d.replaceAll("[\\p{Cntrl}&&[^\\n\\t]]", "").trim();   // переносы строк сохраняем (BBCode)
        if (c.length() > 2000) throw err(HttpStatus.BAD_REQUEST, "bad_request", "Описание до 2000 символов");
        return c;
    }

    @Transactional
    public void update(UUID acc, UpdateRequest r) {
        Object[] m = requireMine(acc);
        if (!"leader".equals(m[1])) throw err(HttpStatus.FORBIDDEN, "forbidden", "Только лидер может менять гильдию");
        jdbc.update("UPDATE guilds SET description=?, emblem=? WHERE id=?", cleanDesc(r.description()), cleanEmblem(r.emblem()), m[0]);
    }

    @Transactional
    public void disband(UUID acc) {
        Object[] m = requireMine(acc);
        if (!"leader".equals(m[1])) throw err(HttpStatus.FORBIDDEN, "forbidden", "Только лидер может распустить гильдию");
        jdbc.update("DELETE FROM guilds WHERE id=?", m[0]);
    }

    @Transactional
    public void leave(UUID acc) {
        Object[] m = requireMine(acc);
        long gid = (Long) m[0];
        Integer count = jdbc.queryForObject("SELECT count(*) FROM guild_members WHERE guild_id=?", Integer.class, gid);
        if ("leader".equals(m[1])) {
            if (count != null && count > 1) throw err(HttpStatus.CONFLICT, "leader_cannot_leave", "Сначала передайте лидерство другому участнику");
            jdbc.update("DELETE FROM guilds WHERE id=?", gid);
            return;
        }
        jdbc.update("DELETE FROM guild_members WHERE account_id=?", acc);
    }

    @Transactional
    public void invite(UUID acc, String nick) {
        Object[] m = requireMine(acc);
        if ("member".equals(m[1])) throw err(HttpStatus.FORBIDDEN, "forbidden", "Приглашать могут лидер и офицеры");
        long gid = (Long) m[0];
        UUID target = accountByNick(nick);
        if (membership(target) != null) throw err(HttpStatus.CONFLICT, "already_in_guild", "Игрок уже состоит в гильдии");
        Integer count = jdbc.queryForObject("SELECT count(*) FROM guild_members WHERE guild_id=?", Integer.class, gid);
        if (count != null && count >= MAX_MEMBERS) throw err(HttpStatus.CONFLICT, "guild_full", "В гильдии максимум " + MAX_MEMBERS + " участников");
        limiter.check("guildinvite:" + acc, 30, Duration.ofHours(1));
        int n = jdbc.update("INSERT INTO guild_invites (guild_id, account_id, invited_by) VALUES (?,?,?) ON CONFLICT DO NOTHING", gid, target, acc);
        if (n == 0) throw err(HttpStatus.CONFLICT, "already_sent", "Приглашение уже отправлено");
        String gname = jdbc.queryForObject("SELECT name FROM guilds WHERE id=?", String.class, gid);
        notifications.notify(target, "guild_invite", "Вас приглашают в гильдию «" + gname + "»",
                "/guilds/" + java.net.URLEncoder.encode(gname, java.nio.charset.StandardCharsets.UTF_8).replace("+", "%20"));
    }

    @Transactional
    public void acceptInvite(UUID acc, String guildName) {
        long gid = guildId(guildName);
        Integer inv = jdbc.queryForObject("SELECT count(*) FROM guild_invites WHERE guild_id=? AND account_id=?", Integer.class, gid, acc);
        if (inv == null || inv == 0) throw err(HttpStatus.NOT_FOUND, "no_invite", "Приглашение не найдено");
        if (membership(acc) != null) throw err(HttpStatus.CONFLICT, "already_in_guild", "Вы уже состоите в гильдии");
        Integer count = jdbc.queryForObject("SELECT count(*) FROM guild_members WHERE guild_id=?", Integer.class, gid);
        if (count != null && count >= MAX_MEMBERS) throw err(HttpStatus.CONFLICT, "guild_full", "Гильдия заполнена");
        jdbc.update("INSERT INTO guild_members (guild_id, account_id) VALUES (?,?)", gid, acc);
        jdbc.update("DELETE FROM guild_invites WHERE account_id=?", acc);
        activity.log(acc, "guild", "Вступление в гильдию " + guildName);
    }

    public void declineInvite(UUID acc, String guildName) {
        jdbc.update("DELETE FROM guild_invites WHERE guild_id=? AND account_id=?", guildId(guildName), acc);
    }

    @Transactional
    public void kick(UUID acc, String nick) {
        Object[] m = requireMine(acc);
        if ("member".equals(m[1])) throw err(HttpStatus.FORBIDDEN, "forbidden", "Недостаточно прав");
        UUID target = accountByNick(nick);
        Object[] tm = membership(target);
        if (tm == null || !tm[0].equals(m[0])) throw err(HttpStatus.NOT_FOUND, "not_found", "Игрок не состоит в вашей гильдии");
        if ("leader".equals(tm[1])) throw err(HttpStatus.FORBIDDEN, "forbidden", "Нельзя исключить лидера");
        if ("officer".equals(m[1]) && !"member".equals(tm[1])) throw err(HttpStatus.FORBIDDEN, "forbidden", "Офицер может исключать только участников");
        jdbc.update("DELETE FROM guild_members WHERE account_id=?", target);
    }

    @Transactional
    public void setRole(UUID acc, String nick, String role) {
        Object[] m = requireMine(acc);
        if (!"leader".equals(m[1])) throw err(HttpStatus.FORBIDDEN, "forbidden", "Только лидер назначает офицеров");
        if (!"officer".equals(role) && !"member".equals(role)) throw err(HttpStatus.BAD_REQUEST, "bad_request", "Роль: officer или member");
        UUID target = accountByNick(nick);
        Object[] tm = membership(target);
        if (tm == null || !tm[0].equals(m[0])) throw err(HttpStatus.NOT_FOUND, "not_found", "Игрок не состоит в вашей гильдии");
        if ("leader".equals(tm[1])) throw err(HttpStatus.BAD_REQUEST, "bad_request", "Роль лидера меняется передачей лидерства");
        jdbc.update("UPDATE guild_members SET role=? WHERE account_id=?", role, target);
    }

    @Transactional
    public void transfer(UUID acc, String nick) {
        Object[] m = requireMine(acc);
        if (!"leader".equals(m[1])) throw err(HttpStatus.FORBIDDEN, "forbidden", "Только лидер может передать лидерство");
        UUID target = accountByNick(nick);
        Object[] tm = membership(target);
        if (tm == null || !tm[0].equals(m[0]) || target.equals(acc)) throw err(HttpStatus.BAD_REQUEST, "bad_request", "Выберите другого участника гильдии");
        jdbc.update("UPDATE guild_members SET role='officer' WHERE account_id=?", acc);
        jdbc.update("UPDATE guild_members SET role='leader' WHERE account_id=?", target);
    }

    // ---------- вызовы от игровых серверов (создание гильдии — только здесь) ----------
    @Transactional
    public void createFromGame(GameCreate r) {
        String name = r.name() == null ? "" : r.name().trim().replaceAll("\\s+", " ");
        if (!NAME.matcher(name).matches() || RESERVED.contains(name.toLowerCase()))
            throw err(HttpStatus.BAD_REQUEST, "bad_request", "Название: 3-24 символа (буквы, цифры, пробел, _)");
        String tag = r.tag() == null || r.tag().isBlank() ? null : r.tag().trim();
        if (tag != null && !TAG.matcher(tag).matches()) throw err(HttpStatus.BAD_REQUEST, "bad_request", "Тег: 2-5 латинских букв или цифр");
        UUID leader = accountByNick(r.leader() == null ? "" : r.leader());
        if (membership(leader) != null) throw err(HttpStatus.CONFLICT, "already_in_guild", "Игрок уже состоит в гильдии");
        Long gid;
        try {
            gid = jdbc.queryForObject("INSERT INTO guilds (name, tag, color, emblem, description) VALUES (?,?,?,?,?) RETURNING id", Long.class,
                    name, tag, GuildColors.normalize(r.color()), cleanEmblem(r.emblem()), cleanDesc(r.description()));
        } catch (DuplicateKeyException e) {
            throw err(HttpStatus.CONFLICT, "already_exists", "Название или тег уже заняты");
        }
        jdbc.update("INSERT INTO guild_members (guild_id, account_id, role) VALUES (?,?, 'leader')", gid, leader);
        activity.log(leader, "guild", "Создана гильдия " + name);
    }

    @Transactional
    public void gameUpdate(String name, GameUpdate r) {
        long id = guildId(name);
        if (r.color() != null) jdbc.update("UPDATE guilds SET color=? WHERE id=?", GuildColors.normalize(r.color()), id);
        if (r.level() != null) {
            if (r.level() < 1 || r.level() > 1000) throw err(HttpStatus.BAD_REQUEST, "bad_request", "Уровень: 1-1000");
            jdbc.update("UPDATE guilds SET level=? WHERE id=?", r.level(), id);
        }
        if (r.xp() != null) {
            if (r.xp() < 0) throw err(HttpStatus.BAD_REQUEST, "bad_request", "Опыт не может быть отрицательным");
            jdbc.update("UPDATE guilds SET xp=? WHERE id=?", r.xp(), id);
        }
        if (r.description() != null) jdbc.update("UPDATE guilds SET description=? WHERE id=?", cleanDesc(r.description()), id);
        if (r.tag() != null) {
            String tag = r.tag().isBlank() ? null : r.tag().trim();
            if (tag != null && !TAG.matcher(tag).matches()) throw err(HttpStatus.BAD_REQUEST, "bad_request", "Тег: 2-5 латинских букв или цифр");
            try { jdbc.update("UPDATE guilds SET tag=? WHERE id=?", tag, id); }
            catch (DuplicateKeyException e) { throw err(HttpStatus.CONFLICT, "already_exists", "Тег уже занят"); }
        }
    }

    @Transactional
    public void gameAddMember(String guildName, GameMember m) {
        long gid = guildId(guildName);
        UUID target = accountByNick(m.nickname() == null ? "" : m.nickname());
        String role = m.role() == null ? "member" : m.role();
        if (!"member".equals(role) && !"officer".equals(role)) throw err(HttpStatus.BAD_REQUEST, "bad_request", "Роль: member или officer");
        if (membership(target) != null) throw err(HttpStatus.CONFLICT, "already_in_guild", "Игрок уже состоит в гильдии");
        Integer count = jdbc.queryForObject("SELECT count(*) FROM guild_members WHERE guild_id=?", Integer.class, gid);
        if (count != null && count >= MAX_MEMBERS) throw err(HttpStatus.CONFLICT, "guild_full", "Гильдия заполнена");
        jdbc.update("INSERT INTO guild_members (guild_id, account_id, role) VALUES (?,?,?)", gid, target, role);
        jdbc.update("DELETE FROM guild_invites WHERE account_id=?", target);
        activity.log(target, "guild", "Вступление в гильдию " + guildName);
    }

    @Transactional
    public void gameRemoveMember(String guildName, String nickname) {
        long gid = guildId(guildName);
        UUID target = accountByNick(nickname);
        Object[] tm = membership(target);
        if (tm == null || !tm[0].equals(gid)) throw err(HttpStatus.NOT_FOUND, "not_found", "Игрок не состоит в этой гильдии");
        if ("leader".equals(tm[1])) throw err(HttpStatus.CONFLICT, "leader_cannot_leave", "Лидера нельзя удалить: передайте лидерство или распустите гильдию");
        jdbc.update("DELETE FROM guild_members WHERE account_id=?", target);
    }

    @Transactional
    public void adminDelete(String name) { jdbc.update("DELETE FROM guilds WHERE id=?", guildId(name)); }
}
