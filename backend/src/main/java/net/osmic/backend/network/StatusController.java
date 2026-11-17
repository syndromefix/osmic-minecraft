package net.osmic.backend.network;

import java.util.ArrayList;
import java.util.List;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Онлайн режимов берётся из Redis: ключ osmic:online:{режим} = число игроков.
 * Игровые серверы (OSMIC Core, Фаза 5-6) пишут его с TTL ~30 с. Нет ключа = режим офлайн.
 * Никаких выдуманных значений: пока серверов нет, все режимы честно "offline".
 */
@RestController
@RequestMapping("/api/v1/network")
public class StatusController {
    static final List<String> MODES = List.of("bedwars", "skywars", "murdermystery", "anarchy", "vanilla");

    public record ModeStatus(String code, int online, String status) {}
    public record NetworkStatus(int total, List<ModeStatus> modes) {}

    private final StringRedisTemplate redis;

    public StatusController(StringRedisTemplate redis) { this.redis = redis; }

    @GetMapping("/status")
    public NetworkStatus status() {
        List<ModeStatus> list = new ArrayList<>();
        int total = 0;
        for (String m : MODES) {
            String v = redis.opsForValue().get("osmic:online:" + m);
            int n = -1;
            if (v != null) {
                try { n = Integer.parseInt(v.trim()); } catch (NumberFormatException ignored) { }
            }
            if (n >= 0) { list.add(new ModeStatus(m, n, "online")); total += n; }
            else list.add(new ModeStatus(m, 0, "offline"));
        }
        return new NetworkStatus(total, list);
    }
}
