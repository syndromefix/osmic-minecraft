package net.osmic.backend.guild;

import java.util.Map;
import net.osmic.backend.common.ApiException;
import org.springframework.http.HttpStatus;

/**
 * Цвет гильдии из игры: «#RRGGBB», «RRGGBB», название цвета Minecraft (red, gold, dark_blue …)
 * или старый код цвета «&c» / «§c».
 */
final class GuildColors {
    private GuildColors() {}

    static final String DEFAULT = "#A78BFA";
    private static final Map<String, String> NAMES = Map.ofEntries(
            Map.entry("black", "#000000"), Map.entry("dark_blue", "#0000AA"), Map.entry("dark_green", "#00AA00"),
            Map.entry("dark_aqua", "#00AAAA"), Map.entry("dark_red", "#AA0000"), Map.entry("dark_purple", "#AA00AA"),
            Map.entry("gold", "#FFAA00"), Map.entry("gray", "#AAAAAA"), Map.entry("dark_gray", "#555555"),
            Map.entry("blue", "#5555FF"), Map.entry("green", "#55FF55"), Map.entry("aqua", "#55FFFF"),
            Map.entry("red", "#FF5555"), Map.entry("light_purple", "#FF55FF"), Map.entry("yellow", "#FFFF55"),
            Map.entry("white", "#FFFFFF"));
    private static final String CODES = "0123456789abcdef";
    private static final String[] BY_CODE = {"black", "dark_blue", "dark_green", "dark_aqua", "dark_red", "dark_purple", "gold", "gray",
            "dark_gray", "blue", "green", "aqua", "red", "light_purple", "yellow", "white"};

    static String normalize(String c) {
        if (c == null || c.isBlank()) return DEFAULT;
        String v = c.trim().toLowerCase();
        if (v.length() == 2 && (v.charAt(0) == '&' || v.charAt(0) == '§') && CODES.indexOf(v.charAt(1)) >= 0)
            return NAMES.get(BY_CODE[CODES.indexOf(v.charAt(1))]);
        if (NAMES.containsKey(v)) return NAMES.get(v);
        if (v.matches("^#?[0-9a-f]{6}$")) return ("#" + v.replace("#", "")).toUpperCase();
        throw new ApiException(HttpStatus.BAD_REQUEST, "bad_color", "Цвет: #RRGGBB, название цвета Minecraft (red, gold…) или код &c");
    }
}
