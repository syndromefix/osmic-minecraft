package net.osmic.backend.auth;

import static org.junit.jupiter.api.Assertions.*;

import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;

class EmailFormatTest {
    private static final Pattern EMAIL = Pattern.compile(Dtos.EMAIL_REGEX);

    @Test void normalAddress() { assertTrue(EMAIL.matcher("test@gmail.com").matches()); }
    @Test void subdomain() { assertTrue(EMAIL.matcher("a.b+tag@mail.example.co.uk").matches()); }
    @Test void cyrillicZone() { assertTrue(EMAIL.matcher("игрок@почта.рф").matches()); }
    @Test void punycodeZone() { assertTrue(EMAIL.matcher("user@xn--80a1acny.xn--p1ai").matches()); }
    @Test void noZoneIsRejected() { assertFalse(EMAIL.matcher("test@gmail").matches()); }
    @Test void oneLetterZoneIsRejected() { assertFalse(EMAIL.matcher("test@gmail.c").matches()); }
    @Test void trailingDotIsRejected() { assertFalse(EMAIL.matcher("test@gmail.").matches()); }
    @Test void emptyLabelIsRejected() { assertFalse(EMAIL.matcher("test@gmail..com").matches()); }
    @Test void digitZoneIsRejected() { assertFalse(EMAIL.matcher("test@127.0.0.1").matches()); }
    @Test void spacesAreRejected() { assertFalse(EMAIL.matcher("te st@gmail.com").matches()); }
    /** Проверка длины не останавливает проверку формата: шаблон не должен переполнять стек на огромном адресе. */
    @Test void hugeAddressDoesNotOverflowTheStack() {
        assertTrue(EMAIL.matcher("a@" + "a.".repeat(200_000) + "com").matches());
        assertFalse(EMAIL.matcher("a@" + "a.".repeat(200_000)).matches());
    }
}
