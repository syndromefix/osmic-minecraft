package net.osmic.backend.common;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.springframework.stereotype.Component;
import org.springframework.web.cors.CorsUtils;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * API не открыт для чужих сайтов (CORS не настроен), поэтому предварительный запрос браузера всегда получает 403.
 * Spring 6 отклонял его сам. Spring 7 пропускает дальше, и на путях со входом получалась ошибка 500.
 * Отказ стоит до контроллеров и AuthInterceptor: проверку входа ничего не обходит.
 */
@Component
public class PreflightFilter extends OncePerRequestFilter {
    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain) throws ServletException, IOException {
        if (!CorsUtils.isPreFlightRequest(req)) {   // только OPTIONS с Origin и Access-Control-Request-Method
            chain.doFilter(req, res);
            return;
        }
        res.setStatus(HttpServletResponse.SC_FORBIDDEN);
        res.getOutputStream().write("Invalid CORS request".getBytes(StandardCharsets.UTF_8));
    }
}
