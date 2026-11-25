package net.osmic.backend.profile;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;
import net.osmic.backend.auth.Dtos.RankDto;
import net.osmic.backend.common.ApiException;
import net.osmic.backend.common.RateLimiter;
import net.osmic.backend.profile.ProfileDtos.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Service
public class PlayerService {
    private static final Pattern NICK = Pattern.compile("^[A-Za-z0-9_]{3,16}$");

    private final JdbcTemplate jdbc;
    private final StringRedisTemplate redis;
    private final RateLimiter limiter;
    private final FriendService friends;
    private final SocialService socials;
    private final int minAgeHours;

    public PlayerService(JdbcTemplate jdbc, StringRedisTemplate redis, RateLimiter limiter, FriendService friends, SocialService socials,
                         @Value("${osmic.reactions.min-account-age-hours}") int minAgeHours) {
        this.jdbc = jdbc; this.redis = redis; this.limiter = limiter; this.friends = friends; this.socials = socials; this.minAgeHours = minAgeHours;
    }

    public UUID requireId(String nick) {
        if (nick == null || !NICK.matcher(nick).matches()) throw notFound();
        List<UUID> ids = jdbc.query(
                "SELECT id FROM accounts WHERE lower(nickname)=lower(?) AND email_verified_at IS NOT NULL AND status='active'",
                (rs, i) -> rs.getObject(1, UUID.class), nick);
        if (ids.isEmpty()) throw notFound();
        return ids.get(0);
    }

    static ApiException notFound() { return new ApiException(HttpStatus.NOT_FOUND, "not_found", "Игрок не найден"); }

    // ---------- профиль ----------
    public ProfileDto profile(String nick, UUID viewer) {
        UUID id = requireId(nick);
        ProfileDto base = jdbc.queryForObject("""
                SELECT a.nickname, a.status_text, a.created_at,
                       r.code, r.display_name, r.kind, r.color_from, r.color_via, r.color_to, r.nick_color,
                       (SELECT count(*) FROM profile_reactions x WHERE x.target_id=a.id AND x.value=1) AS likes,
                       (SELECT count(*) FROM profile_reactions x WHERE x.target_id=a.id AND x.value=-1) AS dislikes,
                       s.version AS skin_version,
                       COALESCE(st.show_friends, true) AS show_friends,
                       COALESCE(st.show_current_mode, true) AS show_mode,
                       gu.name AS guild_name, gu.tag AS guild_tag, gu.color AS guild_color
                FROM accounts a
                JOIN account_ranks r ON r.account_id=a.id
                LEFT JOIN skins s ON s.account_id=a.id
                LEFT JOIN account_settings st ON st.account_id=a.id
                LEFT JOIN guild_members gmm ON gmm.account_id=a.id
                LEFT JOIN guilds gu ON gu.id=gmm.guild_id
                WHERE a.id=?""", (rs, i) -> {
            String n = rs.getString("nickname");
            int sv = rs.getInt("skin_version");
            Integer skin = rs.wasNull() ? null : sv;
            boolean isSelf = viewer != null && viewer.equals(id);
            boolean showFriends = rs.getBoolean("show_friends") || isSelf;
            boolean showMode = rs.getBoolean("show_mode") || isSelf;
            String mode = showMode ? redis.opsForValue().get("osmic:player:mode:" + n.toLowerCase()) : null;
            return new ProfileDto(n, Briefs.rank(rs), rs.getString("status_text"), rs.getTimestamp("created_at").toInstant(),
                    Briefs.online(redis, n), mode, rs.getInt("likes"), rs.getInt("dislikes"), skin,
                    showFriends ? friends.countFriends(id) : null, showFriends,
                    rs.getString("guild_name") == null ? null : new GuildBadge(rs.getString("guild_name"), rs.getString("guild_tag"), rs.getString("guild_color")), socials.list(id), null);
        }, id);
        if (viewer == null) return base;
        boolean self = viewer.equals(id);
        int myReaction = self ? 0 : jdbc.query("SELECT value FROM profile_reactions WHERE target_id=? AND voter_id=?",
                (rs, i) -> rs.getInt(1), id, viewer).stream().findFirst().orElse(0);
        return base.withViewer(new ViewerDto(self, self ? "self" : friends.statusBetween(viewer, id), myReaction));
    }

    // ---------- ранги / список игроков ----------
    /** Все ранги: привилегии по возрастанию (Игрок ... COSMOS), затем должности персонала в порядке иерархии. */
    public List<RankDto> ranks() {
        return jdbc.query("""
                SELECT code, display_name, kind, color_from, color_via, color_to, nick_color FROM (
                    SELECT code, display_name, 'privilege' AS kind, color_from, color_via, color_to, nick_color, 0 AS grp, weight AS ord FROM privileges
                    UNION ALL
                    SELECT code, display_name, 'staff', color_from, color_via, color_to, nick_color, 1, -weight FROM staff_positions
                ) t ORDER BY grp, ord""",
                (rs, i) -> Briefs.rank(rs));
    }

