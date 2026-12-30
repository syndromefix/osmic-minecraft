package net.osmic.backend.auth;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

class ResetEmailTest {
    @ParameterizedTest
    @CsvSource({
            "' Victim@Example.COM ', victim@example.com",
            "first.last+tag@mail.co.uk, first.last+tag@mail.co.uk",
            "user@Пример.РФ, user@xn--e1afmkfd.xn--p1ai",
            "USER@XN--E1AFMKFD.xn--P1AI, user@xn--e1afmkfd.xn--p1ai",
            "user@\u212Amail.test, user@kmail.test"})
    void normalizes(String in, String out) {
        assertEquals(out, ResetEmail.normalize(in));
        assertEquals(out, ResetEmail.normalize(out));
    }

    @ParameterizedTest
    @ValueSource(strings = {"почта@mail.test", "a b@mail.test", "a@b@mail.test", "a\r\nb@mail.test", "a\u0000@mail.test",
            "a..b@mail.test", "a@mail", "a@mail..test", "a@-mail.test", "@mail.test", "a@", ""})
    void refuses(String in) { assertNull(ResetEmail.normalize(in)); }

    /** Весь класс, а не список букв: ни один символ вне ASCII не проходит в имя, а İ в домене не становится i. */
    @Test void noCharacterOutsideAsciiSurvives() {
        for (int cp = 0x80; cp <= Character.MAX_CODE_POINT; cp++) {
            if (cp >= 0xD800 && cp <= 0xDFFF) continue;
            String c = Character.toString(cp), hex = "U+" + Integer.toHexString(cp);
            assertNull(ResetEmail.normalize("a" + c + "b@mail.test"), hex);
            String domain = ResetEmail.normalize("a@x" + c + "y.test");
            if (domain != null) assertTrue(domain.chars().allMatch(x -> x < 0x80), hex);
        }
        assertNotEquals("a@mail.test", ResetEmail.normalize("a@ma\u0130l.test"));
    }

    @Test void deliverableChangesOnlyCyrillicDomain() {
        assertEquals("Kim.Victim@Mail.test", ResetEmail.deliverable("Kim.Victim@Mail.test"));
        assertEquals("User@xn--e1afmkfd.xn--p1ai", ResetEmail.deliverable("User@пример.рф"));
    }
}
