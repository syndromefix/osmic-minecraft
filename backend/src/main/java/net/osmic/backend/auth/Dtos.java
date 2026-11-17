package net.osmic.backend.auth;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public final class Dtos {
    private Dtos() {}

    public record RegisterRequest(
            @NotBlank @Email @Size(max = 254) String email,
            @NotBlank @Size(min = 8, max = 72, message = "Пароль: от 8 до 72 символов") String password,
            @NotBlank @Pattern(regexp = "^[A-Za-z0-9_]{3,16}$",
                    message = "Никнейм: 3-16 символов, латиница, цифры, _") String nickname) {}

    public record VerifyRequest(
            @NotBlank @Email String email,
            @NotBlank @Pattern(regexp = "^\\d{6}$", message = "Код состоит из 6 цифр") String code) {}

    public record ResendRequest(@NotBlank @Email String email) {}

    public record LoginRequest(@NotBlank @Email String email, @NotBlank @Size(max = 72) String password) {}

    public record LoginResponse(String token, Instant expiresAt, MeResponse account) {}

    /** Намеренно без внутренних ID. */
    /** Ранг: привилегия (kind=privilege) или должность персонала (kind=staff). Градиент бейджа: from -> via -> to; nickColor — цвет никнейма. */
    public record RankDto(String code, String name, String kind, String colorFrom, String colorVia, String colorTo, String nickColor) {}

    public record MeResponse(String nickname, String email, RankDto rank, long orbitBalance,
                             boolean emailVerified, Instant registeredAt, String statusText, Integer skinVersion, String skinModel) {}
}
