package net.osmic.backend.auth;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

/** Пароли после обновления Spring Security: старые хеши подходят, а слишком длинный новый пароль кодировщик отклоняет. */
class PasswordUpgradeTest {
    /** 72 символа кириллицей, 144 байта. Хеш сделан старой версией (Spring Boot 3.3.5, spring-security-crypto 6.3.4). */
    private static final String OLD_PASSWORD = "Ж".repeat(36) + "я".repeat(36);
    private static final String OLD_HASH = "$2a$12$U0GAyp2iqHDeEzApa7Oq/eQh.lUty70PPITwzfCodPrhKjER1d31C";

    @Test void oldLongCyrillicPasswordStillMatches() {
        BCryptPasswordEncoder encoder = new BCryptPasswordEncoder(12);
        assertTrue(encoder.matches(OLD_PASSWORD, OLD_HASH));
        assertFalse(encoder.matches("Ж".repeat(35) + "я".repeat(37), OLD_HASH));
    }

    /** Поэтому NewPassword проверяет длину до кодирования: иначе был бы ответ 500. */
    @Test void ruleMatchesTheEncoderLimit() {
        BCryptPasswordEncoder encoder = new BCryptPasswordEncoder(4);
        String longest = "я".repeat(36), tooLong = "я".repeat(37);
        assertNull(NewPassword.Rule.problem(longest));
        assertTrue(encoder.matches(longest, encoder.encode(longest)));
        assertNotNull(NewPassword.Rule.problem(tooLong));
        assertThrows(IllegalArgumentException.class, () -> encoder.encode(tooLong));
    }
}
