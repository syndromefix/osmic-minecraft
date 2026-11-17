package net.osmic.backend.common;

import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/** Журнал аудита: каждое действие персонала/администратора записывается сюда. */
@Service
public class AuditService {
    private final JdbcTemplate jdbc;
    public AuditService(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    public void log(UUID actor, String action, String target, String detailsJson) {
        jdbc.update("INSERT INTO audit_log (actor_account_id, action, target, details) VALUES (?,?,?,?::jsonb)",
                actor, action, target == null ? null : target.substring(0, Math.min(128, target.length())), detailsJson);
    }

    public void log(UUID actor, String action, String target) { log(actor, action, target, null); }
}
