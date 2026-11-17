package net.osmic.backend.activity;

import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Service
public class ActivityService {
    private final JdbcTemplate jdbc;
    public ActivityService(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    /** type: join, leave, achievement, win, privilege, purchase, guild, status. */
    public void log(UUID account, String type, String text) {
        jdbc.update("INSERT INTO activity_log (account_id, type, text) VALUES (?,?,?)",
                account, type, text.substring(0, Math.min(200, text.length())));
    }
}
