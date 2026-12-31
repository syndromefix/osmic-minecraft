package net.osmic.backend.forum;

import java.time.Duration;
import java.util.List;
import java.util.UUID;
import net.osmic.backend.common.ApiException;
import net.osmic.backend.common.RateLimiter;
import net.osmic.backend.media.ImageMetadata;
import net.osmic.backend.media.ImageSupport;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/** Картинки для сообщений форума (загрузка с компьютера). Адрес случайный; хранятся в БД. */
@Service
public class ForumImageService {
    private final JdbcTemplate jdbc;
    private final RateLimiter limiter;

    public ForumImageService(JdbcTemplate jdbc, RateLimiter limiter) { this.jdbc = jdbc; this.limiter = limiter; }

    public String upload(UUID acc, byte[] raw) {
        List<Boolean> blocked = jdbc.query("SELECT true FROM forum_blocks WHERE account_id=? AND (until IS NULL OR until > now())", (rs, i) -> rs.getBoolean(1), acc);
        if (!blocked.isEmpty()) throw new ApiException(HttpStatus.FORBIDDEN, "forum_blocked", "Вы заблокированы на форуме");
        limiter.check("forumimg:" + acc, 20, Duration.ofHours(1));
        ImageSupport.Detected d = ImageSupport.validate(raw, 2 * 1024 * 1024, 4096);
        byte[] clean = ImageMetadata.strip(raw, d.type());       // картинка публичная: без координат и прочих метаданных
        return jdbc.queryForObject("INSERT INTO forum_images (account_id, data, type) VALUES (?,?,?) RETURNING id::text", String.class, acc, clean, d.type());
    }

    /** {байты, тип} или null. */
    public Object[] get(String id) {
        UUID uuid;
        try { uuid = UUID.fromString(id); } catch (IllegalArgumentException e) { return null; }
        List<Object[]> r = jdbc.query("SELECT data, type FROM forum_images WHERE id=?", (rs, i) -> new Object[]{rs.getBytes(1), rs.getString(2)}, uuid);
        return r.isEmpty() ? null : r.get(0);
    }
}
