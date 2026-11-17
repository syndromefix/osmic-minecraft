package net.osmic.backend.notify;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import net.osmic.backend.auth.Viewers;
import net.osmic.backend.notify.NotificationService.NotificationDto;
import net.osmic.backend.profile.ProfileDtos.PageDto;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/me/notifications")
public class NotificationController {
    private final NotificationService notifications;
    private final Viewers viewers;

    public NotificationController(NotificationService notifications, Viewers viewers) { this.notifications = notifications; this.viewers = viewers; }

    @GetMapping
    public PageDto<NotificationDto> list(@RequestParam(defaultValue = "0") int page, HttpServletRequest req) {
        return notifications.list(viewers.require(req), page);
    }

    @GetMapping("/count")
    public Map<String, Long> count(HttpServletRequest req) { return Map.of("unread", notifications.unread(viewers.require(req))); }

    @PostMapping("/read-all")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void readAll(HttpServletRequest req) { notifications.markAllRead(viewers.require(req)); }

    @PostMapping("/{id}/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void read(@PathVariable long id, HttpServletRequest req) { notifications.markRead(viewers.require(req), id); }
}
