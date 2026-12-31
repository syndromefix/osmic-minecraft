package net.osmic.backend.auth;

import static org.junit.jupiter.api.Assertions.*;

import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

class NewPasswordTest {
    private static final String EMOJI = "\uD83D\uDE00";   // 4 байта в UTF-8

    private static void ok(String p) { assertNull(NewPassword.Rule.problem(p)); }
    private static void tooLong(String p) { assertEquals(NewPassword.Rule.TOO_LONG, NewPassword.Rule.problem(p)); }
    private static void tooShort(String p) { assertEquals(NewPassword.Rule.TOO_SHORT, NewPassword.Rule.problem(p)); }

    @Test void minimumIsEightCharacters() {
        tooShort(null);
        tooShort("a".repeat(7));
        tooShort("я".repeat(7));   // 14 байт, но символов всё равно 7
        ok("a".repeat(8));
        ok("я".repeat(8));
    }

    @Test void onlySpacesAreRejected() { assertEquals(NewPassword.Rule.BLANK, NewPassword.Rule.problem(" ".repeat(8))); }
    @Test void latinLimit() { ok("a".repeat(72)); tooLong("a".repeat(73)); }
    @Test void cyrillicLimit() { ok("я".repeat(36)); tooLong("я".repeat(36) + "a"); tooLong("я".repeat(37)); }
    @Test void emojiLimit() { ok(EMOJI.repeat(18)); tooLong(EMOJI.repeat(18) + "a"); }
    @Test void mixedLimit() {
        String p = "a".repeat(20) + "я".repeat(20) + EMOJI.repeat(3);   // 20 + 40 + 12 = 72
        ok(p);
        tooLong(p + "1");
    }

    @Test void registerRequestUsesTheRule() {
        try (ValidatorFactory f = Validation.buildDefaultValidatorFactory()) {
            Validator v = f.getValidator();
            assertEquals(List.of(), messages(v, "я".repeat(36)));
            assertEquals(List.of(NewPassword.Rule.TOO_LONG), messages(v, "я".repeat(37)));
            assertEquals(List.of(NewPassword.Rule.TOO_SHORT), messages(v, "a".repeat(7)));
            assertEquals(List.of(NewPassword.Rule.TOO_SHORT), messages(v, null));
        }
    }

    /** Старые аккаунты: вход с паролем длиннее 72 байт не должен отсекаться валидацией и должен совпадать с хешем. */
    @Test void loginKeepsAcceptingOldLongPasswords() {
        String old = "я".repeat(40);
        try (ValidatorFactory f = Validation.buildDefaultValidatorFactory()) {
            assertTrue(f.getValidator().validate(new Dtos.LoginRequest("test@example.com", old)).isEmpty());
        }
        // Хеш считаем от первых 72 байт: он тот же, что раньше получался из полного пароля.
        String hash = new BCryptPasswordEncoder(4).encode("я".repeat(36));
        assertTrue(new BCryptPasswordEncoder(4).matches(old, hash));
    }

    private static List<String> messages(Validator v, String password) {
        return v.validate(new Dtos.RegisterRequest("test@example.com", password, "Player_1"))
                .stream().map(c -> c.getMessage()).toList();
    }
}
