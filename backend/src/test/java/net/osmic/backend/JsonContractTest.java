package net.osmic.backend;

import static org.junit.jupiter.api.Assertions.*;

import java.time.Instant;
import net.osmic.backend.common.JacksonConfig;
import net.osmic.backend.economy.EconomyDtos.TxDto;
import net.osmic.backend.economy.EconomyDtos.WebhookEvent;
import net.osmic.backend.stats.StatsDtos.MatchSubmit;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.jackson.autoconfigure.JacksonAutoConfiguration;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import tools.jackson.databind.ObjectMapper;

/** Формат JSON с настройками из application.yml: на него опираются сайт, лаунчер и игровые серверы. */
class JsonContractTest {
    private void withMapper(java.util.function.Consumer<ObjectMapper> check) {
        new ApplicationContextRunner()
                .withInitializer(new ConfigDataApplicationContextInitializer())
                .withConfiguration(AutoConfigurations.of(JacksonAutoConfiguration.class))
                .withUserConfiguration(JacksonConfig.class)
                .run(ctx -> check.accept(ctx.getBean(ObjectMapper.class)));
    }

    @Test void datesAreIsoAndFieldOrderIsKept() {
        withMapper(m -> assertEquals(
                "{\"amount\":-5,\"balanceAfter\":10,\"kind\":\"shop\",\"at\":\"2026-01-02T03:04:05.123456Z\"}",
                m.writeValueAsString(new TxDto(-5, 10, "shop", Instant.parse("2026-01-02T03:04:05.123456Z")))));
    }

    /** Админ-панель отдаёт строки запроса как есть: DATE и TIMESTAMPTZ приходят типами java.sql. */
    @Test void sqlDatesKeepTheirFormat() {
        withMapper(m -> {
            assertEquals("{\"day\":\"2026-12-27\"}", m.writeValueAsString(java.util.Map.of("day", java.sql.Date.valueOf("2026-12-27"))));
            assertEquals("{\"at\":\"2026-12-30T22:17:03.962+00:00\"}", m.writeValueAsString(
                    java.util.Map.of("at", java.sql.Timestamp.from(Instant.parse("2026-12-30T22:17:03.962616Z")))));
        });
    }

    @Test void missingAndNullNumbersBecomeZero() {
        withMapper(m -> {
            MatchSubmit s = m.readValue("""
                    {"externalId":"m1","mode":"bedwars","finishedAt":"2026-01-02T03:04:05Z",
                     "players":[{"nickname":"Steve","result":"win","kills":null}]}""", MatchSubmit.class);
            assertEquals(0, s.durationSeconds());
            assertEquals(0, s.players().get(0).kills());
            assertEquals(0, s.players().get(0).deaths());
            assertEquals(Instant.parse("2026-01-02T03:04:05Z"), s.finishedAt());
        });
    }

    @Test void unknownFieldsAreIgnored() {
        withMapper(m -> assertEquals(100, m.readValue(
                "{\"orderRef\":\"x\",\"status\":\"paid\",\"amountMinor\":100,\"extra\":{\"a\":1}}", WebhookEvent.class).amountMinor()));
    }
}
