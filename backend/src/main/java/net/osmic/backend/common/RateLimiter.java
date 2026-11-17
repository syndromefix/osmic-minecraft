package net.osmic.backend.common;

import java.time.Duration;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/** Фиксированное окно на Redis INCR + EXPIRE. */
@Component
public class RateLimiter {
    private final StringRedisTemplate redis;

    public RateLimiter(StringRedisTemplate redis) { this.redis = redis; }

    public void check(String key, int max, Duration window) {
        String k = "rl:" + key;
        Long n = redis.opsForValue().increment(k);
        if (n != null && n == 1L) redis.expire(k, window);
        if (n != null && n > max) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "rate_limited",
                    "Слишком много попыток. Повторите позже.");
        }
    }

    public void reset(String key) { redis.delete("rl:" + key); }
}
