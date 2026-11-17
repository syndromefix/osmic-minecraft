package net.osmic.backend.auth;

import jakarta.servlet.http.HttpServletRequest;
import java.util.UUID;
import net.osmic.backend.common.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/** Необязательная авторизация для публичных эндпоинтов: нет токена или он неверный = гость (null). */
@Component
public class Viewers {
    private final AuthService auth;

    public Viewers(AuthService auth) { this.auth = auth; }

    public UUID optional(HttpServletRequest req) {
        String h = req.getHeader("Authorization");
        if (h == null || !h.startsWith("Bearer ")) return null;
        return auth.resolveSession(h.substring(7).trim());
    }

    /** Для эндпоинтов, требующих авторизации: 401, если токена нет или он недействителен. */
    public UUID require(HttpServletRequest req) {
        UUID id = optional(req);
        if (id == null) throw new ApiException(HttpStatus.UNAUTHORIZED, "unauthorized", "Требуется авторизация");
        return id;
    }
}