    public PageDto<BriefDto> list(String query, String rank, int page, int size) {
        size = Math.max(1, Math.min(size, 50));
        page = Math.max(0, page);
        StringBuilder where = new StringBuilder(" WHERE a.email_verified_at IS NOT NULL AND a.status='active'");
        List<Object> args = new ArrayList<>();
        if (query != null && !query.isBlank()) {
            String q = query.trim().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
            where.append(" AND a.nickname ILIKE ? ESCAPE '\\'");
            args.add("%" + q + "%");
        }
        if (rank != null && !rank.isBlank()) {
            where.append(" AND r.code=?");
            args.add(rank);
        }
        Long total = jdbc.queryForObject("SELECT count(*) FROM accounts a JOIN account_ranks r ON r.account_id=a.id" + where,
                Long.class, args.toArray());
        List<Object> pageArgs = new ArrayList<>(args);
        pageArgs.add(size);
        pageArgs.add((long) page * size);
        List<BriefDto> items = jdbc.query("SELECT " + Briefs.COLUMNS + Briefs.JOINS + where
                        + " ORDER BY r.sort_weight DESC, lower(a.nickname) ASC LIMIT ? OFFSET ?",
                (rs, i) -> Briefs.map(rs, redis), pageArgs.toArray());
        return new PageDto<>(items, total == null ? 0 : total, page, size);
    }

    // ---------- реакции ----------
    public PageDto<ReactionDto> reactions(String nick, int page) {
        UUID id = requireId(nick);
        int size = 30;
        page = Math.max(0, page);
        Long total = jdbc.queryForObject("SELECT count(*) FROM profile_reactions WHERE target_id=?", Long.class, id);
        List<ReactionDto> items = jdbc.query("""
                SELECT a.nickname, r.nick_color, x.value, x.updated_at, s.version
                FROM profile_reactions x JOIN accounts a ON a.id=x.voter_id
                JOIN account_ranks r ON r.account_id=a.id LEFT JOIN skins s ON s.account_id=a.id
                WHERE x.target_id=? ORDER BY x.updated_at DESC LIMIT ? OFFSET ?""",
                (rs, i) -> {
                    int sv = rs.getInt(5);
                    Integer skin = rs.wasNull() ? null : sv;
                    return new ReactionDto(rs.getString(1), rs.getString(2), rs.getInt(3), rs.getTimestamp(4).toInstant(), skin);
                }, id, size, (long) page * size);
        return new PageDto<>(items, total == null ? 0 : total, page, size);
    }

    public ReactionResult react(UUID voter, String nick, int value) {
        UUID target = requireId(nick);
        if (target.equals(voter)) throw new ApiException(HttpStatus.BAD_REQUEST, "self_reaction", "Нельзя оценивать собственный профиль");
        Instant created = jdbc.queryForObject("SELECT created_at FROM accounts WHERE id=?", (rs, i) -> rs.getTimestamp(1).toInstant(), voter);
        if (Duration.between(created, Instant.now()).toHours() < minAgeHours)
            throw new ApiException(HttpStatus.FORBIDDEN, "account_too_new",
                    "Оценивать профили можно через " + minAgeHours + " ч. после регистрации");
        limiter.check("react:" + voter, 30, Duration.ofHours(1));
        if (value == 0) {
            jdbc.update("DELETE FROM profile_reactions WHERE target_id=? AND voter_id=?", target, voter);
        } else {
            jdbc.update("""
                    INSERT INTO profile_reactions (target_id, voter_id, value) VALUES (?,?,?)
                    ON CONFLICT (target_id, voter_id) DO UPDATE SET value=EXCLUDED.value, updated_at=now()""",
                    target, voter, value);
        }
        return jdbc.queryForObject("""
                SELECT count(*) FILTER (WHERE value=1), count(*) FILTER (WHERE value=-1) FROM profile_reactions WHERE target_id=?""",
                (rs, i) -> new ReactionResult(rs.getInt(1), rs.getInt(2), value), target);
    }

    // ---------- настройки и статус ----------
    public SettingsDto settings(UUID id) {
        return jdbc.queryForObject("""
                SELECT COALESCE(s.show_friends,true), COALESCE(s.show_activity,true), COALESCE(s.show_current_mode,true),
                       COALESCE(s.stats_public,true), COALESCE(s.accept_friend_requests,true),
                       COALESCE(s.notify_social,true), COALESCE(s.notify_forum,true)
                FROM accounts a LEFT JOIN account_settings s ON s.account_id=a.id WHERE a.id=?""",
                (rs, i) -> new SettingsDto(rs.getBoolean(1), rs.getBoolean(2), rs.getBoolean(3), rs.getBoolean(4),
                        rs.getBoolean(5), rs.getBoolean(6), rs.getBoolean(7)), id);
    }

    public void updateSettings(UUID id, SettingsDto d) {
        jdbc.update("""
                INSERT INTO account_settings (account_id, show_friends, show_activity, show_current_mode, stats_public,
                  accept_friend_requests, notify_social, notify_forum)
                VALUES (?,?,?,?,?,?,?,?)
                ON CONFLICT (account_id) DO UPDATE SET show_friends=EXCLUDED.show_friends, show_activity=EXCLUDED.show_activity,
                  show_current_mode=EXCLUDED.show_current_mode, stats_public=EXCLUDED.stats_public,
                  accept_friend_requests=EXCLUDED.accept_friend_requests, notify_social=EXCLUDED.notify_social,
                  notify_forum=EXCLUDED.notify_forum""",
                id, d.showFriends(), d.showActivity(), d.showCurrentMode(), d.statsPublic(), d.acceptFriendRequests(),
                d.notifySocial(), d.notifyForum());
    }

    public void updateStatus(UUID id, String text) {
        String clean = text.replaceAll("\\p{Cntrl}", " ").trim();
        jdbc.update("UPDATE accounts SET status_text=? WHERE id=?", clean, id);
    }
}
