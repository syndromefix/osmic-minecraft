package net.osmic.backend.admin;

import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import net.osmic.backend.auth.Viewers;
import net.osmic.backend.common.ApiException;
import net.osmic.backend.forum.ForumDtos.ReportDto;
import net.osmic.backend.forum.ForumService;
import net.osmic.backend.guild.GuildService;
import net.osmic.backend.profile.ProfileDtos.PageDto;
import net.osmic.backend.stats.PunishmentService;
import net.osmic.backend.stats.PunishmentService.AdminPunishment;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import static net.osmic.backend.admin.Body.*;

/** Админ-панель. Каждый метод проверяет вход в панель (admin.access) и конкретное право, действия пишутся в журнал аудита. */
@RestController
@RequestMapping("/api/v1")
public class AdminController {
    private final AdminService admin;
    private final PermissionService perms;
    private final PunishmentService punishments;
    private final ForumService forum;
    private final GuildService guilds;
    private final Viewers viewers;

    public AdminController(AdminService admin, PermissionService perms, PunishmentService punishments, ForumService forum, GuildService guilds, Viewers viewers) {
        this.admin = admin; this.perms = perms; this.punishments = punishments; this.forum = forum; this.guilds = guilds; this.viewers = viewers;
    }

    private UUID need(HttpServletRequest req, String perm) {
        UUID id = viewers.require(req);
        perms.admin(id, perm);
        return id;
    }

    private static Instant instant(Map<String, Object> b, String k) {
        try { return Instant.parse(str(b, k, 40, true)); } catch (DateTimeParseException e) { throw bad("Некорректная дата: " + k); }
    }

    // ---------- публичное ----------
    @GetMapping("/news")
    public List<Map<String, Object>> news(@RequestParam(defaultValue = "6") int limit) { return admin.newsPublic(limit); }

    // ---------- кто я в панели ----------
    @GetMapping("/admin/me")
    public Map<String, Object> me(HttpServletRequest req) {
        UUID id = viewers.require(req);
        return Map.of("permissions", perms.of(id).stream().sorted().toList(), "chief", perms.isChief(id), "catalog", Perm.ALL);
    }

    // ---------- игроки ----------
    @GetMapping("/admin/players")
    public List<Map<String, Object>> players(@RequestParam(required = false) String query, HttpServletRequest req) {
        need(req, Perm.PLAYERS_VIEW); return admin.players(query);
    }

    @PostMapping("/admin/players/{nick}/privilege")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void privilege(@PathVariable String nick, @RequestBody Map<String, Object> b, HttpServletRequest req) {
        admin.setPrivilege(need(req, Perm.PLAYERS_PRIVILEGE), nick, str(b, "code", 32, true));
    }

    @PostMapping("/admin/players/{nick}/staff")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void staff(@PathVariable String nick, @RequestBody Map<String, Object> b, HttpServletRequest req) {
        admin.setStaff(need(req, Perm.STAFF_ASSIGN), nick, str(b, "code", 32, false));
    }

    @PostMapping("/admin/players/{nick}/orbit")
    public Map<String, Object> orbit(@PathVariable String nick, @RequestBody Map<String, Object> b, HttpServletRequest req) {
        long balance = admin.adjustOrbit(need(req, Perm.PLAYERS_ORBIT), nick, lng(b, "amount", true), str(b, "reason", 200, true));
        return Map.of("balance", balance);
    }

    @PostMapping("/admin/players/{nick}/grant-item")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void grantItem(@PathVariable String nick, @RequestBody Map<String, Object> b, HttpServletRequest req) {
        admin.grantItem(need(req, Perm.PLAYERS_ORBIT), nick, str(b, "itemCode", 48, true));
    }

    @PostMapping("/admin/players/{nick}/revoke-item")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revokeItem(@PathVariable String nick, @RequestBody Map<String, Object> b, HttpServletRequest req) {
        admin.revokeItem(need(req, Perm.PLAYERS_ORBIT), nick, str(b, "itemCode", 48, true));
    }

