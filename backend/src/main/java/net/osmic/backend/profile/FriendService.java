package net.osmic.backend.profile;

import java.time.Duration;
import java.util.List;
import java.util.UUID;
import net.osmic.backend.common.ApiException;
import net.osmic.backend.common.RateLimiter;
import net.osmic.backend.notify.NotificationService;
import net.osmic.backend.profile.ProfileDtos.BriefDto;
import net.osmic.backend.profile.ProfileDtos.FriendsOverview;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class FriendService {
    private static final int MAX_PENDING_OUT = 50;
    private final JdbcTemplate jdbc;
    private final StringRedisTemplate redis;
    private final RateLimiter limiter;
    private final NotificationService notifications;

    public FriendService(JdbcTemplate jdbc, StringRedisTemplate redis, RateLimiter limiter, NotificationService notifications) {
        this.jdbc = jdbc; this.redis = redis; this.limiter = limiter; this.notifications = notifications;
    }

    private String nick(UUID id) { return jdbc.queryForObject("SELECT nickname FROM accounts WHERE id=?", String.class, id); }

    public int countFriends(UUID id) {
        Integer n = jdbc.queryForObject(
                "SELECT count(*) FROM friendships WHERE status='accepted' AND (requester_id=? OR addressee_id=?)", Integer.class, id, id);
        return n == null ? 0 : n;
    }

    /** none | pending_out | pending_in | friends — с точки зрения viewer. */
    public String statusBetween(UUID viewer, UUID other) {
        List<String> r = jdbc.query("""
                SELECT CASE WHEN status='accepted' THEN 'friends'
                            WHEN requester_id=? THEN 'pending_out' ELSE 'pending_in' END
                FROM friendships WHERE (requester_id=? AND addressee_id=?) OR (requester_id=? AND addressee_id=?)""",
                (rs, i) -> rs.getString(1), viewer, viewer, other, other, viewer);
        return r.isEmpty() ? "none" : r.get(0);
    }

    private static final String OTHER_JOIN =
            "FROM friendships f JOIN accounts a ON a.id = CASE WHEN f.requester_id=? THEN f.addressee_id ELSE f.requester_id END "
            + "JOIN account_ranks r ON r.account_id=a.id LEFT JOIN skins s ON s.account_id=a.id ";

    public List<BriefDto> friendsOf(UUID id) {
        return jdbc.query("SELECT " + Briefs.COLUMNS + OTHER_JOIN
                        + "WHERE f.status='accepted' AND (f.requester_id=? OR f.addressee_id=?) ORDER BY lower(a.nickname) LIMIT 200",
                (rs, i) -> Briefs.map(rs, redis), id, id, id);
    }

    public FriendsOverview overview(UUID me) {
        List<BriefDto> incoming = jdbc.query("SELECT " + Briefs.COLUMNS + OTHER_JOIN
                        + "WHERE f.status='pending' AND f.addressee_id=? ORDER BY f.created_at DESC LIMIT 100",
                (rs, i) -> Briefs.map(rs, redis), me, me);
        List<BriefDto> outgoing = jdbc.query("SELECT " + Briefs.COLUMNS + OTHER_JOIN
                        + "WHERE f.status='pending' AND f.requester_id=? ORDER BY f.created_at DESC LIMIT 100",
                (rs, i) -> Briefs.map(rs, redis), me, me);
        return new FriendsOverview(friendsOf(me), incoming, outgoing);
    }

    @Transactional
    public void sendRequest(UUID me, UUID target) {
        if (me.equals(target)) throw new ApiException(HttpStatus.BAD_REQUEST, "self", "Нельзя добавить в друзья самого себя");
        limiter.check("friendreq:" + me, 20, Duration.ofHours(1));
        String st = statusBetween(me, target);
        switch (st) {
            case "friends" -> throw new ApiException(HttpStatus.CONFLICT, "already_friends", "Вы уже друзья");
            case "pending_out" -> throw new ApiException(HttpStatus.CONFLICT, "already_sent", "Заявка уже отправлена");
            case "pending_in" -> { accept(me, target); return; } // встречная заявка = принятие
            default -> { }
        }
        Boolean accepts = jdbc.queryForObject(
                "SELECT COALESCE((SELECT accept_friend_requests FROM account_settings WHERE account_id=?), true)", Boolean.class, target);
        if (Boolean.FALSE.equals(accepts))
            throw new ApiException(HttpStatus.FORBIDDEN, "requests_closed", "Игрок не принимает заявки в друзья");
        Integer pending = jdbc.queryForObject("SELECT count(*) FROM friendships WHERE requester_id=? AND status='pending'", Integer.class, me);
        if (pending != null && pending >= MAX_PENDING_OUT)
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "too_many_pending", "Слишком много неотвеченных заявок");
        try {
            jdbc.update("INSERT INTO friendships (requester_id, addressee_id) VALUES (?,?)", me, target);
            String n = nick(me);
            notifications.notify(target, "friend_request", n + " хочет добавить вас в друзья", "/player/" + n);
        } catch (DuplicateKeyException e) {
            throw new ApiException(HttpStatus.CONFLICT, "already_sent", "Заявка уже существует");
        }
    }

    public void accept(UUID me, UUID requester) {
        int n = jdbc.update("UPDATE friendships SET status='accepted', responded_at=now() WHERE requester_id=? AND addressee_id=? AND status='pending'",
                requester, me);
        if (n == 0) throw new ApiException(HttpStatus.NOT_FOUND, "no_request", "Заявка не найдена");
        String mine = nick(me);
        notifications.notify(requester, "friend_accept", mine + " принял вашу заявку в друзья", "/player/" + mine);
    }

    /** Отклонить входящую или отменить исходящую заявку. */
    public void removePending(UUID me, UUID other) {
        int n = jdbc.update("""
                DELETE FROM friendships WHERE status='pending'
                AND ((requester_id=? AND addressee_id=?) OR (requester_id=? AND addressee_id=?))""", me, other, other, me);
        if (n == 0) throw new ApiException(HttpStatus.NOT_FOUND, "no_request", "Заявка не найдена");
    }

    public void unfriend(UUID me, UUID other) {
        int n = jdbc.update("""
                DELETE FROM friendships WHERE status='accepted'
                AND ((requester_id=? AND addressee_id=?) OR (requester_id=? AND addressee_id=?))""", me, other, other, me);
        if (n == 0) throw new ApiException(HttpStatus.NOT_FOUND, "not_friends", "Вы не друзья");
    }
}
