package net.osmic.backend.admin;

import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.regex.Pattern;
import net.osmic.backend.activity.ActivityService;
import net.osmic.backend.common.ApiException;
import net.osmic.backend.common.AuditService;
import net.osmic.backend.economy.EconomyService;
import net.osmic.backend.notify.NotificationService;
import net.osmic.backend.media.ImageSupport;
import net.osmic.backend.profile.SkinService;
import net.osmic.backend.stats.AchievementService;
import net.osmic.backend.stats.StatsService;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static net.osmic.backend.admin.Body.*;

@Service
public class AdminService {
    private static final Pattern CODE = Pattern.compile("^[a-z0-9_]{2,32}$");
    private static final Set<String> ITEM_TYPES = Set.of("cape", "pet", "wings", "aura", "hands", "legs", "head", "effect");
    private static final Set<String> SETTINGS = Set.of("nickname_change_cost", "nickname_change_cooldown_days", "unban_cost", "unmute_cost", "unban_enabled", "unmute_enabled", "cape_price");

    private final JdbcTemplate jdbc;
    private final PermissionService perms;
    private final AuditService audit;
    private final EconomyService economy;
    private final ActivityService activity;
    private final NotificationService notifications;
    private final AchievementService achievements;
    private final StringRedisTemplate redis;

    public AdminService(JdbcTemplate jdbc, PermissionService perms, AuditService audit, EconomyService economy, ActivityService activity,
                        NotificationService notifications, AchievementService achievements, StringRedisTemplate redis) {
        this.jdbc = jdbc; this.perms = perms; this.audit = audit; this.economy = economy; this.activity = activity;
        this.notifications = notifications; this.achievements = achievements; this.redis = redis;
    }

    private static ApiException err(HttpStatus s, String code, String msg) { return new ApiException(s, code, msg); }

    UUID byNick(String nick) {
        List<UUID> l = jdbc.query("SELECT id FROM accounts WHERE lower(nickname)=lower(?)", (rs, i) -> rs.getObject(1, UUID.class), nick);
        if (l.isEmpty()) throw err(HttpStatus.NOT_FOUND, "not_found", "Игрок не найден");
        return l.get(0);
    }

    /** Защита: только Главный Админ может менять данные другого Главного Админа. */
    private void guardChief(UUID actor, UUID target) {
        if (!actor.equals(target) && perms.isChief(target) && !perms.isChief(actor))
            throw err(HttpStatus.FORBIDDEN, "forbidden", "Эти действия с Главным Админом доступны только Главному Админу");
    }

