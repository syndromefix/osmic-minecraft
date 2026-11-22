package net.osmic.backend.guild;

import static org.junit.jupiter.api.Assertions.*;

import net.osmic.backend.common.ApiException;
import org.junit.jupiter.api.Test;

class GuildColorsTest {
    @Test void minecraftName() { assertEquals("#FF5555", GuildColors.normalize("red")); }
    @Test void legacyCode() { assertEquals("#FFAA00", GuildColors.normalize("&6")); }
    @Test void hexIsUppercased() { assertEquals("#FF0000", GuildColors.normalize("#ff0000")); }
    @Test void hexWithoutHash() { assertEquals("#00AAFF", GuildColors.normalize("00aaff")); }
    @Test void emptyGivesDefault() { assertEquals(GuildColors.DEFAULT, GuildColors.normalize(null)); assertEquals(GuildColors.DEFAULT, GuildColors.normalize(" ")); }
    @Test void invalidIsRejected() { assertThrows(ApiException.class, () -> GuildColors.normalize("not-a-color")); }
}
