package net.osmic.backend.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
public class SecurityController {
    public record ForgotRequest(@NotBlank @Email String email) {}
    // Новый пароль здесь без аннотаций: его целиком проверяет SecurityService.checkPassword (код ошибки bad_password).
    public record ResetRequest(@NotBlank @Email String email, @NotBlank @Size(min = 6, max = 6) String code, String password) {}
    public record PasswordRequest(@NotBlank @Size(max = Dtos.PASSWORD_MAX, message = Dtos.PASSWORD_TOO_LONG) String currentPassword, String newPassword) {}
    public record EmailRequest(@NotBlank @Size(max = 254) String newEmail, @NotBlank @Size(max = Dtos.PASSWORD_MAX, message = Dtos.PASSWORD_TOO_LONG) String password) {}
    public record CodeRequest(@NotBlank @Size(min = 6, max = 6) String code) {}

    private final SecurityService security;
    public SecurityController(SecurityService security) { this.security = security; }

    private static UUID me(HttpServletRequest req) { return (UUID) req.getAttribute(AuthInterceptor.ACCOUNT_ATTR); }

    @PostMapping("/auth/forgot-password")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void forgot(@Valid @RequestBody ForgotRequest r, HttpServletRequest req) { security.requestReset(r.email(), req.getRemoteAddr()); }

    @PostMapping("/auth/reset-password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void reset(@Valid @RequestBody ResetRequest r, HttpServletRequest req) { security.reset(r.email(), r.code(), r.password(), req.getRemoteAddr()); }

    @PostMapping("/me/security/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changePassword(@Valid @RequestBody PasswordRequest r, HttpServletRequest req) {
        security.changePassword(me(req), r.currentPassword(), r.newPassword(), (String) req.getAttribute(AuthInterceptor.TOKEN_ATTR));
    }

    @PostMapping("/me/security/email")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void requestEmail(@Valid @RequestBody EmailRequest r, HttpServletRequest req) { security.requestEmailChange(me(req), r.newEmail(), r.password()); }

    @PostMapping("/me/security/email/confirm")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void confirmEmail(@Valid @RequestBody CodeRequest r, HttpServletRequest req) { security.confirmEmailChange(me(req), r.code()); }
}
