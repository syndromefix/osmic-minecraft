package net.osmic.backend.notify;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import net.osmic.backend.profile.ProfileDtos.PageDto;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Service
public class NotificationService {
    public record NotificationDto(long id, String type, String text, String link, boolean read, Instant at) {}

    private static final Set<String> SOCIAL = Set.of("friend_request", "friend_accept", "guild_invite");
    private static final Set<String> FORUM = Set.of("forum_reply", "forum_mention", "forum_quote");

    private final JdbcTemplate jdbc;
    public NotificationService(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    /** Создаёт уведомление с учётом настроек получателя (системные и о достижениях приходят всегда). */
    public void notify(UUID to, String type, String text, String link) {
        if (SOCIAL.contains(type) || FORUM.contains(type)) {
            boolean enabled = Boolean.TRUE.equals(jdbc.queryForObject(
                    "SELECT COALESCE((SELECT " + (SOCIAL.contains(type) ? "notify_social" : "notify_forum")
                            + " FROM account_settings WHERE account_id=?), true)", Boolean.class, to));
            if (!enabled) return;
        }
        jdbc.update("INSERT INTO notifications (account_id, type, text, link) VALUES (?,?,?,?)",
                to, type, text.substring(0, Math.min(300, text.length())), link);
    }

    public long unread(UUID account) {
        Long n = jdbc.queryForObject("SELECT count(*) FROM notifications WHERE account_id=? AND read_at IS NULL", Long.class, account);
        return n == null ? 0 : n;
    }

    public PageDto<NotificationDto> list(UUID account, int page) {
        int size = 20;
        page = Math.max(0, page);
        Long total = jdbc.queryForObject("SELECT count(*) FROM notifications WHERE account_id=?", Long.class, account);
        List<NotificationDto> items = jdbc.query("""
                SELECT id, type, text, link, read_at IS NOT NULL, created_at FROM notifications
                WHERE account_id=? ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?""",
                (rs, i) -> new NotificationDto(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4),
                        rs.getBoolean(5), rs.getTimestamp(6).toInstant()), account, size, (long) page * size);
        return new PageDto<>(items, total == null ? 0 : total, page, size);
    }

    public void markRead(UUID account, long id) {
        jdbc.update("UPDATE notifications SET read_at=now() WHERE id=? AND account_id=? AND read_at IS NULL", id, account);
    }

    public void markAllRead(UUID account) {
        jdbc.update("UPDATE notifications SET read_at=now() WHERE account_id=? AND read_at IS NULL", account);
    }
}
