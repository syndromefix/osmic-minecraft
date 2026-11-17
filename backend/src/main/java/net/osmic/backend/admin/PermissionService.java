package net.osmic.backend.admin;

import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import net.osmic.backend.common.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * Права = объединение прав всех ролей аккаунта. Аккаунт с должностью «Главный Админ» имеет ВСЕ права всегда.
 */
@Service
public class PermissionService {
    private final JdbcTemplate jdbc;
    public PermissionService(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    public boolean isChief(UUID account) {
        Integer n = jdbc.queryForObject("""
                SELECT count(*) FROM accounts a JOIN staff_positions sp ON sp.id=a.staff_position_id
                WHERE a.id=? AND sp.code='chief_admin'""", Integer.class, account);
        return n != null && n > 0;
    }

    public Set<String> of(UUID account) {
        if (isChief(account)) return new HashSet<>(Perm.ALL.keySet());
        return new HashSet<>(jdbc.query("""
                SELECT DISTINCT rp.permission FROM account_roles ar JOIN role_permissions rp ON rp.role_id=ar.role_id
                WHERE ar.account_id=?""", (rs, i) -> rs.getString(1), account));
    }

    public boolean has(UUID account, String perm) { return of(account).contains(perm); }

    /** Для эндпоинтов админ-панели: нужен доступ в панель И конкретное право. */
    public void admin(UUID account, String perm) {
        Set<String> p = of(account);
        if (!p.contains(Perm.ACCESS) || !p.contains(perm))
            throw new ApiException(HttpStatus.FORBIDDEN, "forbidden", "Недостаточно прав");
    }

    public void require(UUID account, String perm) {
        if (!has(account, perm)) throw new ApiException(HttpStatus.FORBIDDEN, "forbidden", "Недостаточно прав");
    }
}
