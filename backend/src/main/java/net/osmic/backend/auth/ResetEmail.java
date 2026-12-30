package net.osmic.backend.auth;

import java.net.IDN;
import java.util.regex.Pattern;

/**
 * Какие адреса считать одним и тем же при сбросе пароля и смене почты. Совпадения lower() в PostgreSQL мало:
 * там {@code lower('İ')='i'}, и адрес-двойник находит чужой аккаунт. Правило то же, что при регистрации.
 */
final class ResetEmail {
    private ResetEmail() {}

    private static final Pattern LOCAL = Pattern.compile("[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*");
    private static final Pattern DOMAIN = Pattern.compile(
            "(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{0,58}[a-z0-9])");

    /**
     * Адрес только из ASCII в нижнем регистре или null, если адрес не принимается. Имя до @ с любым символом вне ASCII
     * отклоняется, а не приводится к похожему; домен переводится в punycode, поэтому пример.рф и xn--e1afmkfd.xn--p1ai — одно и то же.
     */
    static String normalize(String email) {
        if (email == null) return null;
        String s = email.strip();
        int at = s.lastIndexOf('@');
        if (at < 1 || at > 64) return null;
        String local = asciiLower(s.substring(0, at)), domain;
        if (!LOCAL.matcher(local).matches()) return null;
        try {
            domain = asciiLower(asciiDomain(s.substring(at + 1)));
        } catch (IllegalArgumentException e) {
            return null;
        }
        String result = local + "@" + domain;
        return DOMAIN.matcher(domain).matches() && result.length() <= 254 ? result : null;
    }

    /** Нормализованный адрес с доменом в национальном написании: так его могла сохранить регистрация. Только для поиска. */
    static String unicodeDomain(String normalized) {
        int at = normalized.lastIndexOf('@') + 1;
        return normalized.substring(0, at) + IDN.toUnicode(normalized.substring(at));
    }

    /** Сохранённый адрес для отправки: меняется только домен не из ASCII, который JavaMail исказил бы. */
    static String deliverable(String stored) {
        int at = stored.lastIndexOf('@') + 1;
        return stored.substring(0, at) + asciiDomain(stored.substring(at));
    }

    private static String asciiDomain(String domain) { return IDN.toASCII(domain, IDN.USE_STD3_ASCII_RULES); }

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
