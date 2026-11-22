package net.osmic.backend.forum;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import net.osmic.backend.admin.Perm;
import net.osmic.backend.admin.PermissionService;
import net.osmic.backend.auth.Dtos.RankDto;
import net.osmic.backend.common.ApiException;
import net.osmic.backend.common.AuditService;
import net.osmic.backend.common.RateLimiter;
import net.osmic.backend.forum.ForumDtos.*;
import net.osmic.backend.notify.NotificationService;
import net.osmic.backend.profile.ProfileDtos.PageDto;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ForumService {
    private static final Pattern MENTION = Pattern.compile("@([A-Za-z0-9_]{3,16})");
    private static final Set<String> REACTIONS = Set.of("like", "love", "laugh", "wow");
    private static final int POSTS_PER_PAGE = 15, TOPICS_PER_PAGE = 20, MAX_BODY = 10_000;

    private final JdbcTemplate jdbc;
    private final PermissionService perms;
    private final AuditService audit;
    private final RateLimiter limiter;
    private final NotificationService notifications;

    public ForumService(JdbcTemplate jdbc, PermissionService perms, AuditService audit, RateLimiter limiter, NotificationService notifications) {
        this.jdbc = jdbc; this.perms = perms; this.audit = audit; this.limiter = limiter; this.notifications = notifications;
    }

    private static ApiException err(HttpStatus s, String code, String msg) { return new ApiException(s, code, msg); }
    private static ApiException notFound(String what) { return err(HttpStatus.NOT_FOUND, "not_found", what + " не найден(а)"); }
    private boolean isMod(UUID viewer) { return viewer != null && perms.has(viewer, Perm.FORUM_MOD); }

    private static String clean(String s, int max, String field) {
        String c = s == null ? "" : s.replace("\u0000", "").trim();
        if (c.isEmpty()) throw err(HttpStatus.BAD_REQUEST, "bad_request", field + ": не может быть пустым");
        if (c.length() > max) throw err(HttpStatus.BAD_REQUEST, "bad_request", field + ": максимум " + max + " символов");
        return c;
    }

    private void checkNotBlocked(UUID acc) {
        List<String> r = jdbc.query("SELECT reason FROM forum_blocks WHERE account_id=? AND (until IS NULL OR until > now())", (rs, i) -> rs.getString(1), acc);
        if (!r.isEmpty()) throw err(HttpStatus.FORBIDDEN, "forum_blocked", "Вы заблокированы на форуме: " + r.get(0));
    }

    private UUID byNick(String nick) {
        List<UUID> l = jdbc.query("SELECT id FROM accounts WHERE lower(nickname)=lower(?) AND email_verified_at IS NOT NULL", (rs, i) -> rs.getObject(1, UUID.class), nick);
        if (l.isEmpty()) throw notFound("Игрок");
        return l.get(0);
    }

    // ---------- главная ----------
    private static final String TOPIC_SELECT = """
            SELECT t.id, t.title, t.board_id, b.name, a.nickname, r.nick_color, t.pinned, t.closed,
                   GREATEST((SELECT count(*) FROM forum_posts p WHERE p.topic_id=t.id AND NOT p.deleted) - 1, 0),
                   t.views, t.created_at, t.last_post_at,
                   (SELECT a2.nickname FROM forum_posts p2 JOIN accounts a2 ON a2.id=p2.author_id WHERE p2.topic_id=t.id AND NOT p2.deleted ORDER BY p2.id DESC LIMIT 1)
            FROM forum_topics t JOIN forum_boards b ON b.id=t.board_id JOIN accounts a ON a.id=t.author_id
            JOIN account_ranks r ON r.account_id=a.id WHERE NOT t.deleted
            """;

    private static TopicBrief topicBrief(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new TopicBrief(rs.getLong(1), rs.getString(2), rs.getInt(3), rs.getString(4), rs.getString(5), rs.getString(6), rs.getBoolean(7),
                rs.getBoolean(8), rs.getLong(9), rs.getInt(10), rs.getTimestamp(11).toInstant(), rs.getTimestamp(12).toInstant(), rs.getString(13));
    }

    public ForumHome home() {
        Map<Integer, LastDto> last = new HashMap<>();
        jdbc.query("""
                SELECT DISTINCT ON (t.board_id) t.board_id, t.id, t.title, a.nickname, r.nick_color, t.last_post_at
                FROM forum_topics t
                JOIN forum_posts p ON p.id = (SELECT max(p2.id) FROM forum_posts p2 WHERE p2.topic_id=t.id AND NOT p2.deleted)
                JOIN accounts a ON a.id=p.author_id JOIN account_ranks r ON r.account_id=a.id
                WHERE NOT t.deleted ORDER BY t.board_id, t.last_post_at DESC""",
                rs -> { last.put(rs.getInt(1), new LastDto(rs.getLong(2), rs.getString(3), rs.getString(4), rs.getString(5), rs.getTimestamp(6).toInstant())); });

        Map<Integer, CategoryDto> cats = new LinkedHashMap<>();
        jdbc.query("""
                SELECT c.id, c.name, b.id, b.name, b.description, b.icon, b.staff_only_topics,
                       (SELECT count(*) FROM forum_topics t WHERE t.board_id=b.id AND NOT t.deleted),
                       (SELECT count(*) FROM forum_posts p JOIN forum_topics t ON t.id=p.topic_id WHERE t.board_id=b.id AND NOT t.deleted AND NOT p.deleted)
                FROM forum_categories c LEFT JOIN forum_boards b ON b.category_id=c.id
                ORDER BY c.sort_order, c.id, b.sort_order, b.id""",
                rs -> {
                    CategoryDto cat = cats.computeIfAbsent(rs.getInt(1), k -> { try { return new CategoryDto(rs.getInt(1), rs.getString(2), new ArrayList<>()); } catch (java.sql.SQLException e) { throw new RuntimeException(e); } });
                    int boardId = rs.getInt(3);
                    if (!rs.wasNull()) cat.boards().add(new BoardDto(boardId, rs.getString(4), rs.getString(5), rs.getString(6), rs.getBoolean(7),
                            rs.getLong(8), rs.getLong(9), last.get(boardId)));
                });

        ForumStats stats = jdbc.queryForObject("""
                SELECT (SELECT count(*) FROM forum_topics WHERE NOT deleted), (SELECT count(*) FROM forum_posts p JOIN forum_topics t ON t.id=p.topic_id WHERE NOT p.deleted AND NOT t.deleted),
                       (SELECT count(*) FROM accounts WHERE email_verified_at IS NOT NULL)""",
                (rs, i) -> new ForumStats(rs.getLong(1), rs.getLong(2), rs.getLong(3)));
        List<TopicBrief> latest = jdbc.query(TOPIC_SELECT + " ORDER BY t.last_post_at DESC LIMIT 8", (rs, i) -> topicBrief(rs));
        List<TopicBrief> popular = jdbc.query(TOPIC_SELECT + " ORDER BY t.views DESC, t.last_post_at DESC LIMIT 8", (rs, i) -> topicBrief(rs));
        return new ForumHome(new ArrayList<>(cats.values()), stats, latest, popular);
    }

    // ---------- раздел ----------
    public BoardPage board(int boardId, int page, UUID viewer) {
        List<Object[]> b = jdbc.query("SELECT name, description, staff_only_topics FROM forum_boards WHERE id=?",
                (rs, i) -> new Object[]{rs.getString(1), rs.getString(2), rs.getBoolean(3)}, boardId);
        if (b.isEmpty()) throw notFound("Раздел");
        page = Math.max(0, page);
        Long total = jdbc.queryForObject("SELECT count(*) FROM forum_topics WHERE board_id=? AND NOT deleted", Long.class, boardId);
        List<TopicBrief> items = jdbc.query(TOPIC_SELECT + " AND t.board_id=? ORDER BY t.pinned DESC, t.last_post_at DESC LIMIT ? OFFSET ?",
                (rs, i) -> topicBrief(rs), boardId, TOPICS_PER_PAGE, (long) page * TOPICS_PER_PAGE);
        boolean can = viewer != null && (!(Boolean) b.get(0)[2] || isMod(viewer));
        return new BoardPage(boardId, (String) b.get(0)[0], (String) b.get(0)[1], can, new PageDto<>(items, total == null ? 0 : total, page, TOPICS_PER_PAGE));
    }

    // ---------- тема ----------
    public TopicPage topic(long topicId, int page, UUID viewer) {
        List<Object[]> t = jdbc.query("""
                SELECT t.title, t.board_id, b.name, t.pinned, t.closed, t.views, t.created_at FROM forum_topics t
                JOIN forum_boards b ON b.id=t.board_id WHERE t.id=? AND NOT t.deleted""",
                (rs, i) -> new Object[]{rs.getString(1), rs.getInt(2), rs.getString(3), rs.getBoolean(4), rs.getBoolean(5), rs.getInt(6), rs.getTimestamp(7).toInstant()}, topicId);
        if (t.isEmpty()) throw notFound("Тема");
        page = Math.max(0, page);
        if (page == 0) jdbc.update("UPDATE forum_topics SET views=views+1 WHERE id=?", topicId);
        boolean mod = isMod(viewer);
        Long firstPost = jdbc.queryForObject("SELECT min(id) FROM forum_posts WHERE topic_id=?", Long.class, topicId);
        Long total = jdbc.queryForObject("SELECT count(*) FROM forum_posts WHERE topic_id=?", Long.class, topicId);

        List<Object[]> raw = jdbc.query("""
                SELECT p.id, p.body, p.created_at, p.edited_at, p.deleted, p.author_id, a.nickname, r.code, r.display_name, r.kind,
                       r.color_from, r.color_via, r.color_to, r.nick_color, s.version, a.created_at,
                       (SELECT count(*) FROM forum_posts px WHERE px.author_id=a.id AND NOT px.deleted),
                       p.quote_post_id, qa.nickname, left(qp.body, 140)
                FROM forum_posts p JOIN accounts a ON a.id=p.author_id JOIN account_ranks r ON r.account_id=a.id
                LEFT JOIN skins s ON s.account_id=a.id LEFT JOIN forum_posts qp ON qp.id=p.quote_post_id LEFT JOIN accounts qa ON qa.id=qp.author_id
                WHERE p.topic_id=? ORDER BY p.id LIMIT ? OFFSET ?""",
                (rs, i) -> {
                    Object[] o = new Object[20];
                    for (int k = 0; k < 20; k++) o[k] = rs.getObject(k + 1);
                    return o;
                }, topicId, POSTS_PER_PAGE, (long) page * POSTS_PER_PAGE);

        Map<Long, Map<String, Integer>> reactions = new HashMap<>();
        Map<Long, String> mine = new HashMap<>();
        if (!raw.isEmpty()) {
            String in = String.join(",", Collections.nCopies(raw.size(), "?"));
            Object[] ids = raw.stream().map(o -> o[0]).toArray();
            jdbc.query("SELECT post_id, kind, count(*) FROM forum_reactions WHERE post_id IN (" + in + ") GROUP BY post_id, kind",
                    rs -> { reactions.computeIfAbsent(rs.getLong(1), k -> new LinkedHashMap<>()).put(rs.getString(2), rs.getInt(3)); }, ids);
            if (viewer != null) {
                Object[] args = new Object[ids.length + 1];
                args[0] = viewer;
                System.arraycopy(ids, 0, args, 1, ids.length);
                jdbc.query("SELECT post_id, kind FROM forum_reactions WHERE account_id=? AND post_id IN (" + in + ")",
                        rs -> { mine.put(rs.getLong(1), rs.getString(2)); }, args);
            }
        }
        boolean closed = (Boolean) t.get(0)[4];
        List<PostDto> posts = new ArrayList<>();
        for (Object[] o : raw) {
            long pid = ((Number) o[0]).longValue();
            boolean deleted = (Boolean) o[4];
            boolean own = viewer != null && viewer.equals(o[5]);
            RankDto rank = new RankDto((String) o[7], (String) o[8], (String) o[9], (String) o[10], (String) o[11], (String) o[12], (String) o[13]);
            AuthorDto author = new AuthorDto((String) o[6], rank, o[14] == null ? null : ((Number) o[14]).intValue(),
                    ((Timestamp) o[15]).toInstant(), ((Number) o[16]).longValue());
            QuoteDto quote = o[17] == null || o[18] == null ? null : new QuoteDto(((Number) o[17]).longValue(), (String) o[18], (String) o[19]);
            posts.add(new PostDto(pid, author, deleted ? "" : (String) o[1], ((Timestamp) o[2]).toInstant(),
                    o[3] == null ? null : ((Timestamp) o[3]).toInstant(), deleted, quote,
                    reactions.getOrDefault(pid, Map.of()), mine.get(pid),
                    !deleted && (mod || (own && !closed)), !deleted && (mod || (own && firstPost != null && pid != firstPost))));
        }
        boolean subscribed = viewer != null && Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT EXISTS(SELECT 1 FROM forum_subscriptions WHERE topic_id=? AND account_id=?)", Boolean.class, topicId, viewer));
        boolean canReply = viewer != null && (!closed || mod);
        return new TopicPage(topicId, (String) t.get(0)[0], (Integer) t.get(0)[1], (String) t.get(0)[2], (Boolean) t.get(0)[3], closed,
                (Integer) t.get(0)[5] + (page == 0 ? 1 : 0), (Instant) t.get(0)[6], subscribed, canReply, mod,
                new PageDto<>(posts, total == null ? 0 : total, page, POSTS_PER_PAGE));
    }

    // ---------- создание ----------
    private void notifyMentions(UUID author, String authorNick, String body, long topicId, long postId, String title, Set<UUID> already) {
        Matcher m = MENTION.matcher(body);
        Set<String> names = new LinkedHashSet<>();
        while (m.find() && names.size() < 10) names.add(m.group(1).toLowerCase());
        for (String n : names) {
            List<UUID> l = jdbc.query("SELECT id FROM accounts WHERE lower(nickname)=? AND email_verified_at IS NOT NULL", (rs, i) -> rs.getObject(1, UUID.class), n);
            if (l.isEmpty() || l.get(0).equals(author) || !already.add(l.get(0))) continue;
            notifications.notify(l.get(0), "forum_mention", authorNick + " упомянул(а) вас в теме «" + title + "»", "/forum/topic/" + topicId + "#post-" + postId);
        }
    }

    @Transactional
    public long createTopic(UUID acc, int boardId, NewTopic r) {
        String title = clean(r.title(), 120, "Заголовок");
        if (title.length() < 3) throw err(HttpStatus.BAD_REQUEST, "bad_request", "Заголовок: минимум 3 символа");
        String body = clean(r.body(), MAX_BODY, "Текст");
        List<Boolean> b = jdbc.query("SELECT staff_only_topics FROM forum_boards WHERE id=?", (rs, i) -> rs.getBoolean(1), boardId);
        if (b.isEmpty()) throw notFound("Раздел");
        if (b.get(0) && !isMod(acc)) throw err(HttpStatus.FORBIDDEN, "forbidden", "В этом разделе темы создаёт только администрация");
        checkNotBlocked(acc);
        limiter.check("forumpost:" + acc, 10, Duration.ofMinutes(1));
        Long tid = jdbc.queryForObject("INSERT INTO forum_topics (board_id, author_id, title) VALUES (?,?,?) RETURNING id", Long.class, boardId, acc, title);
        Long pid = jdbc.queryForObject("INSERT INTO forum_posts (topic_id, author_id, body) VALUES (?,?,?) RETURNING id", Long.class, tid, acc, body);
        jdbc.update("INSERT INTO forum_subscriptions (topic_id, account_id) VALUES (?,?) ON CONFLICT DO NOTHING", tid, acc);
        if (r.draftId() != null) jdbc.update("DELETE FROM forum_drafts WHERE id=? AND account_id=?", r.draftId(), acc);
        String nick = jdbc.queryForObject("SELECT nickname FROM accounts WHERE id=?", String.class, acc);
        notifyMentions(acc, nick, body, tid, pid, title, new HashSet<>());
        return tid;
    }

    @Transactional
    public long reply(UUID acc, long topicId, NewPost r) {
        String body = clean(r.body(), MAX_BODY, "Текст");
        List<Object[]> t = jdbc.query("SELECT title, closed, author_id FROM forum_topics WHERE id=? AND NOT deleted",
                (rs, i) -> new Object[]{rs.getString(1), rs.getBoolean(2), rs.getObject(3, UUID.class)}, topicId);
        if (t.isEmpty()) throw notFound("Тема");
        if ((Boolean) t.get(0)[1] && !isMod(acc)) throw err(HttpStatus.FORBIDDEN, "topic_closed", "Тема закрыта");
        checkNotBlocked(acc);
        limiter.check("forumpost:" + acc, 10, Duration.ofMinutes(1));
        UUID quoteAuthor = null;
        if (r.quotePostId() != null) {
            List<UUID> q = jdbc.query("SELECT author_id FROM forum_posts WHERE id=? AND topic_id=? AND NOT deleted", (rs, i) -> rs.getObject(1, UUID.class), r.quotePostId(), topicId);
            if (q.isEmpty()) throw err(HttpStatus.BAD_REQUEST, "bad_request", "Цитируемое сообщение не найдено");
            quoteAuthor = q.get(0);
        }
        Long pid = jdbc.queryForObject("INSERT INTO forum_posts (topic_id, author_id, body, quote_post_id) VALUES (?,?,?,?) RETURNING id",
                Long.class, topicId, acc, body, r.quotePostId());
        jdbc.update("UPDATE forum_topics SET last_post_at=now() WHERE id=?", topicId);
        jdbc.update("INSERT INTO forum_subscriptions (topic_id, account_id) VALUES (?,?) ON CONFLICT DO NOTHING", topicId, acc);

        String title = (String) t.get(0)[0];
        String nick = jdbc.queryForObject("SELECT nickname FROM accounts WHERE id=?", String.class, acc);
        String link = "/forum/topic/" + topicId + "#post-" + pid;
        Set<UUID> notified = new HashSet<>();
        notified.add(acc);
        if (quoteAuthor != null && notified.add(quoteAuthor))
            notifications.notify(quoteAuthor, "forum_quote", nick + " процитировал(а) ваше сообщение в теме «" + title + "»", link);
        for (UUID sub : jdbc.query("SELECT account_id FROM forum_subscriptions WHERE topic_id=?", (rs, i) -> rs.getObject(1, UUID.class), topicId))
            if (notified.add(sub)) notifications.notify(sub, "forum_reply", nick + " ответил(а) в теме «" + title + "»", link);
        notifyMentions(acc, nick, body, topicId, pid, title, notified);
        return pid;
    }

    @Transactional
    public void editPost(UUID acc, long postId, String body) {
        String text = clean(body, MAX_BODY, "Текст");
        List<Object[]> p = jdbc.query("SELECT p.author_id, p.deleted, t.closed FROM forum_posts p JOIN forum_topics t ON t.id=p.topic_id WHERE p.id=?",
                (rs, i) -> new Object[]{rs.getObject(1, UUID.class), rs.getBoolean(2), rs.getBoolean(3)}, postId);
        if (p.isEmpty() || (Boolean) p.get(0)[1]) throw notFound("Сообщение");
        boolean own = acc.equals(p.get(0)[0]);
        boolean mod = isMod(acc);
        if (!mod && !(own && !(Boolean) p.get(0)[2])) throw err(HttpStatus.FORBIDDEN, "forbidden", "Нельзя редактировать это сообщение");
        checkNotBlocked(acc);
        jdbc.update("UPDATE forum_posts SET body=?, edited_at=now() WHERE id=?", text, postId);
        if (mod && !own) audit.log(acc, "forum.edit_post", "post#" + postId);
    }

    @Transactional
    public void deletePost(UUID acc, long postId) {
        List<Object[]> p = jdbc.query("SELECT author_id, topic_id FROM forum_posts WHERE id=? AND NOT deleted",
                (rs, i) -> new Object[]{rs.getObject(1, UUID.class), rs.getLong(2)}, postId);
        if (p.isEmpty()) throw notFound("Сообщение");
        boolean own = acc.equals(p.get(0)[0]);
        Long first = jdbc.queryForObject("SELECT min(id) FROM forum_posts WHERE topic_id=?", Long.class, p.get(0)[1]);
        boolean mod = isMod(acc);
        if (!mod && !(own && first != null && first != postId))
            throw err(HttpStatus.FORBIDDEN, "forbidden", "Нельзя удалить это сообщение");
        jdbc.update("UPDATE forum_posts SET deleted=true WHERE id=?", postId);
        if (mod && !own) audit.log(acc, "forum.delete_post", "post#" + postId);
    }

    @Transactional
    public void react(UUID acc, long postId, String kind) {
        Integer exists = jdbc.queryForObject("SELECT count(*) FROM forum_posts WHERE id=? AND NOT deleted", Integer.class, postId);
        if (exists == null || exists == 0) throw notFound("Сообщение");
        if (kind == null || kind.isBlank()) { jdbc.update("DELETE FROM forum_reactions WHERE post_id=? AND account_id=?", postId, acc); return; }
        if (!REACTIONS.contains(kind)) throw err(HttpStatus.BAD_REQUEST, "bad_request", "Реакция: like, love, laugh, wow");
        limiter.check("forumreact:" + acc, 60, Duration.ofMinutes(1));
        jdbc.update("INSERT INTO forum_reactions (post_id, account_id, kind) VALUES (?,?,?) ON CONFLICT (post_id, account_id) DO UPDATE SET kind=EXCLUDED.kind", postId, acc, kind);
    }

    public void report(UUID acc, long postId, String reason) {
        String r = clean(reason, 300, "Причина");
        Integer exists = jdbc.queryForObject("SELECT count(*) FROM forum_posts WHERE id=? AND NOT deleted", Integer.class, postId);
        if (exists == null || exists == 0) throw notFound("Сообщение");
        limiter.check("forumreport:" + acc, 10, Duration.ofHours(1));
        jdbc.update("INSERT INTO forum_reports (post_id, reporter_id, reason) VALUES (?,?,?) ON CONFLICT DO NOTHING", postId, acc, r);
    }

    public void subscribe(UUID acc, long topicId, boolean on) {
        if (on) jdbc.update("INSERT INTO forum_subscriptions (topic_id, account_id) SELECT id, ? FROM forum_topics WHERE id=? AND NOT deleted ON CONFLICT DO NOTHING", acc, topicId);
        else jdbc.update("DELETE FROM forum_subscriptions WHERE topic_id=? AND account_id=?", topicId, acc);
    }

    // ---------- черновики ----------
    public List<DraftDto> drafts(UUID acc) {
        return jdbc.query("SELECT id, board_id, title, body, updated_at FROM forum_drafts WHERE account_id=? ORDER BY updated_at DESC LIMIT 20",
                (rs, i) -> { int b = rs.getInt(2); boolean nullBoard = rs.wasNull();
                    return new DraftDto(rs.getLong(1), nullBoard ? null : b, rs.getString(3), rs.getString(4), rs.getTimestamp(5).toInstant()); }, acc);
    }

    public long saveDraft(UUID acc, DraftRequest r) {
        String title = r.title() == null ? "" : r.title().trim();
        String body = r.body() == null ? "" : r.body();
        if (title.length() > 120 || body.length() > MAX_BODY) throw err(HttpStatus.BAD_REQUEST, "bad_request", "Слишком длинный черновик");
        if (r.id() != null) {
            int n = jdbc.update("UPDATE forum_drafts SET board_id=?, title=?, body=?, updated_at=now() WHERE id=? AND account_id=?", r.boardId(), title, body, r.id(), acc);
            if (n == 0) throw notFound("Черновик");
            return r.id();
        }
        Integer cnt = jdbc.queryForObject("SELECT count(*) FROM forum_drafts WHERE account_id=?", Integer.class, acc);
        if (cnt != null && cnt >= 20) throw err(HttpStatus.CONFLICT, "too_many", "Максимум 20 черновиков");
        return jdbc.queryForObject("INSERT INTO forum_drafts (account_id, board_id, title, body) VALUES (?,?,?,?) RETURNING id", Long.class, acc, r.boardId(), title, body);
    }

    public void deleteDraft(UUID acc, long id) { jdbc.update("DELETE FROM forum_drafts WHERE id=? AND account_id=?", id, acc); }

    // ---------- модерация (право forum.moderate) ----------
    private void requireMod(UUID acc) { perms.require(acc, Perm.FORUM_MOD); }

    @Transactional
    public void setPinned(UUID acc, long topicId, boolean v) {
        requireMod(acc);
        if (jdbc.update("UPDATE forum_topics SET pinned=? WHERE id=? AND NOT deleted", v, topicId) == 0) throw notFound("Тема");
        audit.log(acc, v ? "forum.pin" : "forum.unpin", "topic#" + topicId);
    }

    @Transactional
    public void setClosed(UUID acc, long topicId, boolean v) {
        requireMod(acc);
        if (jdbc.update("UPDATE forum_topics SET closed=? WHERE id=? AND NOT deleted", v, topicId) == 0) throw notFound("Тема");
        audit.log(acc, v ? "forum.close" : "forum.open", "topic#" + topicId);
    }

    @Transactional
    public void move(UUID acc, long topicId, int boardId) {
        requireMod(acc);
        Integer b = jdbc.queryForObject("SELECT count(*) FROM forum_boards WHERE id=?", Integer.class, boardId);
        if (b == null || b == 0) throw notFound("Раздел");
        if (jdbc.update("UPDATE forum_topics SET board_id=? WHERE id=? AND NOT deleted", boardId, topicId) == 0) throw notFound("Тема");
        audit.log(acc, "forum.move", "topic#" + topicId, "{\"board\":" + boardId + "}");
    }

    @Transactional
    public void deleteTopic(UUID acc, long topicId) {
        requireMod(acc);
        if (jdbc.update("UPDATE forum_topics SET deleted=true WHERE id=? AND NOT deleted", topicId) == 0) throw notFound("Тема");
        audit.log(acc, "forum.delete_topic", "topic#" + topicId);
    }

    @Transactional
    public void warn(UUID acc, String nick, String reason) {
        requireMod(acc);
        UUID t = byNick(nick);
        String r = clean(reason, 300, "Причина");
        jdbc.update("INSERT INTO forum_warnings (account_id, reason, issued_by) VALUES (?,?,?)", t, r, acc);
        notifications.notify(t, "system", "Вы получили предупреждение на форуме: " + r, null);
        audit.log(acc, "forum.warn", nick);
    }

    @Transactional
    public void block(UUID acc, String nick, Integer days, String reason) {
        requireMod(acc);
        UUID t = byNick(nick);
        if (perms.isChief(t) && !perms.isChief(acc)) throw err(HttpStatus.FORBIDDEN, "forbidden", "Нельзя блокировать Главного Админа");
        String r = clean(reason, 300, "Причина");
        if (days != null && days <= 0) throw err(HttpStatus.BAD_REQUEST, "bad_request", "Срок должен быть положительным");
        Timestamp until = days == null ? null : Timestamp.from(Instant.now().plus(Duration.ofDays(days)));
        jdbc.update("""
                INSERT INTO forum_blocks (account_id, until, reason, issued_by) VALUES (?,?,?,?)
                ON CONFLICT (account_id) DO UPDATE SET until=EXCLUDED.until, reason=EXCLUDED.reason, issued_by=EXCLUDED.issued_by, created_at=now()""", t, until, r, acc);
        audit.log(acc, "forum.block", nick);
    }

    @Transactional
    public void unblock(UUID acc, String nick) {
        requireMod(acc);
        jdbc.update("DELETE FROM forum_blocks WHERE account_id=?", byNick(nick));
        audit.log(acc, "forum.unblock", nick);
    }

    // ---------- жалобы ----------
    public List<ReportDto> openReports(UUID acc) {
        requireMod(acc);
        return jdbc.query("""
                SELECT r.id, p.id, t.id, t.title, rep.nickname, au.nickname, left(p.body, 200), r.reason, r.created_at
                FROM forum_reports r JOIN forum_posts p ON p.id=r.post_id JOIN forum_topics t ON t.id=p.topic_id
                JOIN accounts rep ON rep.id=r.reporter_id JOIN accounts au ON au.id=p.author_id
                WHERE r.status='open' ORDER BY r.created_at LIMIT 100""",
                (rs, i) -> new ReportDto(rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getString(4), rs.getString(5), rs.getString(6),
                        rs.getString(7), rs.getString(8), rs.getTimestamp(9).toInstant()));
    }

    public void closeReport(UUID acc, long id) {
        requireMod(acc);
        if (jdbc.update("UPDATE forum_reports SET status='closed', handled_by=? WHERE id=? AND status='open'", acc, id) == 0) throw notFound("Жалоба");
        audit.log(acc, "forum.report_close", "report#" + id);
    }

    // ---------- структура форума (право forum.manage) ----------
    public List<Object[]> structure() {
        return jdbc.query("""
                SELECT c.id, c.name, c.sort_order, b.id, b.name, b.description, b.icon, b.sort_order, b.staff_only_topics
                FROM forum_categories c LEFT JOIN forum_boards b ON b.category_id=c.id ORDER BY c.sort_order, c.id, b.sort_order, b.id""",
                (rs, i) -> { Object[] o = new Object[9]; for (int k = 0; k < 9; k++) o[k] = rs.getObject(k + 1); return o; });
    }

    public void saveCategory(UUID acc, Integer id, String name, int sort) {
        perms.require(acc, Perm.FORUM_MANAGE);
        String n = clean(name, 64, "Название");
        if (id == null) jdbc.update("INSERT INTO forum_categories (name, sort_order) VALUES (?,?)", n, sort);
        else if (jdbc.update("UPDATE forum_categories SET name=?, sort_order=? WHERE id=?", n, sort, id) == 0) throw notFound("Категория");
        audit.log(acc, "forum.category_save", n);
    }

    public void deleteCategory(UUID acc, int id) {
        perms.require(acc, Perm.FORUM_MANAGE);
        jdbc.update("DELETE FROM forum_categories WHERE id=?", id);
        audit.log(acc, "forum.category_delete", "category#" + id);
    }

    public void saveBoard(UUID acc, Integer id, int categoryId, String name, String description, String icon, int sort, boolean staffOnly) {
        perms.require(acc, Perm.FORUM_MANAGE);
        String n = clean(name, 64, "Название");
        String d = description == null ? "" : description.trim();
        String ic = icon == null || icon.isBlank() ? "💬" : icon.trim();
        if (d.length() > 200 || ic.length() > 8) throw err(HttpStatus.BAD_REQUEST, "bad_request", "Слишком длинное описание или иконка");
        if (id == null) jdbc.update("INSERT INTO forum_boards (category_id, name, description, icon, sort_order, staff_only_topics) VALUES (?,?,?,?,?,?)", categoryId, n, d, ic, sort, staffOnly);
        else if (jdbc.update("UPDATE forum_boards SET category_id=?, name=?, description=?, icon=?, sort_order=?, staff_only_topics=? WHERE id=?", categoryId, n, d, ic, sort, staffOnly, id) == 0) throw notFound("Раздел");
        audit.log(acc, "forum.board_save", n);
    }

    public void deleteBoard(UUID acc, int id) {
        perms.require(acc, Perm.FORUM_MANAGE);
        jdbc.update("DELETE FROM forum_boards WHERE id=?", id);
        audit.log(acc, "forum.board_delete", "board#" + id);
    }
}
