package net.osmic.backend.auth;

import java.net.IDN;
import java.util.regex.Pattern;

/**
 * Единый вид почтового адреса. Искать аккаунт, считать лимиты, хранить и отправлять письма нужно по одному и тому же значению:
 * иначе адрес-двойник находит чужую строку (в PostgreSQL {@code lower('İ')='i'}), а письмо уходит в другой ящик
 * (JavaMail обрезает символы вне ASCII до одного байта).
 */
public final class Emails {
    private Emails() {}

    private static final Pattern LOCAL = Pattern.compile("[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*");
    private static final Pattern DOMAIN = Pattern.compile(
            "(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{0,58}[a-z0-9])");

    /**
     * Возвращает адрес только из ASCII в нижнем регистре или null, если адрес не принимается. Результат устойчив:
     * {@code normalize(normalize(x))} равно {@code normalize(x)}.
     * <ul>
     * <li>пробелы по краям отбрасываются, внутри — отказ;</li>
     * <li>имя до @ — только ASCII без кавычек: двойники и формы Юникода не сводятся, а отклоняются;
     *     точки и «+метка» значимы (правила отдельных почтовых служб не угадываем);</li>
     * <li>домен переводится в punycode (IDNA с приведением форм Юникода), поэтому {@code пример.рф} и
     *     {@code xn--e1afmkfd.xn--p1ai} — один адрес, а знак кельвина в домене — обычная k.</li>
     * </ul>
     */
    public static String normalize(String email) {
        if (email == null) return null;
        String s = email.strip();
        int at = s.lastIndexOf('@');
        if (at < 1 || at > 64) return null;
        String local = asciiLower(s.substring(0, at)), domain;
        if (!LOCAL.matcher(local).matches()) return null;
        try {
            domain = asciiLower(IDN.toASCII(s.substring(at + 1), IDN.USE_STD3_ASCII_RULES));
        } catch (IllegalArgumentException e) {
            return null;
        }
        String result = local + "@" + domain;
        return DOMAIN.matcher(domain).matches() && result.length() <= 254 ? result : null;
    }

    /** Тот же адрес с доменом в привычном написании ({@code пример.рф}). Только для показа владельцу, не для сравнения и отправки. */
    public static String display(String email) {
        int at = email.lastIndexOf('@');
        return at < 0 ? email : email.substring(0, at + 1) + IDN.toUnicode(email.substring(at + 1));
    }

    /** Меняет только A–Z: обычный toLowerCase превратил бы знак кельвина в k. */
    private static String asciiLower(String s) {
        StringBuilder b = new StringBuilder(s);
        for (int i = 0; i < b.length(); i++) {
            char c = b.charAt(i);
            if (c >= 'A' && c <= 'Z') b.setCharAt(i, (char) (c + 32));
        }
        return b.toString();
    }
}
