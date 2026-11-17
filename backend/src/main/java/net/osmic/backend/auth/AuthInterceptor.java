package net.osmic.backend.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.UUID;
import net.osmic.backend.common.ApiException;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Component
public class AuthInterceptor implements HandlerInterceptor {
    public static final String ACCOUNT_ATTR = "osmic.accountId";
    public static final String TOKEN_ATTR = "osmic.token";
    private final AuthService auth;

    public AuthInterceptor(AuthService auth) { this.auth = auth; }

    @Override
    public boolean preHandle(HttpServletRequest req, HttpServletResponse res, Object handler) {
        String h = req.getHeader("Authorization");
        if (h == null || !h.startsWith("Bearer "))
            throw new ApiException(HttpStatus.UNAUTHORIZED, "unauthorized", "Требуется авторизация");
        String token = h.substring(7).trim();
        UUID id = auth.resolveSession(token);
        if (id == null) throw new ApiException(HttpStatus.UNAUTHORIZED, "unauthorized", "Сессия недействительна");
        req.setAttribute(ACCOUNT_ATTR, id);
        req.setAttribute(TOKEN_ATTR, token);
        return true;
    }

    @Configuration
    static class Config implements WebMvcConfigurer {
        private final AuthInterceptor interceptor;
        Config(AuthInterceptor interceptor) { this.interceptor = interceptor; }
        @Override
        public void addInterceptors(InterceptorRegistry r) {
            r.addInterceptor(interceptor).addPathPatterns(
                    "/api/v1/me", "/api/v1/me/**", "/api/v1/auth/logout",
                    "/api/v1/friends/**", "/api/v1/players/*/reaction",
                    "/api/v1/shop/items/*/purchase", "/api/v1/shop/items/*/equip", "/api/v1/shop/items/*/unequip", "/api/v1/shop/privileges/*/purchase",
                    "/api/v1/payments/orders");
        }
    }
}
