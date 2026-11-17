package net.osmic.backend.stats;

import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.UUID;
import net.osmic.backend.auth.Viewers;
import net.osmic.backend.common.ApiException;
import net.osmic.backend.profile.PlayerService;
import net.osmic.backend.profile.ProfileDtos.PageDto;
import net.osmic.backend.stats.StatsDtos.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

/** Публичные вкладки профиля и лидерборды. */
@RestController
@RequestMapping("/api/v1")
public class StatsController {
    private final StatsService stats;
    private final AchievementService achievements;
    private final PunishmentService punishments;
    private final PlayerService players;
    private final Viewers viewers;

    public StatsController(StatsService stats, AchievementService achievements, PunishmentService punishments,
                           PlayerService players, Viewers viewers) {
        this.stats = stats; this.achievements = achievements; this.punishments = punishments; this.players = players; this.viewers = viewers;
    }

    private static ApiException priv(String what) { return new ApiException(HttpStatus.FORBIDDEN, "private", "Игрок скрыл " + what); }

    @GetMapping("/players/{nickname}/stats")
    public StatsResponse stats(@PathVariable String nickname, HttpServletRequest req) {
        UUID id = players.requireId(nickname);
        if (!stats.visible(viewers.optional(req), id, "stats_public")) throw priv("статистику");
        return stats.stats(id);
    }

    @GetMapping("/players/{nickname}/achievements")
    public List<AchievementDto> achievements(@PathVariable String nickname) { return achievements.forPlayer(players.requireId(nickname)); }

    @GetMapping("/players/{nickname}/matches")
    public PageDto<MatchDto> matches(@PathVariable String nickname, @RequestParam(required = false) String mode,
                                     @RequestParam(required = false) String result, @RequestParam(defaultValue = "0") int page,
                                     HttpServletRequest req) {
        UUID id = players.requireId(nickname);
        if (!stats.visible(viewers.optional(req), id, "stats_public")) throw priv("матчи");
        return stats.matches(id, mode, result, page);
    }

    @GetMapping("/players/{nickname}/activity")
    public PageDto<ActivityDto> activity(@PathVariable String nickname, @RequestParam(defaultValue = "0") int page, HttpServletRequest req) {
        UUID id = players.requireId(nickname);
        if (!stats.visible(viewers.optional(req), id, "show_activity")) throw priv("активность");
        return stats.activityFeed(id, page);
    }

    /** Наказания публичны (политика проекта), служебные заметки не отдаются. */
    @GetMapping("/players/{nickname}/punishments")
    public List<PunishmentDto> punishments(@PathVariable String nickname) { return punishments.publicList(players.requireId(nickname)); }

    @GetMapping("/leaderboards")
    public PageDto<LeaderRow> leaderboard(@RequestParam(defaultValue = "overall") String category, @RequestParam(defaultValue = "wins") String metric,
                                          @RequestParam(defaultValue = "all") String period, @RequestParam(required = false) String query,
                                          @RequestParam(defaultValue = "0") int page) {
        return stats.leaderboard(category, metric, period, query, page);
    }

    @GetMapping("/leaderboards/guilds")
    public PageDto<GuildLeaderRow> guildBoard(@RequestParam(defaultValue = "overall") String category, @RequestParam(defaultValue = "wins") String metric,
                                              @RequestParam(defaultValue = "all") String period, @RequestParam(defaultValue = "0") int page) {
        return stats.guildLeaderboard(category, metric, period, page);
    }
}
