package net.osmic.backend.auth;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import net.osmic.backend.common.GlobalExceptionHandler;
import net.osmic.backend.common.PreflightFilter;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Настоящий Tomcat, без БД: предварительные запросы отклоняются везде, а вход нужен для всех остальных. */
@SpringBootTest(classes = PreflightAndLoginTest.App.class, webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class PreflightAndLoginTest {
    @Configuration
    @EnableAutoConfiguration(exclude = DataSourceAutoConfiguration.class)
    @Import({PreflightFilter.class, AuthInterceptor.class, AuthInterceptor.Config.class, GlobalExceptionHandler.class, Probe.class})
    static class App {}

    /** Отвечает на любой метод и считает вызовы. */
    @RestController
    static class Probe {
        final AtomicInteger calls = new AtomicInteger();

        @RequestMapping({"/api/v1/me", "/api/v1/me/skin", "/api/v1/shop/items/{code}/purchase", "/api/v1/ranks", "/api/v1/admin/audit"})
        String any() { calls.incrementAndGet(); return "ok"; }
    }

    private static final List<String> LOGIN_PATHS = List.of("/api/v1/me", "/api/v1/me/skin", "/api/v1/shop/items/x/purchase");
    private static final String[] PREFLIGHT = {"Origin", "https://evil.example", "Access-Control-Request-Method", "POST"};

    @LocalServerPort int port;
    @Autowired Probe probe;
    @MockitoBean AuthService auth;
    private final HttpClient http = HttpClient.newHttpClient();

    @BeforeEach void setUp() {
        probe.calls.set(0);
        when(auth.resolveSession(anyString())).thenAnswer(i -> "good".equals(i.getArgument(0)) ? UUID.randomUUID() : null);
    }

    private HttpResponse<String> send(String method, String path, String... headers) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path)).method(method, BodyPublishers.noBody());
        if (headers.length > 0) b.headers(headers);
        HttpResponse<String> r = http.send(b.build(), BodyHandlers.ofString());
        assertTrue(r.headers().map().keySet().stream().noneMatch(h -> h.toLowerCase().startsWith("access-control-")), "лишний заголовок CORS");
        return r;
    }

    @Test void preflightIsRejectedOnEveryPath() throws Exception {
        for (String path : List.of("/api/v1/me", "/api/v1/me/skin", "/api/v1/shop/items/x/purchase", "/api/v1/ranks", "/api/v1/admin/audit", "/api/v1/nope")) {
            assertEquals(403, send("OPTIONS", path, PREFLIGHT).statusCode(), path);
            assertEquals(403, send("OPTIONS", path, "Origin", "https://evil.example", "Access-Control-Request-Method", "POST",
                    "Authorization", "Bearer good").statusCode(), path + " с токеном");
        }
        assertEquals(0, probe.calls.get());
    }

    @Test void otherMethodsStillNeedLogin() throws Exception {
        for (String path : LOGIN_PATHS)
            for (String method : List.of("GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS")) {
                assertEquals(401, send(method, path).statusCode(), method + " " + path);
                assertEquals(401, send(method, path, "Authorization", "Bearer bad").statusCode(), method + " " + path + " с чужим токеном");
            }
        assertEquals(0, probe.calls.get());
    }

    /** Заголовки предварительного запроса при другом методе (или неполный их набор) вход не отменяют. */
    @Test void preflightHeadersDoNotSkipLogin() throws Exception {
        for (String path : LOGIN_PATHS) {
            for (String method : List.of("GET", "POST", "PUT", "DELETE")) assertEquals(401, send(method, path, PREFLIGHT).statusCode(), method + " " + path);
            assertEquals(401, send("OPTIONS", path, "Origin", "https://evil.example").statusCode(), path);
            assertEquals(401, send("OPTIONS", path, "Access-Control-Request-Method", "POST").statusCode(), path);
            assertEquals(401, send("POST", path, "Origin", "https://evil.example", "Access-Control-Request-Method", "POST",
                    "X-HTTP-Method-Override", "OPTIONS").statusCode(), path);
        }
        assertEquals(0, probe.calls.get());
    }

    @Test void loggedInAndOpenRequestsStillWork() throws Exception {
        assertEquals(200, send("POST", "/api/v1/me", "Authorization", "Bearer good").statusCode());
        assertEquals(200, send("GET", "/api/v1/ranks", "Origin", "https://evil.example").statusCode());
        assertEquals(2, probe.calls.get());
    }
}
