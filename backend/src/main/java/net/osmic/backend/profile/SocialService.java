package net.osmic.backend.profile;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import net.osmic.backend.common.ApiException;
import net.osmic.backend.profile.ProfileDtos.SocialLinkDto;
import net.osmic.backend.profile.ProfileDtos.SocialsDto;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Ссылки на соцсети игрока (ВКонтакте, Telegram). Принимается короткое имя профиля или ссылка вида
 * https://vk.com/name, https://t.me/name, @name. В базе хранится только имя; ссылка собирается здесь,
 * поэтому произвольные адреса (фишинг, javascript:) сохранить нельзя.
 */
@Service
public class SocialService {
    private static final Pattern VK = Pattern.compile("^[A-Za-z0-9_.]{3,32}$");
    private static final Pattern TG = Pattern.compile("^[A-Za-z0-9_]{5,32}$");
    private static final Map<String, String> BASE = Map.of("vk", "https://vk.com/", "telegram", "https://t.me/");

    private final JdbcTemplate jdbc;

    public SocialService(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    /** Публичные ссылки игрока: ВКонтакте, затем Telegram. */
    public List<SocialLinkDto> list(UUID account) {
        return jdbc.query("SELECT network, handle FROM social_links WHERE account_id=? ORDER BY network DESC",
                (rs, i) -> link(rs.getString(1), rs.getString(2)), account);
    }

    /** Привязки владельца аккаунта для формы в личном кабинете. */
    public SocialsDto mine(UUID account) {
        Map<String, String> m = new LinkedHashMap<>();
        for (SocialLinkDto l : list(account)) m.put(l.network(), l.handle());
        return new SocialsDto(m.getOrDefault("vk", ""), m.getOrDefault("telegram", ""));
    }

    /** Пустое значение отвязывает соцсеть. */
    @Transactional
    public void save(UUID account, String vk, String telegram) {
        apply(account, "vk", normalize("vk", vk));
        apply(account, "telegram", normalize("telegram", telegram));
    }

    private void apply(UUID account, String network, String handle) {
        if (handle == null) {
            jdbc.update("DELETE FROM social_links WHERE account_id=? AND network=?", account, network);
            return;
        }
        try {
            jdbc.update("""
                    INSERT INTO social_links (account_id, network, handle) VALUES (?,?,?)
                    ON CONFLICT (account_id, network) DO UPDATE SET handle=EXCLUDED.handle""", account, network, handle);
        } catch (DuplicateKeyException e) {
            throw new ApiException(HttpStatus.CONFLICT, "social_taken", "Этот профиль уже привязан к другому аккаунту");
        }
    }

    static SocialLinkDto link(String network, String handle) {
        return new SocialLinkDto(network, handle, BASE.get(network) + handle);
    }

    /** Возвращает имя профиля или null, если поле пустое. */
    static String normalize(String network, String raw) {
        String s = raw == null ? "" : raw.trim();
        if (s.isEmpty()) return null;
        s = s.replaceFirst("(?i)^https?://", "").replaceFirst("(?i)^www\\.", "");
        if ("vk".equals(network)) s = s.replaceFirst("(?i)^(m\\.)?vk\\.(com|ru)/", "");
        else s = s.replaceFirst("(?i)^(t|telegram)\\.me/", "").replaceFirst("(?i)^telegram\\.dog/", "");
        s = s.replaceFirst("^@", "");
        int cut = s.indexOf('/');
        if (cut >= 0) s = s.substring(0, cut);
        cut = s.indexOf('?');
        if (cut >= 0) s = s.substring(0, cut);
        boolean ok = "vk".equals(network) ? VK.matcher(s).matches() && !s.contains("..") : TG.matcher(s).matches();
        if (!ok) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "bad_social", "vk".equals(network)
                    ? "ВКонтакте: укажите короткое имя или ссылку вида vk.com/name (латиница, цифры, _ и точка)"
                    : "Telegram: укажите имя вида @name или ссылку t.me/name (5–32 символа: латиница, цифры, _)");
        }
        return s;
    }
}
