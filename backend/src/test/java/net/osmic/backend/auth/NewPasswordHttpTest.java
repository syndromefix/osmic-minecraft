package net.osmic.backend.auth;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.util.UUID;
import net.osmic.backend.common.AuditService;
import net.osmic.backend.common.GlobalExceptionHandler;
import net.osmic.backend.common.RateLimiter;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

/** Правило нового пароля через настоящие адреса API: регистрация, сброс и смена. База, почта и Redis заменены заглушками. */
class NewPasswordHttpTest {
    private static final String REGISTER = "/api/v1/auth/register", RESET = "/api/v1/auth/reset-password",
            CHANGE = "/api/v1/me/security/password";
    private static final String OLD = "я".repeat(40);   // пароль старого аккаунта: 80 байт

    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final AuthService auth = mock(AuthService.class);
    private final MockMvc mvc = MockMvcBuilders
            .standaloneSetup(new AuthController(auth), new SecurityController(new SecurityService(
                    jdbc, mock(MailService.class), mock(RateLimiter.class), mock(AuditService.class), "p".repeat(32))))
            .setControllerAdvice(new GlobalExceptionHandler()).build();

    private MockHttpServletResponse send(String path, String json) throws Exception {
        return mvc.perform(post(path).contentType(MediaType.APPLICATION_JSON).content(json.getBytes(StandardCharsets.UTF_8))
                .requestAttr(AuthInterceptor.ACCOUNT_ATTR, UUID.randomUUID())
                .requestAttr(AuthInterceptor.TOKEN_ATTR, "token")).andReturn().getResponse();
    }

    /** Отправляет новый пароль на один из трёх адресов; null — поля нет. */
    private MockHttpServletResponse sendNew(String path, String password) throws Exception {
        String value = password == null ? "null" : "\"" + password + "\"";
        return send(path, switch (path) {
            case REGISTER -> "{\"email\":\"a@example.com\",\"nickname\":\"Player_1\",\"password\":" + value + "}";
            case RESET -> "{\"email\":\"a@example.com\",\"code\":\"123456\",\"password\":" + value + "}";
            default -> "{\"currentPassword\":\"" + OLD + "\",\"newPassword\":" + value + "}";
        });
    }

    private void refused(String path, String password, String message) throws Exception {
        MockHttpServletResponse r = sendNew(path, password);
        assertEquals(400, r.getStatus());
        String body = r.getContentAsString(StandardCharsets.UTF_8);
        assertTrue(body.contains("\"message\":\"" + message + "\""), body);   // без «password:» перед текстом
        assertTrue(body.contains(path.equals(REGISTER) ? "\"validation\"" : "\"bad_password\""), body);
    }

    @ParameterizedTest @ValueSource(strings = {REGISTER, RESET, CHANGE})
    void badNewPasswordIsRefusedBeforeAnyWork(String path) throws Exception {
        refused(path, null, NewPassword.Rule.TOO_SHORT);
        refused(path, "a".repeat(7), NewPassword.Rule.TOO_SHORT);
        refused(path, " ".repeat(8), NewPassword.Rule.BLANK);
        refused(path, "a".repeat(73), NewPassword.Rule.TOO_LONG);
        refused(path, "я".repeat(36) + "a", NewPassword.Rule.TOO_LONG);   // 37 символов, 73 байта
        refused(path, "a".repeat(1_000_000), NewPassword.Rule.TOO_LONG);
        verifyNoInteractions(jdbc, auth);
    }

    @Test void registerAccepts72Bytes() throws Exception {
        assertEquals(202, sendNew(REGISTER, "я".repeat(36)).getStatus());
        verify(auth).register(any(), any());
    }

    @Test void resetAccepts72Bytes() throws Exception {
        // Пароль прошёл проверку, и дело дошло до поиска аккаунта (в заглушке его нет).
        MockHttpServletResponse r = sendNew(RESET, "я".repeat(36));
        assertTrue(r.getContentAsString(StandardCharsets.UTF_8).contains("invalid_code"));
    }

    @Test void changeAccepts72BytesAndOldLongCurrentPassword() throws Exception {
        String oldHash = new BCryptPasswordEncoder(4).encode("я".repeat(36));   // bcrypt хранит только первые 72 байта
        when(jdbc.queryForObject(anyString(), eq(String.class), any(Object[].class))).thenReturn(oldHash);
        String fresh = "ю".repeat(36);
        assertEquals(204, sendNew(CHANGE, fresh).getStatus());
        ArgumentCaptor<Object> args = ArgumentCaptor.forClass(Object.class);
        verify(jdbc).update(contains("SET password_hash"), args.capture(), any());
        assertTrue(new BCryptPasswordEncoder().matches(fresh, (String) args.getValue()));
    }

    /** Четыре поля с уже существующим паролем: слишком длинное значение — понятная фраза без имени поля. */
    @ParameterizedTest @CsvSource(delimiter = '|', textBlock = """
            /api/v1/auth/verify-email   | {"email":"a@example.com","code":"123456","password":"%s"}
            /api/v1/auth/login          | {"email":"a@example.com","password":"%s"}
            /api/v1/me/security/password | {"currentPassword":"%s","newPassword":"StrongPass123"}
            /api/v1/me/security/email   | {"newEmail":"b@example.com","password":"%s"}
            """)
    void tooLongExistingPasswordHasRussianMessage(String path, String json) throws Exception {
        MockHttpServletResponse r = send(path, json.formatted("a".repeat(73)));
        assertEquals(400, r.getStatus());
        String body = r.getContentAsString(StandardCharsets.UTF_8);
        assertTrue(body.contains("\"message\":\"Пароль слишком длинный: не больше 72 символов\""), body);
        verifyNoInteractions(jdbc, auth);
        // Правило 72 байт сюда не относится: пароль старого аккаунта (80 байт) проходит проверку длины.
        assertFalse(send(path, json.formatted(OLD)).getContentAsString(StandardCharsets.UTF_8).contains("\"validation\""));
    }

    @Test void standardValidatorMessagesKeepTheFieldName() throws Exception {
        String body = send("/api/v1/auth/login", "{\"email\":\"a@example.com\",\"password\":\"\"}").getContentAsString(StandardCharsets.UTF_8);
        assertTrue(body.contains("\"message\":\"password: "), body);
    }

    @Test void ownMessagesHaveNoFieldNameAndGoFirst() throws Exception {
        String body = send(REGISTER, "{\"email\":\"\",\"nickname\":\"Player_1\",\"password\":\"12345678\"}").getContentAsString(StandardCharsets.UTF_8);
        assertTrue(body.contains("\"message\":\"Некорректный адрес почты\""), body);
    }
}
