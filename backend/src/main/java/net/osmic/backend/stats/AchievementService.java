package net.osmic.backend.stats;

import java.util.List;
import java.util.UUID;
import net.osmic.backend.activity.ActivityService;
import net.osmic.backend.notify.NotificationService;
import net.osmic.backend.stats.StatsDtos.AchievementDto;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Service
public class AchievementService {
    private final JdbcTemplate jdbc;
    private final ActivityService activity;
    private final NotificationService notifications;

    public AchievementService(JdbcTemplate jdbc, ActivityService activity, NotificationService notifications) {
        this.jdbc = jdbc; this.activity = activity; this.notifications = notifications;
    }

    /** Текущее значение показателя игрока (сумма по событиям статистики). mode '*' = все режимы. */
    public long statValue(UUID account, String mode, String key) {
        String col = switch (key) {
            case "games", "wins", "losses", "kills", "deaths", "playtime_seconds" -> key;
            default -> null;
        };
        Long v;
        if (col != null) {
            v = jdbc.queryForObject("SELECT COALESCE(SUM(" + col + "),0) FROM stat_events WHERE account_id=? AND (?='*' OR mode=?)",
                    Long.class, account, mode, mode);
        } else {
            v = jdbc.queryForObject("SELECT COALESCE(SUM((extra->>?)::numeric),0)::bigint FROM stat_events WHERE account_id=? AND (?='*' OR mode=?)",
                    Long.class, key, account, mode, mode);
        }
        return v == null ? 0 : v;
    }

    /** Проверяет автоматические достижения и выдаёт выполненные. Вызывается после записи статистики. */
    public void evaluate(UUID account) {
        List<Object[]> pending = jdbc.query("""
                SELECT a.id, a.name, a.stat_mode, a.stat_key, a.threshold FROM achievements a
                WHERE a.active AND a.stat_key IS NOT NULL AND a.stat_mode IS NOT NULL AND a.threshold IS NOT NULL
                  AND NOT EXISTS (SELECT 1 FROM account_achievements x WHERE x.account_id=? AND x.achievement_id=a.id)""",
                (rs, i) -> new Object[]{rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getLong(5)}, account);
        for (Object[] a : pending) {
            if (statValue(account, (String) a[2], (String) a[3]) >= (Long) a[4]) grant(account, (Long) a[0], (String) a[1]);
        }
    }

    /** Выдаёт достижение, если ещё не выдано. Возвращает true, если выдано сейчас. */
    public boolean grant(UUID account, long achievementId, String name) {
        int n = jdbc.update("INSERT INTO account_achievements (account_id, achievement_id) VALUES (?,?) ON CONFLICT DO NOTHING",
                account, achievementId);
        if (n == 0) return false;
        activity.log(account, "achievement", "Получено достижение: " + name);
        notifications.notify(account, "achievement", "Новое достижение: " + name, null);
        return true;
    }

    public List<AchievementDto> forPlayer(UUID account) {
        List<Object[]> rows = jdbc.query("""
                SELECT a.code, a.name, a.description, a.rarity, a.category, a.icon, a.secret, x.unlocked_at,
                       a.stat_mode, a.stat_key, a.threshold
                FROM achievements a LEFT JOIN account_achievements x ON x.achievement_id=a.id AND x.account_id=?
                WHERE a.active ORDER BY a.category, a.id""",
                (rs, i) -> new Object[]{rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5),
                        rs.getString(6), rs.getBoolean(7), rs.getTimestamp(8), rs.getString(9), rs.getString(10),
                        rs.getObject(11) == null ? null : rs.getLong(11)}, account);
        return rows.stream().map(r -> {
            boolean unlocked = r[7] != null;
            boolean secret = (Boolean) r[6];
            Long threshold = (Long) r[10];
            long progress = unlocked ? (threshold == null ? 0 : threshold)
                    : (r[8] != null && r[9] != null && threshold != null && !secret ? Math.min(threshold, statValue(account, (String) r[8], (String) r[9])) : 0);
            if (secret && !unlocked)   // закрытое достижение: условия и название скрыты
                return new AchievementDto((String) r[0], "???", "Секретное достижение", (String) r[3], (String) r[4], "❔", true, false, null, 0, null);
            return new AchievementDto((String) r[0], (String) r[1], (String) r[2], (String) r[3], (String) r[4], (String) r[5], secret,
                    unlocked, unlocked ? ((java.sql.Timestamp) r[7]).toInstant() : null, progress, threshold);
        }).toList();
    }
}
