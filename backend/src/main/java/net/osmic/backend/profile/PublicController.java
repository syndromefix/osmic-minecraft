package net.osmic.backend.profile;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import net.osmic.backend.auth.Dtos.RankDto;
import net.osmic.backend.guild.GuildDtos.GuildBrief;
import net.osmic.backend.guild.GuildService;
import net.osmic.backend.profile.ProfileDtos.BriefDto;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Публичные агрегаты: глобальный поиск, команда проекта, блоки главной страницы. */
@RestController
@RequestMapping("/api/v1")
public class PublicController {
    public record SearchResult(List<BriefDto> players, List<GuildBrief> guilds) {}
    public record TeamGroup(RankDto rank, List<BriefDto> members) {}
    public record PopularPlayer(BriefDto player, long likes) {}
    public record Highlights(List<PopularPlayer> topPlayers, List<GuildBrief> topGuilds) {}

    private final JdbcTemplate jdbc;
    private final StringRedisTemplate redis;
    private final PlayerService players;
    private final GuildService guilds;

    public PublicController(JdbcTemplate jdbc, StringRedisTemplate redis, PlayerService players, GuildService guilds) {
        this.jdbc = jdbc; this.redis = redis; this.players = players; this.guilds = guilds;
    }

    @GetMapping("/search")
    public SearchResult search(@RequestParam(defaultValue = "") String q) {
        String s = q.trim();
        if (s.length() < 2) return new SearchResult(List.of(), List.of());
        return new SearchResult(players.list(s, null, 0, 6).items(), guilds.list(s, "level", "desc", 0, 0, 0, 6).items());
    }

    /** Страница «Команда OSMIC»: сотрудники по должностям (порядок = вес должности, настраивается в БД). */
    @GetMapping("/team")
    public List<TeamGroup> team() {
        Map<String, TeamGroup> groups = new LinkedHashMap<>();
        jdbc.query("SELECT " + Briefs.COLUMNS + Briefs.JOINS + "JOIN staff_positions sp ON sp.id=a.staff_position_id "
                        + "WHERE a.email_verified_at IS NOT NULL AND a.status='active' ORDER BY sp.weight DESC, lower(a.nickname)",
                rs -> {
                    BriefDto b = Briefs.map(rs, redis);
                    groups.computeIfAbsent(b.rank().code(), k -> new TeamGroup(b.rank(), new ArrayList<>())).members().add(b);
                });
        return new ArrayList<>(groups.values());
    }

    @GetMapping("/home/highlights")
    public Highlights highlights() {
        List<PopularPlayer> top = jdbc.query("SELECT " + Briefs.COLUMNS + ", count(*) AS likes FROM profile_reactions x "
                        + "JOIN accounts a ON a.id=x.target_id JOIN account_ranks r ON r.account_id=a.id LEFT JOIN skins s ON s.account_id=a.id "
                        + "WHERE x.value=1 AND a.status='active' "
                        + "GROUP BY a.id, a.nickname, r.code, r.display_name, r.kind, r.color_from, r.color_via, r.color_to, r.nick_color, s.version "
                        + "ORDER BY likes DESC, lower(a.nickname) LIMIT 5",
                (rs, i) -> new PopularPlayer(Briefs.map(rs, redis), rs.getLong("likes")));
        return new Highlights(top, guilds.list(null, "wins", "desc", 0, 0, 0, 5).items());
    }
}