    // ================= игроки =================
    public List<Map<String, Object>> players(String query) {
        String q = query == null ? "" : query.trim();
        String like = "%" + q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT a.nickname, a.email, r.display_name AS rank, r.kind AS rank_kind, p.code AS privilege, sp.code AS staff,
                       a.orbit_balance, a.status, a.created_at, a.email_verified_at IS NOT NULL AS verified
                FROM accounts a JOIN account_ranks r ON r.account_id=a.id JOIN privileges p ON p.id=a.privilege_id
                LEFT JOIN staff_positions sp ON sp.id=a.staff_position_id
                WHERE (?='' OR a.nickname ILIKE ? ESCAPE '\\' OR a.email ILIKE ? ESCAPE '\\') ORDER BY lower(a.nickname) LIMIT 20""", q, like, like);
        for (Map<String, Object> row : rows) {
            row.put("roles", jdbc.queryForList("SELECT ro.code FROM account_roles ar JOIN roles ro ON ro.id=ar.role_id JOIN accounts a ON a.id=ar.account_id WHERE a.nickname=?",
                    String.class, row.get("nickname")));
        }
        return rows;
    }

    @Transactional
    public void setPrivilege(UUID actor, String nick, String code) {
        UUID t = byNick(nick);
        guardChief(actor, t);
        List<Object[]> p = jdbc.query("SELECT id, display_name FROM privileges WHERE code=?", (rs, i) -> new Object[]{rs.getShort(1), rs.getString(2)}, code);
        if (p.isEmpty()) throw err(HttpStatus.NOT_FOUND, "not_found", "Привилегия не найдена");
        jdbc.update("UPDATE accounts SET privilege_id=? WHERE id=?", p.get(0)[0], t);
        activity.log(t, "privilege", "Привилегия изменена: " + p.get(0)[1]);
        notifications.notify(t, "system", "Ваша привилегия изменена: " + p.get(0)[1], null);
        audit.log(actor, "admin.set_privilege", nick, "{\"privilege\":\"" + code + "\"}");
    }

    @Transactional
    public void setStaff(UUID actor, String nick, String code) {
        UUID t = byNick(nick);
        guardChief(actor, t);
        if (code == null || code.isBlank()) {
            jdbc.update("UPDATE accounts SET staff_position_id=NULL WHERE id=?", t);
        } else {
            if ("chief_admin".equals(code) && !perms.isChief(actor))
                throw err(HttpStatus.FORBIDDEN, "forbidden", "Должность «Главный Админ» назначает только Главный Админ");
            List<Short> s = jdbc.query("SELECT id FROM staff_positions WHERE code=?", (rs, i) -> rs.getShort(1), code);
            if (s.isEmpty()) throw err(HttpStatus.NOT_FOUND, "not_found", "Должность не найдена");
            jdbc.update("UPDATE accounts SET staff_position_id=? WHERE id=?", s.get(0), t);
        }
        audit.log(actor, "admin.set_staff", nick, "{\"position\":" + (code == null || code.isBlank() ? "null" : "\"" + code + "\"") + "}");
    }

    @Transactional
    public long adjustOrbit(UUID actor, String nick, long amount, String reason) {
        if (amount == 0 || Math.abs(amount) > 1_000_000_000L) throw bad("Сумма: ненулевая, не более 1 000 000 000");
        if (reason == null || reason.isBlank() || reason.length() > 200) throw bad("Укажите причину (до 200 символов)");
        UUID t = byNick(nick);
        guardChief(actor, t);
        long balance = amount > 0 ? economy.credit(t, amount, "admin_grant", "admin:" + UUID.randomUUID())
                                  : economy.debit(t, -amount, "admin_debit", "admin:" + UUID.randomUUID());
        audit.log(actor, "admin.orbit", nick, "{\"amount\":" + amount + ",\"reason\":" + quote(reason) + "}");
        return balance;
    }

    private static String quote(String s) { return "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", " ") + "\""; }

    @Transactional
    public void grantItem(UUID actor, String nick, String itemCode) {
        UUID t = byNick(nick);
        List<Object[]> it = jdbc.query("SELECT id, name FROM cosmetic_items WHERE code=?", (rs, i) -> new Object[]{rs.getLong(1), rs.getString(2)}, itemCode);
        if (it.isEmpty()) throw err(HttpStatus.NOT_FOUND, "not_found", "Предмет не найден");
        economy.lockBalance(t);   // тот же порядок блокировок, что при покупке: иначе одновременные выдача и покупка ждут друг друга
        jdbc.update("INSERT INTO account_items (account_id, item_id, price_paid) VALUES (?,?,0) ON CONFLICT DO NOTHING", t, it.get(0)[0]);
        activity.log(t, "purchase", "Получен предмет: " + it.get(0)[1]);
        audit.log(actor, "admin.grant_item", nick, "{\"item\":\"" + itemCode + "\"}");
    }

    @Transactional
    public void revokeItem(UUID actor, String nick, String itemCode) {
        UUID t = byNick(nick);
        jdbc.update("DELETE FROM account_equipped WHERE account_id=? AND item_id=(SELECT id FROM cosmetic_items WHERE code=?)", t, itemCode);
        int n = jdbc.update("DELETE FROM account_items WHERE account_id=? AND item_id=(SELECT id FROM cosmetic_items WHERE code=?)", t, itemCode);
        if (n == 0) throw err(HttpStatus.NOT_FOUND, "not_found", "У игрока нет этого предмета");
        audit.log(actor, "admin.revoke_item", nick, "{\"item\":\"" + itemCode + "\"}");
    }

    @Transactional
    public void setAccountStatus(UUID actor, String nick, String status) {
        if (!"active".equals(status) && !"disabled".equals(status)) throw bad("status: active или disabled");
        UUID t = byNick(nick);
        guardChief(actor, t);
        if (t.equals(actor)) throw bad("Нельзя отключить собственный аккаунт");
        jdbc.update("UPDATE accounts SET status=? WHERE id=?", status, t);
        if ("disabled".equals(status)) jdbc.update("UPDATE sessions SET revoked_at=now() WHERE account_id=? AND revoked_at IS NULL", t);
        audit.log(actor, "admin.account_status", nick, "{\"status\":\"" + status + "\"}");
    }

    // ================= роли и права =================
    public List<Map<String, Object>> roles() {
        List<Map<String, Object>> rows = jdbc.queryForList("SELECT code, name FROM roles ORDER BY code");
        for (Map<String, Object> r : rows) {
            r.put("permissions", jdbc.queryForList("SELECT rp.permission FROM role_permissions rp JOIN roles ro ON ro.id=rp.role_id WHERE ro.code=? ORDER BY 1", String.class, r.get("code")));
            r.put("members", jdbc.queryForList("SELECT a.nickname FROM account_roles ar JOIN roles ro ON ro.id=ar.role_id JOIN accounts a ON a.id=ar.account_id WHERE ro.code=? ORDER BY lower(a.nickname)", String.class, r.get("code")));
        }
        return rows;
    }

    private void checkRolePerms(UUID actor, Collection<String> wanted) {
        Set<String> mine = perms.of(actor);
        for (String p : wanted) {
            if (!Perm.ALL.containsKey(p)) throw bad("Неизвестное право: " + p);
            if (!mine.contains(p)) throw err(HttpStatus.FORBIDDEN, "forbidden", "Нельзя выдавать право, которого нет у вас: " + p);
        }
    }

    @Transactional
    public void saveRole(UUID actor, String code, String name, List<String> permissions, boolean create) {
        if (!CODE.matcher(code).matches()) throw bad("Код роли: 2-32 символа a-z, 0-9, _");
        checkRolePerms(actor, permissions);
        Short id;
        if (create) {
            try {
                id = jdbc.queryForObject("INSERT INTO roles (code, name) VALUES (?,?) RETURNING id", Short.class, code, name);
            } catch (DuplicateKeyException e) { throw err(HttpStatus.CONFLICT, "already_exists", "Роль с таким кодом уже есть"); }
        } else {
            List<Short> l = jdbc.query("SELECT id FROM roles WHERE code=?", (rs, i) -> rs.getShort(1), code);
            if (l.isEmpty()) throw err(HttpStatus.NOT_FOUND, "not_found", "Роль не найдена");
            id = l.get(0);
            // менять можно только роль, все права которой есть у вас
            checkRolePerms(actor, jdbc.queryForList("SELECT permission FROM role_permissions WHERE role_id=?", String.class, id));
            jdbc.update("UPDATE roles SET name=? WHERE id=?", name, id);
            jdbc.update("DELETE FROM role_permissions WHERE role_id=?", id);
        }
        for (String p : new LinkedHashSet<>(permissions)) jdbc.update("INSERT INTO role_permissions (role_id, permission) VALUES (?,?)", id, p);
        audit.log(actor, create ? "roles.create" : "roles.update", code, "{\"permissions\":" + quote(String.join(",", permissions)) + "}");
    }

    @Transactional
    public void deleteRole(UUID actor, String code) {
        List<Short> l = jdbc.query("SELECT id FROM roles WHERE code=?", (rs, i) -> rs.getShort(1), code);
        if (l.isEmpty()) throw err(HttpStatus.NOT_FOUND, "not_found", "Роль не найдена");
        checkRolePerms(actor, jdbc.queryForList("SELECT permission FROM role_permissions WHERE role_id=?", String.class, l.get(0)));
        jdbc.update("DELETE FROM roles WHERE id=?", l.get(0));
        audit.log(actor, "roles.delete", code);
    }

    @Transactional
    public void assignRole(UUID actor, String code, String nick, boolean add) {
        List<Short> l = jdbc.query("SELECT id FROM roles WHERE code=?", (rs, i) -> rs.getShort(1), code);
        if (l.isEmpty()) throw err(HttpStatus.NOT_FOUND, "not_found", "Роль не найдена");
        // выдавать/забирать роль можно, только если у вас есть все её права (нет повышения прав через чужие руки)
        checkRolePerms(actor, jdbc.queryForList("SELECT permission FROM role_permissions WHERE role_id=?", String.class, l.get(0)));
        UUID t = byNick(nick);
        guardChief(actor, t);
        if (add) jdbc.update("INSERT INTO account_roles (account_id, role_id, granted_by) VALUES (?,?,?) ON CONFLICT DO NOTHING", t, l.get(0), actor);
        else jdbc.update("DELETE FROM account_roles WHERE account_id=? AND role_id=?", t, l.get(0));
        audit.log(actor, add ? "roles.assign" : "roles.unassign", nick, "{\"role\":\"" + code + "\"}");
    }

    // ================= новости =================
    public List<Map<String, Object>> newsAll() {
        return jdbc.queryForList("SELECT n.id, n.kind, n.title, n.body, n.published, n.created_at, a.nickname AS author FROM news n LEFT JOIN accounts a ON a.id=n.author_id ORDER BY n.created_at DESC LIMIT 100");
    }

    public List<Map<String, Object>> newsPublic(int limit) {
        return jdbc.queryForList("SELECT id, kind, title, body, created_at FROM news WHERE published ORDER BY created_at DESC LIMIT ?", Math.max(1, Math.min(limit, 20)));
    }

    public void saveNews(UUID actor, Long id, Map<String, Object> b) {
        String kind = str(b, "kind", 8, true);
        if (!Set.of("news", "update", "event").contains(kind)) throw bad("kind: news, update или event");
        String title = str(b, "title", 120, true), body = str(b, "body", 10000, true);
        boolean published = bool(b, "published", true);
        if (id == null) jdbc.update("INSERT INTO news (kind, title, body, author_id, published) VALUES (?,?,?,?,?)", kind, title, body, actor, published);
        else if (jdbc.update("UPDATE news SET kind=?, title=?, body=?, published=? WHERE id=?", kind, title, body, published, id) == 0) throw err(HttpStatus.NOT_FOUND, "not_found", "Новость не найдена");
        audit.log(actor, id == null ? "news.create" : "news.update", title);
    }

    public void deleteNews(UUID actor, long id) {
        jdbc.update("DELETE FROM news WHERE id=?", id);
        audit.log(actor, "news.delete", "news#" + id);
    }

    // ================= магазин =================
    public List<Map<String, Object>> shopItems() {
        return jdbc.queryForList("SELECT code, name, description, type, price_orbit, active, sort_order, texture_png IS NOT NULL AS has_texture, image_data IS NOT NULL AS has_image, image_animated FROM cosmetic_items ORDER BY type, sort_order, name");
    }

    public void saveItem(UUID actor, String existingCode, Map<String, Object> b) {
        String code = existingCode != null ? existingCode : str(b, "code", 48, true);
        if (!CODE.matcher(code).matches() && !code.matches("^[a-z0-9_]{2,48}$")) throw bad("Код: a-z, 0-9, _");
        String type = str(b, "type", 16, true);
        if (!ITEM_TYPES.contains(type)) throw bad("Неизвестный тип предмета");
        String name = str(b, "name", 64, true), desc = str(b, "description", 255, false);
        long price = lng(b, "priceOrbit", true);
        if (price <= 0) throw bad("Цена должна быть больше 0");
        long sort = lng(b, "sortOrder", false) == null ? 0 : lng(b, "sortOrder", false);
        boolean active = bool(b, "active", true);
        if (existingCode == null) {
            try {
                jdbc.update("INSERT INTO cosmetic_items (code, name, description, type, price_orbit, sort_order, active) VALUES (?,?,?,?,?,?,?)", code, name, desc, type, price, sort, active);
            } catch (DuplicateKeyException e) { throw err(HttpStatus.CONFLICT, "already_exists", "Предмет с таким кодом уже есть"); }
        } else if (jdbc.update("UPDATE cosmetic_items SET name=?, description=?, type=?, price_orbit=?, sort_order=?, active=? WHERE code=?", name, desc, type, price, sort, active, code) == 0) {
            throw err(HttpStatus.NOT_FOUND, "not_found", "Предмет не найден");
        }
        audit.log(actor, existingCode == null ? "shop.item_create" : "shop.item_update", code);
    }

    public void setCapeTexture(UUID actor, String code, byte[] raw) {
        byte[] png = SkinService.normalizeCape(raw);
        if (jdbc.update("UPDATE cosmetic_items SET texture_png=?, texture_version=texture_version+1 WHERE code=? AND type='cape'", png, code) == 0)
            throw err(HttpStatus.NOT_FOUND, "not_found", "Плащ не найден (текстуру можно загрузить только для предмета типа cape)");
        audit.log(actor, "shop.cape_texture", code);
    }

    public void setItemImage(UUID actor, String code, byte[] raw) {
        ImageSupport.Detected d = ImageSupport.validate(raw, 512 * 1024, 2048);
        if (jdbc.update("UPDATE cosmetic_items SET image_data=?, image_type=?, image_animated=?, image_version=image_version+1 WHERE code=?", raw, d.type(), d.animated(), code) == 0)
            throw err(HttpStatus.NOT_FOUND, "not_found", "Предмет не найден");
        audit.log(actor, "shop.item_image", code, "{\"animated\":" + d.animated() + "}");
    }

    public void clearItemImage(UUID actor, String code) {
        jdbc.update("UPDATE cosmetic_items SET image_data=NULL, image_type=NULL, image_animated=false WHERE code=?", code);
        audit.log(actor, "shop.item_image_clear", code);
    }

    public List<Map<String, Object>> privilegesAdmin() {
        return jdbc.queryForList("SELECT code, display_name AS name, weight, color_from, color_via, color_to, nick_color, price_orbit, description FROM privileges ORDER BY weight");
    }

    /** Цвет в формате #RRGGBB; пустое значение = без цвета. */
    private static String color(Map<String, Object> b, String k) {
        String s = str(b, k, 7, false);
        if (s.isEmpty()) return null;
        if (!s.matches("^#[0-9a-fA-F]{6}$")) throw bad("Цвет «" + k + "»: формат #RRGGBB");
        return s.toUpperCase();
    }

    /** Новая привилегия: появляется в магазине (если указана цена), в выдаче игрокам и в фильтрах рангов. */
    public void createPrivilege(UUID actor, Map<String, Object> b) {
        String code = str(b, "code", 32, true).toLowerCase();
        if (!code.matches("^[a-z0-9_]{2,32}$")) throw bad("Код: a-z, 0-9, _ (2–32 символа)");
        if ("player".equals(code)) throw bad("Код «player» зарезервирован");
        String name = str(b, "name", 64, true);
        Long weight = lng(b, "weight", false);
        if (weight == null) {   // по умолчанию — выше всех существующих
            Integer max = jdbc.queryForObject("SELECT COALESCE(max(weight), 0) FROM privileges", Integer.class);
            weight = (long) (max == null ? 10 : max + 10);
        }
        if (weight < 1 || weight > 100000) throw bad("Уровень привилегии: от 1 до 100000 (чем больше, тем выше)");
        Long price = lng(b, "priceOrbit", false);
        if (price != null && price <= 0) throw bad("Цена должна быть больше 0 (пусто = не продаётся)");
        String desc = str(b, "description", 500, false);
        Integer exists = jdbc.queryForObject("SELECT count(*) FROM privileges WHERE code=?", Integer.class, code);
        if (exists != null && exists > 0) throw err(HttpStatus.CONFLICT, "exists", "Привилегия с таким кодом уже есть");
        jdbc.update("INSERT INTO privileges (code, display_name, weight, color_from, color_via, color_to, nick_color, price_orbit, description) VALUES (?,?,?,?,?,?,?,?,?)",
                code, name, weight, color(b, "colorFrom"), color(b, "colorVia"), color(b, "colorTo"), color(b, "nickColor"), price, desc);
        audit.log(actor, "shop.privilege_create", code, "{\"name\":\"" + name.replace("\"", "") + "\",\"weight\":" + weight + "}");
    }

    public void savePrivilege(UUID actor, String code, Map<String, Object> b) {
        Long price = lng(b, "priceOrbit", false);
        if (price != null && price <= 0) throw bad("Цена должна быть больше 0 (пусто = не продаётся)");
        String desc = str(b, "description", 500, false);
        if (jdbc.update("UPDATE privileges SET price_orbit=?, description=? WHERE code=?", price, desc, code) == 0) throw err(HttpStatus.NOT_FOUND, "not_found", "Привилегия не найдена");
        if (b.containsKey("name")) {   // название и цвета (из формы редактирования привилегии)
            jdbc.update("UPDATE privileges SET display_name=?, color_from=?, color_via=?, color_to=?, nick_color=? WHERE code=?",
                    str(b, "name", 64, true), color(b, "colorFrom"), color(b, "colorVia"), color(b, "colorTo"), color(b, "nickColor"), code);
        }
        audit.log(actor, "shop.privilege_price", code, "{\"price\":" + price + "}");
    }

    public List<Map<String, Object>> packages() {
        return jdbc.queryForList("SELECT code, name, orbit_amount, bonus_orbit, price_minor, currency, active, sort_order FROM orbit_packages ORDER BY sort_order, price_minor");
    }

    public void savePackage(UUID actor, String existing, Map<String, Object> b) {
        String code = existing != null ? existing : str(b, "code", 48, true);
        if (!code.matches("^[a-z0-9_]{2,48}$")) throw bad("Код: a-z, 0-9, _");
        String name = str(b, "name", 64, true);
        long amount = lng(b, "orbitAmount", true), bonus = lng(b, "bonusOrbit", false) == null ? 0 : lng(b, "bonusOrbit", false), price = lng(b, "priceMinor", true);
        String cur = str(b, "currency", 3, true).toUpperCase();
        if (amount <= 0 || bonus < 0 || price <= 0 || !cur.matches("^[A-Z]{3}$")) throw bad("Проверьте значения: количество и цена > 0, валюта из 3 букв");
        long sort = lng(b, "sortOrder", false) == null ? 0 : lng(b, "sortOrder", false);
        boolean active = bool(b, "active", true);
        if (existing == null) {
            try { jdbc.update("INSERT INTO orbit_packages (code, name, orbit_amount, bonus_orbit, price_minor, currency, sort_order, active) VALUES (?,?,?,?,?,?,?,?)", code, name, amount, bonus, price, cur, sort, active); }
            catch (DuplicateKeyException e) { throw err(HttpStatus.CONFLICT, "already_exists", "Пакет с таким кодом уже есть"); }
        } else if (jdbc.update("UPDATE orbit_packages SET name=?, orbit_amount=?, bonus_orbit=?, price_minor=?, currency=?, sort_order=?, active=? WHERE code=?", name, amount, bonus, price, cur, sort, active, code) == 0) {
            throw err(HttpStatus.NOT_FOUND, "not_found", "Пакет не найден");
        }
        audit.log(actor, existing == null ? "shop.package_create" : "shop.package_update", code);
    }

    public Map<String, String> settings() {
        Map<String, String> m = new LinkedHashMap<>();
        jdbc.query("SELECT key, value FROM settings ORDER BY key", rs -> { m.put(rs.getString(1), rs.getString(2)); });
        return m;
    }

    public void saveSetting(UUID actor, String key, String value) {
        if (!SETTINGS.contains(key)) throw bad("Неизвестная настройка");
        try { if (Long.parseLong(value.trim()) < 0) throw bad("Значение не может быть отрицательным"); } catch (NumberFormatException e) { throw bad("Значение должно быть числом"); }
        jdbc.update("INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()", key, value.trim());
        audit.log(actor, "settings.update", key, "{\"value\":" + quote(value.trim()) + "}");
    }

    // ================= экономика =================
    public List<Map<String, Object>> orders(int page) {
        return jdbc.queryForList("""
                SELECT o.id::text AS ref, a.nickname, p.name AS package, o.orbit_total, o.amount_minor, o.currency, o.status, o.created_at, o.paid_at
                FROM payment_orders o JOIN accounts a ON a.id=o.account_id JOIN orbit_packages p ON p.id=o.package_id
                ORDER BY o.created_at DESC LIMIT 25 OFFSET ?""", Math.max(0, page) * 25L);
    }

    public List<Map<String, Object>> transactions(String nick, int page) {
        String q = nick == null ? "" : nick.trim();
        return jdbc.queryForList("""
                SELECT a.nickname, t.amount, t.balance_after, t.kind, t.created_at FROM orbit_transactions t JOIN accounts a ON a.id=t.account_id
                WHERE (?='' OR lower(a.nickname)=lower(?)) ORDER BY t.created_at DESC, t.id DESC LIMIT 25 OFFSET ?""", q, q, Math.max(0, page) * 25L);
    }

    // ================= достижения / сезоны =================
    public List<Map<String, Object>> achievementsAll() {
        return jdbc.queryForList("SELECT code, name, description, rarity, category, secret, icon, stat_mode, stat_key, threshold, active FROM achievements ORDER BY category, id");
    }

    public void saveAchievement(UUID actor, String existing, Map<String, Object> b) {
        String code = existing != null ? existing : str(b, "code", 48, true);
        if (!code.matches("^[a-z0-9_]{2,48}$")) throw bad("Код: a-z, 0-9, _");
        String name = str(b, "name", 80, true), desc = str(b, "description", 300, false);
        String rarity = str(b, "rarity", 10, true), category = str(b, "category", 16, true);
        if (!Set.of("common", "rare", "epic", "legendary").contains(rarity)) throw bad("rarity: common, rare, epic, legendary");
        if (!Set.of("general", "bedwars", "skywars", "murdermystery", "anarchy", "vanilla", "social", "seasonal").contains(category)) throw bad("Неизвестная категория");
        String icon = str(b, "icon", 8, false); if (icon.isEmpty()) icon = "🏆";
        String statMode = str(b, "statMode", 24, false), statKey = str(b, "statKey", 32, false);
        Long threshold = lng(b, "threshold", false);
        boolean auto = !statMode.isEmpty() || !statKey.isEmpty() || threshold != null;
        if (auto) {
            if (statMode.isEmpty() || statKey.isEmpty() || threshold == null || threshold <= 0) throw bad("Для автоматического условия нужны statMode, statKey и threshold > 0");
            if (!"*".equals(statMode) && !StatsService.MODES.contains(statMode)) throw bad("statMode: * или код режима");
            if (!statKey.matches("^[a-z0-9_]{1,32}$")) throw bad("statKey: a-z, 0-9, _");
        }
        boolean secret = bool(b, "secret", false), active = bool(b, "active", true);
        if (existing == null) {
            try {
                jdbc.update("INSERT INTO achievements (code, name, description, rarity, category, secret, icon, stat_mode, stat_key, threshold, active) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                        code, name, desc, rarity, category, secret, icon, auto ? statMode : null, auto ? statKey : null, auto ? threshold : null, active);
            } catch (DuplicateKeyException e) { throw err(HttpStatus.CONFLICT, "already_exists", "Достижение с таким кодом уже есть"); }
        } else if (jdbc.update("UPDATE achievements SET name=?, description=?, rarity=?, category=?, secret=?, icon=?, stat_mode=?, stat_key=?, threshold=?, active=? WHERE code=?",
                name, desc, rarity, category, secret, icon, auto ? statMode : null, auto ? statKey : null, auto ? threshold : null, active, code) == 0) {
            throw err(HttpStatus.NOT_FOUND, "not_found", "Достижение не найдено");
        }
        audit.log(actor, existing == null ? "achievements.create" : "achievements.update", code);
    }

    public void deleteAchievement(UUID actor, String code) {
        jdbc.update("DELETE FROM achievements WHERE code=?", code);
        audit.log(actor, "achievements.delete", code);
    }

    @Transactional
    public void grantAchievement(UUID actor, String code, String nick) {
        List<Object[]> a = jdbc.query("SELECT id, name FROM achievements WHERE code=?", (rs, i) -> new Object[]{rs.getLong(1), rs.getString(2)}, code);
        if (a.isEmpty()) throw err(HttpStatus.NOT_FOUND, "not_found", "Достижение не найдено");
        UUID t = byNick(nick);
        if (!achievements.grant(t, (Long) a.get(0)[0], (String) a.get(0)[1])) throw err(HttpStatus.CONFLICT, "already_granted", "Достижение уже получено");
        audit.log(actor, "achievements.grant", nick, "{\"achievement\":\"" + code + "\"}");
    }

    public List<Map<String, Object>> seasons() { return jdbc.queryForList("SELECT id, name, starts_at, ends_at FROM seasons ORDER BY starts_at DESC"); }

    public void saveSeason(UUID actor, String name, Instant start, Instant end) {
        if (name == null || name.isBlank() || name.length() > 64) throw bad("Название сезона: до 64 символов");
        if (start == null || end == null || !end.isAfter(start)) throw bad("Конец сезона должен быть позже начала");
        jdbc.update("INSERT INTO seasons (name, starts_at, ends_at) VALUES (?,?,?)", name.trim(), java.sql.Timestamp.from(start), java.sql.Timestamp.from(end));
        audit.log(actor, "seasons.create", name);
    }

    public void deleteSeason(UUID actor, int id) {
        jdbc.update("DELETE FROM seasons WHERE id=?", id);
        audit.log(actor, "seasons.delete", "season#" + id);
    }

    public void auditGuild(UUID actor, String name) { audit.log(actor, "guilds.delete", name); }

    // ================= аналитика / аудит =================
    public Map<String, Object> analytics() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("accounts", jdbc.queryForObject("SELECT count(*) FROM accounts WHERE email_verified_at IS NOT NULL", Long.class));
        long online = 0;
        for (String mode : StatsService.MODES) {
            String v = redis.opsForValue().get("osmic:online:" + mode);
            try { if (v != null) online += Long.parseLong(v.trim()); } catch (NumberFormatException ignored) { }
        }
        m.put("onlineNow", online);
        m.put("guilds", jdbc.queryForObject("SELECT count(*) FROM guilds", Long.class));
        m.put("forumTopics", jdbc.queryForObject("SELECT count(*) FROM forum_topics WHERE NOT deleted", Long.class));
        m.put("forumPosts", jdbc.queryForObject("SELECT count(*) FROM forum_posts WHERE NOT deleted", Long.class));
        m.put("activePunishments", jdbc.queryForObject("SELECT count(*) FROM punishments WHERE revoked_at IS NULL AND type IN ('ban','mute') AND (expires_at IS NULL OR expires_at > now())", Long.class));
        m.put("registrationsPerDay", jdbc.queryForList("SELECT (created_at AT TIME ZONE 'UTC')::date AS day, count(*) AS count FROM accounts WHERE created_at >= now() - interval '14 days' GROUP BY 1 ORDER BY 1"));
        m.put("purchasesPerDay", jdbc.queryForList("SELECT (created_at AT TIME ZONE 'UTC')::date AS day, count(*) AS count, COALESCE(sum(-amount),0) AS orbit_spent FROM orbit_transactions WHERE amount < 0 AND kind IN ('purchase','privilege','nickname_change') AND created_at >= now() - interval '14 days' GROUP BY 1 ORDER BY 1"));
        m.put("popularModes", jdbc.queryForList("SELECT mode, count(*) AS matches FROM matches WHERE finished_at >= now() - interval '30 days' GROUP BY mode ORDER BY 2 DESC"));
        m.put("activeAccountsPerDay", jdbc.queryForList("SELECT (m.finished_at AT TIME ZONE 'UTC')::date AS day, count(DISTINCT mp.account_id) AS count FROM match_players mp JOIN matches m ON m.id=mp.match_id WHERE m.finished_at >= now() - interval '14 days' GROUP BY 1 ORDER BY 1"));
        m.put("rankDistribution", jdbc.queryForList("SELECT display_name AS rank, kind, count(*) AS count FROM account_ranks GROUP BY display_name, kind ORDER BY 3 DESC"));
        return m;
    }

    public List<Map<String, Object>> auditLog(String prefix, int page) {
        String p = prefix == null ? "" : prefix.trim();
        String like = p.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
        return jdbc.queryForList("""
                SELECT l.created_at, a.nickname AS actor, l.action, l.target, l.details::text AS details, l.ip
                FROM audit_log l LEFT JOIN accounts a ON a.id=l.actor_account_id
                WHERE (?='' OR l.action LIKE ? ESCAPE '\\') ORDER BY l.id DESC LIMIT 50 OFFSET ?""", p, like, Math.max(0, page) * 50L);
    }
}
