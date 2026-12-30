package net.osmic.backend.stats;

import jakarta.validation.Valid;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import net.osmic.backend.activity.ActivityService;
import net.osmic.backend.auth.Hashing;
import net.osmic.backend.common.ApiException;
import net.osmic.backend.guild.GuildDtos.*;
import net.osmic.backend.guild.GuildService;
import net.osmic.backend.profile.PlayerService;
import net.osmic.backend.stats.StatsDtos.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

/**
 * API для игровых серверов (OSMIC Core, proxy). Защита: заголовок X-Osmic-Server-Key (секрет из окружения
 * OSMIC_SERVER_API_KEY). Эндпоинты должны быть доступны только из внутренней сети (nginx их не публикует).
 */
@RestController
@RequestMapping("/api/v1/internal")
public class InternalController {
    private final StatsService stats;
    private final PunishmentService punishments;
    private final PlayerService players;
    private final ActivityService activity;
    private final GuildService guilds;
    private final StringRedisTemplate redis;
    private final String serverKey;

    public InternalController(StatsService stats, PunishmentService punishments, PlayerService players, ActivityService activity,
                              GuildService guilds, StringRedisTemplate redis, @Value("${osmic.security.server-key:}") String serverKey) {
        this.stats = stats; this.punishments = punishments; this.players = players; this.activity = activity; this.guilds = guilds;
        this.redis = redis; this.serverKey = serverKey;
    }

    private void auth(String key) {
        if (serverKey.length() < 32)
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "internal_disabled", "OSMIC_SERVER_API_KEY не задан (минимум 32 символа)");
        if (key == null || !Hashing.constantTimeEquals(serverKey, key))
            throw new ApiException(HttpStatus.UNAUTHORIZED, "bad_key", "Неверный ключ сервера");
    }

    @PostMapping("/matches")
    public IngestResult match(@RequestHeader(value = "X-Osmic-Server-Key", required = false) String key, @Valid @RequestBody MatchSubmit m) {
        auth(key); return stats.ingestMatch(m);
    }

    @PostMapping("/playtime")
    public IngestResult playtime(@RequestHeader(value = "X-Osmic-Server-Key", required = false) String key, @Valid @RequestBody PlaytimeSubmit s) {
        auth(key); return stats.ingestPlaytime(s);
    }

    /** Онлайн режима для сайта и лаунчера. Сервер обновляет раз в ~30 с; ключ живёт 45 с. */
    @PostMapping("/online")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void online(@RequestHeader(value = "X-Osmic-Server-Key", required = false) String key, @Valid @RequestBody OnlineSubmit o) {
        auth(key);
        if (!StatsService.MODES.contains(o.mode())) throw new ApiException(HttpStatus.BAD_REQUEST, "bad_request", "Неизвестный режим");
        redis.opsForValue().set("osmic:online:" + o.mode(), String.valueOf(o.count()), Duration.ofSeconds(45));
    }

    /** Вход/выход игрока: статус «онлайн», текущий режим, запись в активность. */
    @PostMapping("/presence")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void presence(@RequestHeader(value = "X-Osmic-Server-Key", required = false) String key, @Valid @RequestBody PresenceSubmit p) {
        auth(key);
        java.util.UUID id = players.requireId(p.nickname());
        String lower = p.nickname().toLowerCase();
        boolean was = Boolean.TRUE.equals(redis.hasKey("osmic:player:online:" + lower));
        if (p.online()) {
            redis.opsForValue().set("osmic:player:online:" + lower, "1", Duration.ofSeconds(90));
            if (p.mode() != null && StatsService.MODES.contains(p.mode())) redis.opsForValue().set("osmic:player:mode:" + lower, p.mode(), Duration.ofSeconds(90));
            if (!was) activity.log(id, "join", "Вход на сервер");
        } else {
            redis.delete(List.of("osmic:player:online:" + lower, "osmic:player:mode:" + lower));
            if (was) activity.log(id, "leave", "Выход с сервера");
        }
    }

    /** Активные бан/мут игрока — для проверки при входе. Отключённый аккаунт отдаётся как бан, 404 — неизвестный игрок. */
    @GetMapping("/punishments/active")
    public List<PunishmentDto> active(@RequestHeader(value = "X-Osmic-Server-Key", required = false) String key, @RequestParam String nickname) {
        auth(key); return punishments.activeForServer(nickname);
    }

    // ---------- гильдии: создаются ТОЛЬКО из игры ----------
    @PostMapping("/guilds")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void createGuild(@RequestHeader(value = "X-Osmic-Server-Key", required = false) String key, @RequestBody GameCreate r) {
        auth(key); guilds.createFromGame(r);
    }

    @PutMapping("/guilds/{name}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void updateGuild(@RequestHeader(value = "X-Osmic-Server-Key", required = false) String key, @PathVariable String name, @RequestBody GameUpdate r) {
        auth(key); guilds.gameUpdate(name, r);
    }

    @DeleteMapping("/guilds/{name}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteGuild(@RequestHeader(value = "X-Osmic-Server-Key", required = false) String key, @PathVariable String name) {
        auth(key); guilds.adminDelete(name);
    }

    @PostMapping("/guilds/{name}/members")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void addMember(@RequestHeader(value = "X-Osmic-Server-Key", required = false) String key, @PathVariable String name, @RequestBody GameMember m) {
        auth(key); guilds.gameAddMember(name, m);
    }

    @DeleteMapping("/guilds/{name}/members/{nickname}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeMember(@RequestHeader(value = "X-Osmic-Server-Key", required = false) String key, @PathVariable String name, @PathVariable String nickname) {
        auth(key); guilds.gameRemoveMember(name, nickname);
    }
}
