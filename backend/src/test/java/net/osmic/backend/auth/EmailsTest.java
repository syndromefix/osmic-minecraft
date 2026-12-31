package net.osmic.backend.auth;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

class EmailsTest {
    @ParameterizedTest
    @CsvSource({
            "' Victim@Example.COM ', victim@example.com",
            "first.last+tag@mail.co.uk, first.last+tag@mail.co.uk",
            "user@Пример.РФ, user@xn--e1afmkfd.xn--p1ai",
            "USER@XN--E1AFMKFD.xn--P1AI, user@xn--e1afmkfd.xn--p1ai",
            "user@\u212Aexample.com, user@kexample.com",       // знак кельвина в домене
            "user@\uFF45xample.com, user@example.com",         // полноширинная e
            "user@cafe\u0301.com, user@xn--caf-dma.com",       // разложенная форма
            "user@caf\u00E9.com, user@xn--caf-dma.com"})
    void normalizes(String in, String out) {
        assertEquals(out, Emails.normalize(in));
        assertEquals(out, Emails.normalize(out));
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "v\u0130ctim@mail.test", "v\u0131ctim@mail.test", "\u212Aim@mail.test", "vi\u0307ctim@mail.test", "\uFF56ictim@mail.test",
            "vic\u200Btim@mail.test", "\u0430dmin@mail.test", "почта@mail.test",
            "a b@mail.test", "a@ma il.test", "a\u00A0b@mail.test", "a@b@mail.test", "\"a\"@mail.test", "a\r\nb@mail.test",
            ".a@mail.test", "a.@mail.test", "a..b@mail.test", "a@mail", "a@mail..test", "a@-mail.test", "@mail.test", "a@", ""})
    void refuses(String in) { assertNull(Emails.normalize(in)); }

    /** Весь класс, а не список символов: ни один символ вне ASCII не проходит в имя и не остаётся в результате. */
    @Test void noNonAsciiCharacterSurvives() {
        for (int cp = 0x80; cp <= Character.MAX_CODE_POINT; cp++) {
            if (cp >= 0xD800 && cp <= 0xDFFF) continue;
            String c = Character.toString(cp);
            String local = Emails.normalize("a" + c + "b@mail.test");
            assertNull(local, () -> "имя: U+" + Integer.toHexString(c.codePointAt(0)));
            String domain = Emails.normalize("a@x" + c + "y.test");
            if (domain != null) {
                assertTrue(domain.chars().allMatch(x -> x < 0x80), domain);
                assertEquals(domain, Emails.normalize(domain));
            }
        }
    }

    @Test void displayShowsReadableDomain() {
        assertEquals("user@пример.рф", Emails.display("user@xn--e1afmkfd.xn--p1ai"));
        assertEquals("user@example.com", Emails.display("user@example.com"));
    }
}
