package net.osmic.backend.economy;

import java.time.Duration;
import java.util.List;
import java.util.UUID;
import net.osmic.backend.activity.ActivityService;
import net.osmic.backend.common.ApiException;
import net.osmic.backend.common.RateLimiter;
import net.osmic.backend.economy.EconomyDtos.CapeInfo;
import net.osmic.backend.profile.SkinService;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Плащ как на VimeWorld: «право на плащ» покупается ОДИН раз, после этого игрок бесконечно меняет плащ,
 * загружая любую текстуру 64x32. Цена берётся из настроек (cape_price), задаётся в админ-панели.
 */
@Service
public class CapeService {
    private final JdbcTemplate jdbc;
    private final EconomyService economy;
    private final ActivityService activity;
    private final RateLimiter limiter;

    public CapeService(JdbcTemplate jdbc, EconomyService economy, ActivityService activity, RateLimiter limiter) {
        this.jdbc = jdbc; this.economy = economy; this.activity = activity; this.limiter = limiter;
    }

    private long price() {
        List<String> r = jdbc.query("SELECT value FROM settings WHERE key='cape_price'", (rs, i) -> rs.getString(1));
        try { return r.isEmpty() ? 0 : Long.parseLong(r.get(0).trim()); } catch (NumberFormatException e) { return 0; }
    }

    public CapeInfo info(UUID acc) {
        List<Object[]> r = jdbc.query("SELECT png IS NOT NULL, version FROM account_capes WHERE account_id=?",
                (rs, i) -> new Object[]{rs.getBoolean(1), rs.getInt(2)}, acc);
        if (r.isEmpty()) return new CapeInfo(price(), false, false, null);
        boolean has = (Boolean) r.get(0)[0];
        return new CapeInfo(price(), true, has, has ? (Integer) r.get(0)[1] : null);
    }

    @Transactional
    public void purchase(UUID acc) {
        economy.lockBalance(acc);   // сериализует повторные нажатия
        Integer owned = jdbc.queryForObject("SELECT count(*) FROM account_capes WHERE account_id=?", Integer.class, acc);
        if (owned != null && owned > 0) throw new ApiException(HttpStatus.CONFLICT, "already_owned", "Плащ уже куплен");
        long price = price();
        if (price <= 0) throw new ApiException(HttpStatus.FORBIDDEN, "not_for_sale", "Плащи пока не продаются");
        economy.debit(acc, price, "cape", "cape:" + acc);
        jdbc.update("INSERT INTO account_capes (account_id, price_paid) VALUES (?,?)", acc, price);
        activity.log(acc, "purchase", "Куплен плащ");
    }

    @Transactional
    public void upload(UUID acc, byte[] raw) {
        Integer owned = jdbc.queryForObject("SELECT count(*) FROM account_capes WHERE account_id=?", Integer.class, acc);
        if (owned == null || owned == 0) throw new ApiException(HttpStatus.FORBIDDEN, "not_owned", "Сначала купите плащ");
        limiter.check("capeupload:" + acc, 20, Duration.ofHours(1));
        byte[] png = SkinService.normalizeCape(raw);   // только настоящий PNG 64x32, метаданные удаляются
        jdbc.update("UPDATE account_capes SET png=?, version=version+1, updated_at=now() WHERE account_id=?", png, acc);
    }

    public void remove(UUID acc) { jdbc.update("UPDATE account_capes SET png=NULL, updated_at=now() WHERE account_id=?", acc); }

    /** {байты, версия} или null. */
    public Object[] publicCape(UUID acc) {
        List<Object[]> r = jdbc.query("SELECT png, version FROM account_capes WHERE account_id=? AND png IS NOT NULL",
                (rs, i) -> new Object[]{rs.getBytes(1), rs.getInt(2)}, acc);
        return r.isEmpty() ? null : r.get(0);
    }
}
