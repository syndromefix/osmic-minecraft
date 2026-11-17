package net.osmic.backend.profile;

import java.sql.ResultSet;
import java.sql.SQLException;
import net.osmic.backend.auth.Dtos.RankDto;
import net.osmic.backend.profile.ProfileDtos.BriefDto;
import org.springframework.data.redis.core.StringRedisTemplate;

public final class Briefs {
    private Briefs() {}

    /** Требуют псевдонимов: a = accounts, r = account_ranks, s = skins. */
    public static final String COLUMNS =
            "a.nickname, r.code, r.display_name, r.kind, r.color_from, r.color_via, r.color_to, r.nick_color, s.version AS skin_version ";
    public static final String JOINS =
            "FROM accounts a JOIN account_ranks r ON r.account_id=a.id LEFT JOIN skins s ON s.account_id=a.id ";

    public static boolean online(StringRedisTemplate redis, String nickname) {
        return Boolean.TRUE.equals(redis.hasKey("osmic:player:online:" + nickname.toLowerCase()));
    }

    public static RankDto rank(ResultSet rs) throws SQLException {
        return new RankDto(rs.getString("code"), rs.getString("display_name"), rs.getString("kind"),
                rs.getString("color_from"), rs.getString("color_via"), rs.getString("color_to"), rs.getString("nick_color"));
    }

    public static BriefDto map(ResultSet rs, StringRedisTemplate redis) throws SQLException {
        int v = rs.getInt("skin_version");
        Integer skin = rs.wasNull() ? null : v;
        String nick = rs.getString("nickname");
        return new BriefDto(nick, rank(rs), online(redis, nick), skin);
    }
}
