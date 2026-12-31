package net.osmic.backend.common;

import java.sql.Date;
import org.springframework.boot.jackson.autoconfigure.JsonMapperBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.core.JsonGenerator;
import tools.jackson.databind.SerializationContext;
import tools.jackson.databind.ValueSerializer;
import tools.jackson.databind.module.SimpleModule;

/** Дата без времени из БД (аналитика по дням) остаётся «2026-01-31»: Jackson 3 иначе дописывает к ней время и зону. */
@Configuration
public class JacksonConfig {
    @Bean
    JsonMapperBuilderCustomizer sqlDateAsPlainDay() {
        return builder -> builder.addModule(new SimpleModule("sql-date").addSerializer(Date.class, new ValueSerializer<Date>() {
            @Override
            public void serialize(Date value, JsonGenerator gen, SerializationContext ctx) { gen.writeString(value.toString()); }
        }));
    }
}
