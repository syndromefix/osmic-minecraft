package net.osmic.backend.admin;

import java.util.List;
import java.util.Map;
import net.osmic.backend.common.ApiException;
import org.springframework.http.HttpStatus;

/** Аккуратное чтение полей из JSON-тела (Map) с проверками. */
final class Body {
    private Body() {}

    static ApiException bad(String m) { return new ApiException(HttpStatus.BAD_REQUEST, "bad_request", m); }

    static String str(Map<String, Object> m, String k, int max, boolean required) {
        Object v = m.get(k);
        String s = v == null ? "" : v.toString().replace("\u0000", "").trim();
        if (required && s.isEmpty()) throw bad("Поле «" + k + "» обязательно");
        if (s.length() > max) throw bad("Поле «" + k + "»: максимум " + max + " символов");
        return s;
    }

    static Long lng(Map<String, Object> m, String k, boolean required) {
        Object v = m.get(k);
        if (v == null || v.toString().isBlank()) { if (required) throw bad("Поле «" + k + "» обязательно"); return null; }
        try { return Long.parseLong(v.toString().trim()); } catch (NumberFormatException e) { throw bad("Поле «" + k + "» должно быть числом"); }
    }

    static boolean bool(Map<String, Object> m, String k, boolean def) {
        Object v = m.get(k);
        return v == null ? def : Boolean.parseBoolean(v.toString());
    }

    @SuppressWarnings("unchecked")
    static List<String> list(Map<String, Object> m, String k) {
        Object v = m.get(k);
        if (v == null) return List.of();
        if (!(v instanceof List)) throw bad("Поле «" + k + "» должно быть списком");
        return ((List<Object>) v).stream().map(Object::toString).toList();
    }
}
