package net.osmic.backend.launcher;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.Base64;
import java.util.Set;
import java.util.UUID;
import net.osmic.backend.auth.AuthInterceptor;
import net.osmic.backend.auth.AuthService;
import net.osmic.backend.auth.Hashing;
import net.osmic.backend.common.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

/**
 * Токен входа лаунчера на игровой сервер.
 * 1) Лаунчер (Bearer-сессия игрока) запрашивает POST /api/v1/me/launcher-session и получает одноразовый токен на 120 секунд.
 * 2) Игра передаёт токен прокси (Velocity); прокси проверяет его POST /api/v1/internal/launcher/verify (ключ X-Osmic-Server-Key)
 *    и узнаёт ник аккаунта OSMIC. Токен погашается при первой же проверке и повторно не работает.
 * В Redis хранится только SHA-256 токена (osmic:launch:token:{хеш}), сам токен нигде не сохраняется.
 */
@RestController
public class LauncherController {
    static final Duration TTL = Duration.ofSeconds(120);
    static final Set<String> MODES = Set.of("minigames", "anarchy", "vanilla", "bedwars", "skywars", "murdermystery");
    private static final SecureRandom RANDOM = new SecureRandom();

    public record SessionRequest(@Size(max = 32) String mode) {}
    public record SessionResponse(String token, int expiresInSeconds) {}
    public record VerifyRequest(@NotBlank @Size(max = 128) String token) {}
    public record VerifyResponse(String nickname, String mode) {}

    private final StringRedisTemplate redis;
    private final AuthService auth;
    private final String serverKey;

    public LauncherController(StringRedisTemplate redis, AuthService auth, @Value("${osmic.security.server-key:}") String serverKey) {
        this.redis = redis;
        this.auth = auth;
        this.serverKey = serverKey;
    }

    @PostMapping("/api/v1/me/launcher-session")
    public SessionResponse session(HttpServletRequest req, @Valid @RequestBody(required = false) SessionRequest body) {
        UUID id = (UUID) req.getAttribute(AuthInterceptor.ACCOUNT_ATTR);
        // не более 20 токенов в минуту на аккаунт
        String rl = "osmic:launch:rl:" + id;
        Long n = redis.opsForValue().increment(rl);
        if (n != null && n == 1L) redis.expire(rl, Duration.ofMinutes(1));
        if (n != null && n > 20) throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "rate_limited", "Слишком много запусков, подождите минуту");

        String mode = body == null || body.mode() == null ? "" : body.mode().toLowerCase();
        if (!mode.isEmpty() && !MODES.contains(mode)) throw new ApiException(HttpStatus.BAD_REQUEST, "bad_request", "Неизвестный режим");
        String nickname = auth.me(id).nickname();

        byte[] raw = new byte[32];
        RANDOM.nextBytes(raw);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
        redis.opsForValue().set("osmic:launch:token:" + Hashing.sha256Hex(token), nickname + "|" + mode, TTL);
        return new SessionResponse(token, (int) TTL.toSeconds());
    }

    /** Только для прокси/игровых серверов: погашает токен и возвращает ник. Повторная проверка того же токена даёт 401. */
    @PostMapping("/api/v1/internal/launcher/verify")
    public VerifyResponse verify(@RequestHeader(value = "X-Osmic-Server-Key", required = false) String key, @Valid @RequestBody VerifyRequest r) {
        if (serverKey.length() < 32)
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "internal_disabled", "OSMIC_SERVER_API_KEY не задан (минимум 32 символа)");
        if (key == null || !Hashing.constantTimeEquals(serverKey, key))
            throw new ApiException(HttpStatus.UNAUTHORIZED, "bad_key", "Неверный ключ сервера");
        String v = redis.opsForValue().getAndDelete("osmic:launch:token:" + Hashing.sha256Hex(r.token()));
        if (v == null) throw new ApiException(HttpStatus.UNAUTHORIZED, "invalid_token", "Токен недействителен или уже использован");
        int i = v.indexOf('|');
        return new VerifyResponse(v.substring(0, i), v.substring(i + 1));
    }
}
