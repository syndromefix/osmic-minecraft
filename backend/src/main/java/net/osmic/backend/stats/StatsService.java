package net.osmic.backend.stats;

import java.sql.Array;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import java.util.regex.Pattern;
import net.osmic.backend.activity.ActivityService;
import net.osmic.backend.common.ApiException;
import net.osmic.backend.profile.ProfileDtos.PageDto;
import net.osmic.backend.stats.StatsDtos.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class StatsService {
    public static final Set<String> MODES = Set.of("bedwars", "skywars", "murdermystery", "anarchy", "vanilla");
    private static final Pattern EXTRA_KEY = Pattern.compile("^[a-z0-9_]{1,32}$");
    private final JdbcTemplate jdbc;
    private final ActivityService activity;
    private final AchievementService achievements;

    public StatsService(JdbcTemplate jdbc, ActivityService activity, AchievementService achievements) {
        this.jdbc = jdbc; this.activity = activity; this.achievements = achievements;
    }

    private static ApiException bad(String m) { return new ApiException(HttpStatus.BAD_REQUEST, "bad_request", m); }

    private static void checkMode(String mode) { if (!MODES.contains(mode)) throw bad("Неизвестный режим: " + mode); }

    private static String extraJson(Map<String, Long> extra) {
        if (extra == null || extra.isEmpty()) return "{}";
        if (extra.size() > 16) throw bad("Слишком много полей extra (максимум 16)");
        StringBuilder sb = new StringBuilder("{");
        boolean first = true;
        for (Map.Entry<String, Long> e : extra.entrySet()) {
            if (!EXTRA_KEY.matcher(e.getKey()).matches()) throw bad("Некорректный ключ extra: " + e.getKey());
            long v = e.getValue() == null ? 0 : e.getValue();
            if (v < 0 || v > 1_000_000_000L) throw bad("Некорректное значение extra");
            if (!first) sb.append(',');
            sb.append('"').append(e.getKey()).append("\":").append(v);
            first = false;
        }
        return sb.append('}').toString();
    }

    private UUID accountByNick(String nick) {
        List<UUID> l = jdbc.query("SELECT id FROM accounts WHERE lower(nickname)=lower(?) AND email_verified_at IS NOT NULL",
                (rs, i) -> rs.getObject(1, UUID.class), nick);
        return l.isEmpty() ? null : l.get(0);
    }

    // ---------- приём данных от игровых серверов ----------
    @Transactional
    public IngestResult ingestMatch(MatchSubmit m) {
        checkMode(m.mode());
        Set<String> results = Set.of("win", "loss", "draw");
        for (PlayerResult p : m.players()) if (!results.contains(p.result())) throw bad("result: win, loss или draw");
        Instant finished = m.finishedAt() == null ? Instant.now() : m.finishedAt();
        List<Long> ids = jdbc.query("""
                INSERT INTO matches (external_id, mode, submode, duration_seconds, finished_at) VALUES (?,?,?,?,?)
                ON CONFLICT (external_id) DO NOTHING RETURNING id""",
                (rs, i) -> rs.getLong(1), m.externalId(), m.mode(), m.submode(), m.durationSeconds(), Timestamp.from(finished));
        if (ids.isEmpty()) return new IngestResult(true, 0, List.of());   // повторная отправка того же матча
        long matchId = ids.get(0);

        List<String> unknown = new ArrayList<>();
        List<UUID> recorded = new ArrayList<>();
        for (PlayerResult p : m.players()) {
            UUID acc = accountByNick(p.nickname());
            if (acc == null) { unknown.add(p.nickname()); continue; }
            int n = jdbc.update("INSERT INTO match_players (match_id, account_id, result, kills, deaths, place) VALUES (?,?,?,?,?,?) ON CONFLICT DO NOTHING",
                    matchId, acc, p.result(), p.kills(), p.deaths(), p.place());
            if (n == 0) continue;
            jdbc.update("""
                    INSERT INTO stat_events (account_id, mode, games, wins, losses, kills, deaths, playtime_seconds, extra, source_id)
                    VALUES (?,?,1,?,?,?,?,?,?::jsonb,?) ON CONFLICT (source_id) DO NOTHING""",
                    acc, m.mode(), "win".equals(p.result()) ? 1 : 0, "loss".equals(p.result()) ? 1 : 0, p.kills(), p.deaths(),
                    m.durationSeconds(), extraJson(p.extra()), "match:" + m.externalId() + ":" + acc);
            if ("win".equals(p.result())) activity.log(acc, "win", "Победа в режиме " + m.mode());
            recorded.add(acc);
        }
        for (UUID acc : recorded) achievements.evaluate(acc);
        return new IngestResult(false, recorded.size(), unknown);
    }

    @Transactional
    public IngestResult ingestPlaytime(PlaytimeSubmit s) {
        checkMode(s.mode());
        List<String> unknown = new ArrayList<>();
        List<UUID> recorded = new ArrayList<>();
        for (PlaytimeEntry e : s.entries()) {
            UUID acc = accountByNick(e.nickname());
            if (acc == null) { unknown.add(e.nickname()); continue; }
            int n = jdbc.update("""
                    INSERT INTO stat_events (account_id, mode, kills, deaths, playtime_seconds, extra, source_id)
                    VALUES (?,?,?,?,?,?::jsonb,?) ON CONFLICT (source_id) DO NOTHING""",
                    acc, s.mode(), e.kills(), e.deaths(), e.seconds(), extraJson(e.extra()), "playtime:" + s.batchId() + ":" + acc);
            if (n > 0) recorded.add(acc);
        }
        for (UUID acc : recorded) achievements.evaluate(acc);
        return new IngestResult(recorded.isEmpty() && unknown.isEmpty(), recorded.size(), unknown);
    }

    // ---------- профиль ----------
    public StatsResponse stats(UUID account) {
        Map<String, ModeStatDto> modes = new LinkedHashMap<>();
        Map<String, Map<String, Long>> extras = new HashMap<>();
        jdbc.query("""
                SELECT e.mode, kv.key, SUM(kv.value::numeric)::bigint FROM stat_events e, jsonb_each_text(e.extra) kv
                WHERE e.account_id=? GROUP BY e.mode, kv.key""",
                rs -> { extras.computeIfAbsent(rs.getString(1), k -> new TreeMap<>()).put(rs.getString(2), rs.getLong(3)); }, account);
        jdbc.query("""
                SELECT mode, SUM(games), SUM(wins), SUM(losses), SUM(kills), SUM(deaths), SUM(playtime_seconds)
                FROM stat_events WHERE account_id=? GROUP BY mode ORDER BY mode""",
                rs -> {
                    long kills = rs.getLong(5), deaths = rs.getLong(6);
                    double kd = deaths == 0 ? kills : Math.round(kills * 100.0 / deaths) / 100.0;
                    String mode = rs.getString(1);
                    modes.put(mode, new ModeStatDto(mode, rs.getLong(2), rs.getLong(3), rs.getLong(4), kills, deaths, kd,
                            rs.getLong(7), extras.getOrDefault(mode, Map.of())));
                }, account);
        Map<LocalDate, Integer> perDay = new HashMap<>();
        jdbc.query("""
                SELECT (m.finished_at AT TIME ZONE 'UTC')::date AS d, count(*) FROM match_players mp JOIN matches m ON m.id=mp.match_id
                WHERE mp.account_id=? AND m.finished_at >= now() - interval '14 days' GROUP BY d""",
                rs -> { perDay.put(rs.getDate(1).toLocalDate(), rs.getInt(2)); }, account);
        List<DayDto> days = new ArrayList<>();
        LocalDate today = LocalDate.now(java.time.ZoneOffset.UTC);
        for (int i = 13; i >= 0; i--) { LocalDate d = today.minusDays(i); days.add(new DayDto(d.toString(), perDay.getOrDefault(d, 0))); }
        return new StatsResponse(new ArrayList<>(modes.values()), days);
    }

    public PageDto<MatchDto> matches(UUID account, String mode, String result, int page) {
        int size = 15;
        page = Math.max(0, page);
        String m = mode == null ? "" : mode, r = result == null ? "" : result;
        Long total = jdbc.queryForObject("""
                SELECT count(*) FROM match_players mp JOIN matches x ON x.id=mp.match_id
                WHERE mp.account_id=? AND (?='' OR x.mode=?) AND (?='' OR mp.result=?)""", Long.class, account, m, m, r, r);
        List<MatchDto> items = jdbc.query("""
                SELECT x.mode, x.submode, mp.result, x.finished_at, x.duration_seconds, mp.kills, mp.deaths, mp.place,
                       (SELECT array_agg(a2.nickname) FROM (SELECT mp2.account_id FROM match_players mp2 WHERE mp2.match_id=x.id LIMIT 16) q
                          JOIN accounts a2 ON a2.id=q.account_id) AS players
                FROM match_players mp JOIN matches x ON x.id=mp.match_id
                WHERE mp.account_id=? AND (?='' OR x.mode=?) AND (?='' OR mp.result=?)
                ORDER BY x.finished_at DESC LIMIT ? OFFSET ?""",
                (rs, i) -> {
                    int place = rs.getInt(8);
                    Integer pl = rs.wasNull() ? null : place;
                    Array arr = rs.getArray(9);
                    List<String> names = arr == null ? List.of() : Arrays.asList((String[]) arr.getArray());
                    return new MatchDto(rs.getString(1), rs.getString(2), rs.getString(3), rs.getTimestamp(4).toInstant(),
                            rs.getInt(5), rs.getInt(6), rs.getInt(7), pl, names);
                }, account, m, m, r, r, size, (long) page * size);
        return new PageDto<>(items, total == null ? 0 : total, page, size);
    }

    public PageDto<ActivityDto> activityFeed(UUID account, int page) {
        int size = 25;
        page = Math.max(0, page);
        Long total = jdbc.queryForObject("SELECT count(*) FROM activity_log WHERE account_id=?", Long.class, account);
        List<ActivityDto> items = jdbc.query("SELECT type, text, created_at FROM activity_log WHERE account_id=? ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?",
                (rs, i) -> new ActivityDto(rs.getString(1), rs.getString(2), rs.getTimestamp(3).toInstant()), account, size, (long) page * size);
        return new PageDto<>(items, total == null ? 0 : total, page, size);
    }

    /** Настройка приватности (колонки только из белого списка). */
    public boolean visible(UUID viewer, UUID target, String column) {
        if (viewer != null && viewer.equals(target)) return true;
        if (!Set.of("stats_public", "show_activity").contains(column)) throw new IllegalArgumentException(column);
        return Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT COALESCE((SELECT " + column + " FROM account_settings WHERE account_id=?), true)", Boolean.class, target));
    }

    // ---------- лидерборды ----------
    private static String metricColumn(String metric) {
        return switch (metric == null ? "wins" : metric) {
            case "wins" -> "wins";
            case "kills" -> "kills";
            case "games" -> "games";
            case "playtime" -> "playtime_seconds";
            default -> throw bad("metric: wins, kills, games или playtime");
        };
    }

    /** Условия периода: возвращает [sql-фрагмент, параметры] или null, если период недоступен (нет активного сезона). */
    private Object[] periodClause(String alias, String period) {
        String p = period == null ? "all" : period;
        switch (p) {
            case "all": return new Object[]{"", new Object[0]};
            case "month": return new Object[]{" AND " + alias + ".created_at >= ?", new Object[]{Timestamp.from(Instant.now().minus(Duration.ofDays(30)))}};
            case "week": return new Object[]{" AND " + alias + ".created_at >= ?", new Object[]{Timestamp.from(Instant.now().minus(Duration.ofDays(7)))}};
            case "season": {
                List<Timestamp[]> s = jdbc.query("SELECT starts_at, ends_at FROM seasons WHERE starts_at <= now() AND ends_at > now() ORDER BY starts_at DESC LIMIT 1",
                        (rs, i) -> new Timestamp[]{rs.getTimestamp(1), rs.getTimestamp(2)});
                if (s.isEmpty()) return null;
                return new Object[]{" AND " + alias + ".created_at >= ? AND " + alias + ".created_at < ?", new Object[]{s.get(0)[0], s.get(0)[1]}};
            }
            default: throw bad("period: all, month, week или season");
        }
    }

    public PageDto<LeaderRow> leaderboard(String category, String metric, String period, String query, int page) {
        int size = 25;
        page = Math.max(0, page);
        String col = metricColumn(metric);
        Object[] pc = periodClause("e", period);
        if (pc == null) return new PageDto<>(List.of(), 0, page, size);
        List<Object> args = new ArrayList<>();
        StringBuilder where = new StringBuilder(" WHERE 1=1");
        if (category != null && !category.isBlank() && !"overall".equals(category)) {
            checkMode(category);
            where.append(" AND e.mode=?");
            args.add(category);
        }
        where.append((String) pc[0]);
        args.addAll(Arrays.asList((Object[]) pc[1]));
        String q = query == null ? "" : query.trim();
        String like = "%" + q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
        String cte = "WITH agg AS (SELECT e.account_id, SUM(e." + col + ") AS value FROM stat_events e" + where
                + " GROUP BY e.account_id HAVING SUM(e." + col + ") > 0), ranked AS ("
                + "SELECT a.nickname, r.nick_color, s.version AS skin_version, agg.value, RANK() OVER (ORDER BY agg.value DESC) AS pos "
                + "FROM agg JOIN accounts a ON a.id=agg.account_id JOIN account_ranks r ON r.account_id=a.id LEFT JOIN skins s ON s.account_id=a.id "
                + "WHERE a.status='active') ";
        String filter = " WHERE (?='' OR nickname ILIKE ? ESCAPE '\\')";
        List<Object> countArgs = new ArrayList<>(args); countArgs.add(q); countArgs.add(like);
        Long total = jdbc.queryForObject(cte + "SELECT count(*) FROM ranked" + filter, Long.class, countArgs.toArray());
        List<Object> pageArgs = new ArrayList<>(countArgs); pageArgs.add(size); pageArgs.add((long) page * size);
        List<LeaderRow> items = jdbc.query(cte + "SELECT pos, nickname, nick_color, skin_version, value FROM ranked" + filter
                        + " ORDER BY pos, lower(nickname) LIMIT ? OFFSET ?",
                (rs, i) -> {
                    int sv = rs.getInt(4);
                    Integer skin = rs.wasNull() ? null : sv;
                    return new LeaderRow(rs.getInt(1), rs.getString(2), rs.getString(3), skin, rs.getLong(5));
                }, pageArgs.toArray());
        return new PageDto<>(items, total == null ? 0 : total, page, size);
    }

    public PageDto<GuildLeaderRow> guildLeaderboard(String category, String metric, String period, int page) {
        int size = 25;
        page = Math.max(0, page);
        String col = metricColumn(metric);
        Object[] pc = periodClause("e", period);
        if (pc == null) return new PageDto<>(List.of(), 0, page, size);
        List<Object> args = new ArrayList<>();
        StringBuilder on = new StringBuilder();
        if (category != null && !category.isBlank() && !"overall".equals(category)) { checkMode(category); on.append(" AND e.mode=?"); args.add(category); }
        on.append((String) pc[0]);
        args.addAll(Arrays.asList((Object[]) pc[1]));
        String inner = "SELECT g.name, g.color, g.emblem, g.level, (SELECT count(*) FROM guild_members g2 WHERE g2.guild_id=g.id) AS members, "
                + "COALESCE(SUM(e." + col + "),0) AS v, CASE WHEN g.avatar_data IS NULL THEN NULL ELSE g.avatar_version END AS av FROM guilds g JOIN guild_members gm ON gm.guild_id=g.id "
                + "LEFT JOIN stat_events e ON e.account_id=gm.account_id" + on + " GROUP BY g.id";
        Long total = jdbc.queryForObject("SELECT count(*) FROM guilds", Long.class);
        List<Object> pageArgs = new ArrayList<>(args); pageArgs.add(size); pageArgs.add((long) page * size);
        List<GuildLeaderRow> items = jdbc.query("SELECT RANK() OVER (ORDER BY v DESC) AS pos, name, color, emblem, level, members, v, av FROM (" + inner
                        + ") t ORDER BY pos, lower(name) LIMIT ? OFFSET ?",
                (rs, i) -> {
                    int av = rs.getInt(8);
                    Integer avatar = rs.wasNull() ? null : av;
                    return new GuildLeaderRow(rs.getInt(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getInt(5), rs.getInt(6), rs.getLong(7), avatar);
                },
                pageArgs.toArray());
        return new PageDto<>(items, total == null ? 0 : total, page, size);
    }
}
