package net.osmic.backend.stats;

import static org.junit.jupiter.api.Assertions.*;

import jakarta.validation.Validation;
import jakarta.validation.Validator;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import net.osmic.backend.stats.StatsDtos.*;
import org.junit.jupiter.api.Test;

/** null внутри списка от игрового сервера отклоняет проверка запроса, а не NullPointerException в сервисе. */
class StatsDtosTest {
    private static final Validator VALIDATOR = Validation.buildDefaultValidatorFactory().getValidator();
    private static final PlayerResult PLAYER = new PlayerResult("Steve", "win", 1, 0, null, null);
    private static final PlaytimeEntry ENTRY = new PlaytimeEntry("Steve", 60, 0, 0, null);

    private static MatchSubmit match(List<PlayerResult> players) { return new MatchSubmit("m1", "bedwars", null, 60, null, players); }
    private static PlaytimeSubmit playtime(List<PlaytimeEntry> entries) { return new PlaytimeSubmit("b1", "bedwars", entries); }

    @Test void validReportsPass() {
        assertEquals(0, VALIDATOR.validate(match(List.of(PLAYER))).size());
        assertEquals(0, VALIDATOR.validate(playtime(List.of(ENTRY))).size());
    }

    @Test void nullElementsAreRejected() {
        assertEquals(1, VALIDATOR.validate(match(Collections.singletonList(null))).size());
        assertEquals(1, VALIDATOR.validate(match(Arrays.asList(PLAYER, null))).size());
        assertEquals(1, VALIDATOR.validate(playtime(Collections.singletonList(null))).size());
    }
}
