package net.osmic.backend.auth;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public final class Dtos {
    private Dtos() {}

    /** Почта с доменом и зоной (test@gmail.com, но не test@gmail). Зона: буквы (в т. ч. кириллица) или punycode xn--.
     *  «++» обязателен: с обычным «+» огромный адрес переполняет стек (проверка длины шаблон не останавливает). */
    public static final String EMAIL_REGEX = "^[^@\\s]{1,64}@(?:[\\p{L}\\p{N}-]+\\.)++(?:\\p{L}{2,}|xn--[\\p{L}\\p{N}-]+)$";

    /** Для уже существующего пароля (вход, подтверждение): ограничена только длина строки. Правило новых паролей — {@link NewPassword}. */
    static final int PASSWORD_MAX = 72;
    static final String PASSWORD_TOO_LONG = "Пароль слишком длинный: не больше " + PASSWORD_MAX + " символов";

    public record RegisterRequest(
            @NotBlank @Email @Pattern(regexp = EMAIL_REGEX, message = "Некорректный адрес почты") @Size(max = 254) String email,
            @NewPassword String password,
            @NotBlank @Pattern(regexp = "^[A-Za-z0-9_]{3,16}$",
                    message = "Никнейм: 3-16 символов, латиница, цифры, _") String nickname) {}

    public record VerifyRequest(
            @NotBlank @Email String email,
            @NotBlank @Pattern(regexp = "^\\d{6}$", message = "Код состоит из 6 цифр") String code,
            @NotBlank @Size(max = PASSWORD_MAX, message = PASSWORD_TOO_LONG) String password) {}

    public record ResendRequest(@NotBlank @Email String email) {}

    public record LoginRequest(@NotBlank @Email String email, @NotBlank @Size(max = PASSWORD_MAX, message = PASSWORD_TOO_LONG) String password) {}

    public record LoginResponse(String token, Instant expiresAt, MeResponse account) {}

    /** Намеренно без внутренних ID. */
    /** Ранг: привилегия (kind=privilege) или должность персонала (kind=staff). Градиент бейджа: from -> via -> to; nickColor — цвет никнейма. */
    public record RankDto(String code, String name, String kind, String colorFrom, String colorVia, String colorTo, String nickColor) {}

    public record MeResponse(String nickname, String email, RankDto rank, long orbitBalance,
                             boolean emailVerified, Instant registeredAt, String statusText, Integer skinVersion, String skinModel) {}
}
