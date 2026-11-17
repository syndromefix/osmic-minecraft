package net.osmic.backend.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import net.osmic.backend.auth.Dtos.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
public class AuthController {
    private final AuthService auth;

    public AuthController(AuthService auth) { this.auth = auth; }

    @PostMapping("/auth/register")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void register(@Valid @RequestBody RegisterRequest r, HttpServletRequest req) {
        auth.register(r, req.getRemoteAddr());
    }

    @PostMapping("/auth/verify-email")
    public void verify(@Valid @RequestBody VerifyRequest r, HttpServletRequest req) {
        auth.verify(r, req.getRemoteAddr());
    }

    @PostMapping("/auth/resend-code")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void resend(@Valid @RequestBody ResendRequest r, HttpServletRequest req) {
        auth.resend(r.email(), req.getRemoteAddr());
    }

    @PostMapping("/auth/login")
    public LoginResponse login(@Valid @RequestBody LoginRequest r, HttpServletRequest req) {
        return auth.login(r, req.getRemoteAddr(), req.getHeader("User-Agent"));
    }

    @PostMapping("/auth/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout(HttpServletRequest req) {
        auth.logout((String) req.getAttribute(AuthInterceptor.TOKEN_ATTR));
    }

    @GetMapping("/me")
    public MeResponse me(HttpServletRequest req) {
        return auth.me((UUID) req.getAttribute(AuthInterceptor.ACCOUNT_ATTR));
    }
}
