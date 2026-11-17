package net.osmic.backend.admin;

import java.util.LinkedHashMap;
import java.util.Map;

/** Каталог прав админ-панели. Назначаются через роли (roles.manage). */
public final class Perm {
    private Perm() {}
    public static final String ACCESS = "admin.access";
    public static final String PLAYERS_VIEW = "players.view";
    public static final String PLAYERS_PRIVILEGE = "players.privilege";
    public static final String PLAYERS_ORBIT = "players.orbit";
    public static final String STAFF_ASSIGN = "staff.assign";
    public static final String PUNISH = "punish.manage";
    public static final String ROLES = "roles.manage";
    public static final String NEWS = "news.manage";
    public static final String SHOP = "shop.manage";
    public static final String ECONOMY = "economy.view";
    public static final String FORUM_MOD = "forum.moderate";
    public static final String FORUM_MANAGE = "forum.manage";
    public static final String ACHIEVEMENTS = "achievements.manage";
    public static final String SEASONS = "seasons.manage";
    public static final String ANALYTICS = "analytics.view";
    public static final String AUDIT = "audit.view";
    public static final String GUILDS = "guilds.manage";

    public static final Map<String, String> ALL = new LinkedHashMap<>();
    static {
        ALL.put(ACCESS, "Доступ в админ-панель");
        ALL.put(PLAYERS_VIEW, "Просмотр игроков и их данных");
        ALL.put(PLAYERS_PRIVILEGE, "Выдача привилегий");
        ALL.put(PLAYERS_ORBIT, "Изменение баланса ORBIT и выдача косметики");
        ALL.put(STAFF_ASSIGN, "Назначение должностей персонала");
        ALL.put(PUNISH, "Наказания игроков");
        ALL.put(ROLES, "Управление ролями и правами");
        ALL.put(NEWS, "Новости");
        ALL.put(SHOP, "Магазин, привилегии, пакеты ORBIT, настройки экономики");
        ALL.put(ECONOMY, "Просмотр заказов и транзакций");
        ALL.put(FORUM_MOD, "Модерация форума");
        ALL.put(FORUM_MANAGE, "Структура форума");
        ALL.put(ACHIEVEMENTS, "Достижения");
        ALL.put(SEASONS, "Сезоны");
        ALL.put(ANALYTICS, "Аналитика");
        ALL.put(AUDIT, "Журнал аудита");
        ALL.put(GUILDS, "Управление гильдиями");
    }
}