    @PostMapping("/admin/players/{nick}/status")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void status(@PathVariable String nick, @RequestBody Map<String, Object> b, HttpServletRequest req) {
        admin.setAccountStatus(need(req, Perm.PUNISH), nick, str(b, "status", 10, true));
    }

    // ---------- роли и права ----------
    @GetMapping("/admin/roles")
    public List<Map<String, Object>> roles(HttpServletRequest req) { need(req, Perm.ROLES); return admin.roles(); }

    @PostMapping("/admin/roles")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void createRole(@RequestBody Map<String, Object> b, HttpServletRequest req) {
        admin.saveRole(need(req, Perm.ROLES), str(b, "code", 32, true), str(b, "name", 64, true), list(b, "permissions"), true);
    }

    @PutMapping("/admin/roles/{code}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void updateRole(@PathVariable String code, @RequestBody Map<String, Object> b, HttpServletRequest req) {
        admin.saveRole(need(req, Perm.ROLES), code, str(b, "name", 64, true), list(b, "permissions"), false);
    }

    @DeleteMapping("/admin/roles/{code}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteRole(@PathVariable String code, HttpServletRequest req) { admin.deleteRole(need(req, Perm.ROLES), code); }

    @PostMapping("/admin/roles/{code}/members/{nick}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void addMember(@PathVariable String code, @PathVariable String nick, HttpServletRequest req) { admin.assignRole(need(req, Perm.ROLES), code, nick, true); }

    @DeleteMapping("/admin/roles/{code}/members/{nick}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeMember(@PathVariable String code, @PathVariable String nick, HttpServletRequest req) { admin.assignRole(need(req, Perm.ROLES), code, nick, false); }

    // ---------- новости ----------
    @GetMapping("/admin/news")
    public List<Map<String, Object>> newsAll(HttpServletRequest req) { need(req, Perm.NEWS); return admin.newsAll(); }

    @PostMapping("/admin/news")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void createNews(@RequestBody Map<String, Object> b, HttpServletRequest req) { admin.saveNews(need(req, Perm.NEWS), null, b); }

    @PutMapping("/admin/news/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void updateNews(@PathVariable long id, @RequestBody Map<String, Object> b, HttpServletRequest req) { admin.saveNews(need(req, Perm.NEWS), id, b); }

    @DeleteMapping("/admin/news/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteNews(@PathVariable long id, HttpServletRequest req) { admin.deleteNews(need(req, Perm.NEWS), id); }

    // ---------- магазин и экономика ----------
    @GetMapping("/admin/shop/items")
    public List<Map<String, Object>> items(HttpServletRequest req) { need(req, Perm.SHOP); return admin.shopItems(); }

    @PostMapping("/admin/shop/items")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void createItem(@RequestBody Map<String, Object> b, HttpServletRequest req) { admin.saveItem(need(req, Perm.SHOP), null, b); }

    @PutMapping("/admin/shop/items/{code}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void updateItem(@PathVariable String code, @RequestBody Map<String, Object> b, HttpServletRequest req) { admin.saveItem(need(req, Perm.SHOP), code, b); }

    @PutMapping(value = "/admin/shop/items/{code}/texture", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void capeTexture(@PathVariable String code, @RequestParam("file") MultipartFile file, HttpServletRequest req) throws IOException {
        admin.setCapeTexture(need(req, Perm.SHOP), code, file.getBytes());
    }

    @PutMapping(value = "/admin/shop/items/{code}/image", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void itemImage(@PathVariable String code, @RequestParam("file") MultipartFile file, HttpServletRequest req) throws IOException {
        admin.setItemImage(need(req, Perm.SHOP), code, file.getBytes());
    }

    @DeleteMapping("/admin/shop/items/{code}/image")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void clearItemImage(@PathVariable String code, HttpServletRequest req) { admin.clearItemImage(need(req, Perm.SHOP), code); }

    @GetMapping("/admin/shop/privileges")
    public List<Map<String, Object>> privileges(HttpServletRequest req) { need(req, Perm.SHOP); return admin.privilegesAdmin(); }

    @PostMapping("/admin/shop/privileges")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void createPrivilege(@RequestBody Map<String, Object> b, HttpServletRequest req) { admin.createPrivilege(need(req, Perm.SHOP), b); }

    @PutMapping("/admin/shop/privileges/{code}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void savePrivilege(@PathVariable String code, @RequestBody Map<String, Object> b, HttpServletRequest req) { admin.savePrivilege(need(req, Perm.SHOP), code, b); }

    @GetMapping("/admin/shop/packages")
    public List<Map<String, Object>> packages(HttpServletRequest req) { need(req, Perm.SHOP); return admin.packages(); }

    @PostMapping("/admin/shop/packages")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void createPackage(@RequestBody Map<String, Object> b, HttpServletRequest req) { admin.savePackage(need(req, Perm.SHOP), null, b); }

    @PutMapping("/admin/shop/packages/{code}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void updatePackage(@PathVariable String code, @RequestBody Map<String, Object> b, HttpServletRequest req) { admin.savePackage(need(req, Perm.SHOP), code, b); }

    @GetMapping("/admin/settings")
    public Map<String, String> settings(HttpServletRequest req) { need(req, Perm.SHOP); return admin.settings(); }

    @PutMapping("/admin/settings")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void saveSetting(@RequestBody Map<String, Object> b, HttpServletRequest req) { admin.saveSetting(need(req, Perm.SHOP), str(b, "key", 64, true), str(b, "value", 64, true)); }

    @GetMapping("/admin/orders")
    public List<Map<String, Object>> orders(@RequestParam(defaultValue = "0") int page, HttpServletRequest req) { need(req, Perm.ECONOMY); return admin.orders(page); }

    @GetMapping("/admin/transactions")
    public List<Map<String, Object>> transactions(@RequestParam(required = false) String nickname, @RequestParam(defaultValue = "0") int page, HttpServletRequest req) {
        need(req, Perm.ECONOMY); return admin.transactions(nickname, page);
    }

    // ---------- форум ----------
    @GetMapping("/admin/forum/structure")
    public List<Object[]> structure(HttpServletRequest req) { need(req, Perm.FORUM_MANAGE); return forum.structure(); }

    @PostMapping("/admin/forum/categories")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void saveCategory(@RequestBody Map<String, Object> b, HttpServletRequest req) {
        UUID a = need(req, Perm.FORUM_MANAGE);
        Long id = lng(b, "id", false);
        Long sort = lng(b, "sortOrder", false);
        forum.saveCategory(a, id == null ? null : id.intValue(), str(b, "name", 64, true), sort == null ? 0 : sort.intValue());
    }

    @DeleteMapping("/admin/forum/categories/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteCategory(@PathVariable int id, HttpServletRequest req) { forum.deleteCategory(need(req, Perm.FORUM_MANAGE), id); }

    @PostMapping("/admin/forum/boards")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void saveBoard(@RequestBody Map<String, Object> b, HttpServletRequest req) {
        UUID a = need(req, Perm.FORUM_MANAGE);
        Long id = lng(b, "id", false), sort = lng(b, "sortOrder", false);
        forum.saveBoard(a, id == null ? null : id.intValue(), lng(b, "categoryId", true).intValue(), str(b, "name", 64, true), str(b, "description", 200, false),
                str(b, "icon", 8, false), sort == null ? 0 : sort.intValue(), bool(b, "staffOnly", false));
    }

    @DeleteMapping("/admin/forum/boards/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteBoard(@PathVariable int id, HttpServletRequest req) { forum.deleteBoard(need(req, Perm.FORUM_MANAGE), id); }

    @GetMapping("/admin/forum/reports")
    public List<ReportDto> reports(HttpServletRequest req) { return forum.openReports(need(req, Perm.FORUM_MOD)); }

    @PostMapping("/admin/forum/reports/{id}/close")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void closeReport(@PathVariable long id, HttpServletRequest req) { forum.closeReport(need(req, Perm.FORUM_MOD), id); }

    // ---------- наказания ----------
    @GetMapping("/admin/punishments")
    public PageDto<AdminPunishment> punishments(@RequestParam(required = false) String query, @RequestParam(defaultValue = "0") int page, HttpServletRequest req) {
        need(req, Perm.PUNISH); return punishments.adminList(query, page);
    }

    @PostMapping("/admin/punishments")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void issue(@RequestBody Map<String, Object> b, HttpServletRequest req) {
        UUID a = need(req, Perm.PUNISH);
        Long hours = lng(b, "durationHours", false);
        punishments.issue(a, admin.byNick(str(b, "nickname", 16, true)), str(b, "type", 8, true), str(b, "reason", 300, true),
                str(b, "scope", 24, false), hours == null ? null : hours.intValue(), str(b, "note", 500, false), bool(b, "noBuyout", false));
    }

    @PostMapping("/admin/punishments/{id}/revoke")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revoke(@PathVariable long id, HttpServletRequest req) { punishments.revoke(need(req, Perm.PUNISH), id); }

    // ---------- достижения, сезоны, гильдии ----------
    @GetMapping("/admin/achievements")
    public List<Map<String, Object>> achievements(HttpServletRequest req) { need(req, Perm.ACHIEVEMENTS); return admin.achievementsAll(); }

    @PostMapping("/admin/achievements")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void createAchievement(@RequestBody Map<String, Object> b, HttpServletRequest req) { admin.saveAchievement(need(req, Perm.ACHIEVEMENTS), null, b); }

    @PutMapping("/admin/achievements/{code}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void updateAchievement(@PathVariable String code, @RequestBody Map<String, Object> b, HttpServletRequest req) { admin.saveAchievement(need(req, Perm.ACHIEVEMENTS), code, b); }

    @DeleteMapping("/admin/achievements/{code}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteAchievement(@PathVariable String code, HttpServletRequest req) { admin.deleteAchievement(need(req, Perm.ACHIEVEMENTS), code); }

    @PostMapping("/admin/achievements/{code}/grant/{nick}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void grantAchievement(@PathVariable String code, @PathVariable String nick, HttpServletRequest req) { admin.grantAchievement(need(req, Perm.ACHIEVEMENTS), code, nick); }

    @GetMapping("/admin/seasons")
    public List<Map<String, Object>> seasons(HttpServletRequest req) { need(req, Perm.SEASONS); return admin.seasons(); }

    @PostMapping("/admin/seasons")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void createSeason(@RequestBody Map<String, Object> b, HttpServletRequest req) {
        admin.saveSeason(need(req, Perm.SEASONS), str(b, "name", 64, true), instant(b, "startsAt"), instant(b, "endsAt"));
    }

    @DeleteMapping("/admin/seasons/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteSeason(@PathVariable int id, HttpServletRequest req) { admin.deleteSeason(need(req, Perm.SEASONS), id); }

    @DeleteMapping("/admin/guilds/{name}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteGuild(@PathVariable String name, HttpServletRequest req) { UUID a = need(req, Perm.GUILDS); guilds.adminDelete(name); admin.auditGuild(a, name); }

    // ---------- аналитика и аудит ----------
    @GetMapping("/admin/analytics")
    public Map<String, Object> analytics(HttpServletRequest req) { need(req, Perm.ANALYTICS); return admin.analytics(); }

    @GetMapping("/admin/audit")
    public List<Map<String, Object>> audit(@RequestParam(required = false) String prefix, @RequestParam(defaultValue = "0") int page, HttpServletRequest req) {
        need(req, Perm.AUDIT); return admin.auditLog(prefix, page);
    }
}
