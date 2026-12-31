package net.osmic.backend.economy;

import java.util.List;
import java.util.UUID;
import net.osmic.backend.activity.ActivityService;
import net.osmic.backend.common.ApiException;
import net.osmic.backend.common.AuditService;
import net.osmic.backend.economy.EconomyDtos.BuyoutDto;
import net.osmic.backend.economy.EconomyDtos.BuyoutOverview;
import net.osmic.backend.economy.EconomyDtos.ItemDto;
import net.osmic.backend.economy.EconomyDtos.PrivilegeItemDto;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ShopService {
    private static final UUID NOBODY = new UUID(0, 0);
    private final JdbcTemplate jdbc;
    private final EconomyService economy;
    private final ActivityService activity;
    private final AuditService audit;

    public ShopService(JdbcTemplate jdbc, EconomyService economy, ActivityService activity, AuditService audit) {
        this.jdbc = jdbc; this.economy = economy; this.activity = activity; this.audit = audit;
    }

    public List<ItemDto> items(UUID viewer, String type) {
        UUID v = viewer == null ? NOBODY : viewer;
        String t = type == null ? "" : type;
        return jdbc.query("""
                SELECT i.code, i.name, i.description, i.type, i.price_orbit,
                       (ai.account_id IS NOT NULL) AS owned, (eq.item_id IS NOT NULL) AS equipped,
                       CASE WHEN i.texture_png IS NULL THEN NULL ELSE i.texture_version END AS tex,
                       CASE WHEN i.image_data IS NULL THEN NULL ELSE i.image_version END AS img, i.image_animated
                FROM cosmetic_items i
                LEFT JOIN account_items ai ON ai.item_id=i.id AND ai.account_id=?
                LEFT JOIN account_equipped eq ON eq.item_id=i.id AND eq.account_id=?
                WHERE i.active AND (?='' OR i.type=?)
                ORDER BY i.type, i.sort_order, i.name""",
                (rs, i) -> {
                    int tv = rs.getInt(8);
                    Integer tex = rs.wasNull() ? null : tv;
                    int iv = rs.getInt(9);
                    Integer img = rs.wasNull() ? null : iv;
                    return new ItemDto(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4),
                            rs.getLong(5), rs.getBoolean(6), rs.getBoolean(7), tex, img, rs.getBoolean(10));
                },
                v, v, t, t);
    }

    /**
     * Цена берётся из БД. Двойной клик и параллельные запросы списывают один раз: аккаунт заблокирован,
     * владение проверяется после блокировки + PK на владение. Ключ журнала уникален для каждой покупки:
     * после отзыва предмета администратором его можно купить снова, старые записи журнала остаются.
     */
    @Transactional
    public void purchase(UUID account, String code) {
        List<Object[]> item = jdbc.query("SELECT id, price_orbit, name FROM cosmetic_items WHERE code=? AND active",
                (rs, i) -> new Object[]{rs.getLong(1), rs.getLong(2), rs.getString(3)}, code);
        if (item.isEmpty()) throw new ApiException(HttpStatus.NOT_FOUND, "not_found", "Товар не найден");
        long itemId = (Long) item.get(0)[0], price = (Long) item.get(0)[1];

        economy.lockBalance(account);   // сериализует параллельные запросы одного аккаунта
        Integer owned = jdbc.queryForObject("SELECT count(*) FROM account_items WHERE account_id=? AND item_id=?",
                Integer.class, account, itemId);
        if (owned != null && owned > 0) throw new ApiException(HttpStatus.CONFLICT, "already_owned", "Товар уже куплен");

        economy.debit(account, price, "purchase", "purchase:" + account + ":" + itemId + ":" + UUID.randomUUID());
        jdbc.update("INSERT INTO account_items (account_id, item_id, price_paid) VALUES (?,?,?)", account, itemId, price);
        activity.log(account, "purchase", "Покупка: " + item.get(0)[2]);
    }

    @Transactional
    public void equip(UUID account, String code) {
        List<Object[]> item = jdbc.query("SELECT id, type FROM cosmetic_items WHERE code=? AND active",
                (rs, i) -> new Object[]{rs.getLong(1), rs.getString(2)}, code);
        if (item.isEmpty()) throw new ApiException(HttpStatus.NOT_FOUND, "not_found", "Товар не найден");
        long itemId = (Long) item.get(0)[0];
        String type = (String) item.get(0)[1];
        Integer owned = jdbc.queryForObject("SELECT count(*) FROM account_items WHERE account_id=? AND item_id=?",
                Integer.class, account, itemId);
        if (owned == null || owned == 0) throw new ApiException(HttpStatus.FORBIDDEN, "not_owned", "Сначала купите этот предмет");
        jdbc.update("""
                INSERT INTO account_equipped (account_id, type, item_id) VALUES (?,?,?)
                ON CONFLICT (account_id, type) DO UPDATE SET item_id=EXCLUDED.item_id""", account, type, itemId);
    }

    public void unequip(UUID account, String code) {
        jdbc.update("DELETE FROM account_equipped WHERE account_id=? AND item_id=(SELECT id FROM cosmetic_items WHERE code=?)",
                account, code);
    }

    /** PNG-текстура плаща или null. */
    public byte[] capeTexture(String code) {
        List<byte[]> r = jdbc.query("SELECT texture_png FROM cosmetic_items WHERE code=? AND type='cape' AND active AND texture_png IS NOT NULL",
                (rs, i) -> rs.getBytes(1), code);
        return r.isEmpty() ? null : r.get(0);
    }

    // ---------- привилегии ----------
    public List<PrivilegeItemDto> privileges(UUID viewer) {
        UUID v = viewer == null ? NOBODY : viewer;
        return jdbc.query("""
                SELECT p.code, p.display_name, p.description, p.price_orbit, p.color_from, p.color_via, p.color_to, p.nick_color,
                       p.weight <= COALESCE((SELECT cp.weight FROM accounts a JOIN privileges cp ON cp.id=a.privilege_id WHERE a.id=?), -1) AS owned,
                       p.id = (SELECT a.privilege_id FROM accounts a WHERE a.id=? AND a.staff_position_id IS NULL) AS cur
                FROM privileges p WHERE p.price_orbit IS NOT NULL ORDER BY p.weight""",
                (rs, i) -> new PrivilegeItemDto(rs.getString(1), rs.getString(2), rs.getString(3), rs.getLong(4),
                        rs.getString(5), rs.getString(6), rs.getString(7), rs.getString(8), rs.getBoolean(9), rs.getBoolean(10)),
                v, v);
    }

    /**
     * Покупка привилегии. Только повышение: нельзя купить привилегию ниже или равную текущей.
     * Доплата за апгрейд (зачёт стоимости текущей) НЕ реализована: списывается полная цена выбранной привилегии.
     */
    @Transactional
    public void purchasePrivilege(UUID account, String code) {
        List<Object[]> t = jdbc.query("SELECT id, weight, price_orbit, display_name FROM privileges WHERE code=? AND price_orbit IS NOT NULL",
                (rs, i) -> new Object[]{rs.getLong(1), rs.getInt(2), rs.getLong(3), rs.getString(4)}, code);
        if (t.isEmpty()) throw new ApiException(HttpStatus.NOT_FOUND, "not_found", "Привилегия не продаётся");
        long id = (Long) t.get(0)[0], price = (Long) t.get(0)[2];
        int weight = (Integer) t.get(0)[1];

        economy.lockBalance(account);
        Integer current = jdbc.queryForObject("SELECT p.weight FROM accounts a JOIN privileges p ON p.id=a.privilege_id WHERE a.id=?", Integer.class, account);
        if (current != null && current >= weight)
            throw new ApiException(HttpStatus.CONFLICT, "not_an_upgrade", "У вас уже есть эта или более высокая привилегия");

        economy.debit(account, price, "privilege", "privilege:" + account + ":" + id + ":" + java.util.UUID.randomUUID());
        jdbc.update("UPDATE accounts SET privilege_id=? WHERE id=?", id, account);
        activity.log(account, "privilege", "Получена привилегия " + t.get(0)[3]);
        audit.log(account, "shop.privilege_purchase", (String) t.get(0)[3]);
    }

    /** {байты, тип, версия} картинки предмета или null. */
    public Object[] itemImage(String code) {
        List<Object[]> r = jdbc.query("SELECT image_data, image_type, image_version FROM cosmetic_items WHERE code=? AND active AND image_data IS NOT NULL",
                (rs, i) -> new Object[]{rs.getBytes(1), rs.getString(2), rs.getInt(3)}, code);
        return r.isEmpty() ? null : r.get(0);
    }

    // ---------- разбан / размут за ORBIT ----------
    private long setting(String key) {
        List<String> r = jdbc.query("SELECT value FROM settings WHERE key=?", (rs, i) -> rs.getString(1), key);
        try { return r.isEmpty() ? 0 : Long.parseLong(r.get(0).trim()); } catch (NumberFormatException e) { return 0; }
    }

    private static final String ACTIVE = "revoked_at IS NULL AND type IN ('ban','mute') AND (expires_at IS NULL OR expires_at > now())";

    public BuyoutOverview buyouts(UUID account) {
        long unban = setting("unban_cost"), unmute = setting("unmute_cost");
        boolean unbanOn = setting("unban_enabled") == 1, unmuteOn = setting("unmute_enabled") == 1;
        List<BuyoutDto> items = jdbc.query("SELECT id, type, reason, scope, expires_at, no_buyout FROM punishments WHERE account_id=? AND " + ACTIVE + " ORDER BY issued_at DESC",
                (rs, i) -> {
                    String type = rs.getString(2);
                    boolean ban = "ban".equals(type);
                    long cost = ban ? unban : unmute;
                    boolean on = ban ? unbanOn : unmuteOn;
                    boolean no = rs.getBoolean(6);
                    String note = no ? "Для этого наказания выкуп запрещён" : (!on || cost <= 0) ? "Сейчас не продаётся" : null;
                    return new BuyoutDto(rs.getLong(1), type, rs.getString(3), rs.getString(4),
                            rs.getTimestamp(5) == null ? null : rs.getTimestamp(5).toInstant(), note == null, note);
                }, account);
        return new BuyoutOverview(unban, unbanOn, unmute, unmuteOn, items);
    }

    /** Выкуп: цена из настроек (не от клиента), наказание снимается в той же транзакции, что и списание. */
    @Transactional
    public void buyout(UUID account, long punishmentId) {
        economy.lockBalance(account);
        List<Object[]> p = jdbc.query("SELECT type, no_buyout FROM punishments WHERE id=? AND account_id=? AND " + ACTIVE + " FOR UPDATE",
                (rs, i) -> new Object[]{rs.getString(1), rs.getBoolean(2)}, punishmentId, account);
        if (p.isEmpty()) throw new ApiException(HttpStatus.NOT_FOUND, "not_found", "Активное наказание не найдено");
        if ((Boolean) p.get(0)[1]) throw new ApiException(HttpStatus.FORBIDDEN, "no_buyout", "Для этого наказания выкуп запрещён");
        String type = (String) p.get(0)[0];
        boolean ban = "ban".equals(type);
        long cost = setting(ban ? "unban_cost" : "unmute_cost");
        if (cost <= 0 || setting(ban ? "unban_enabled" : "unmute_enabled") != 1)
            throw new ApiException(HttpStatus.FORBIDDEN, "buyout_disabled", "Сейчас не продаётся");
        economy.debit(account, cost, "ban".equals(type) ? "unban" : "unmute", "buyout:" + punishmentId);
        jdbc.update("UPDATE punishments SET revoked_at=now(), bought_out=true WHERE id=?", punishmentId);
        activity.log(account, "purchase", "ban".equals(type) ? "Куплен разбан" : "Куплен размут");
        audit.log(account, "shop.buyout", type + "#" + punishmentId);
    }
}
