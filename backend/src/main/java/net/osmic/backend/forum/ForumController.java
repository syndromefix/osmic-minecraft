package net.osmic.backend.forum;

import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import net.osmic.backend.auth.Viewers;
import net.osmic.backend.forum.ForumDtos.*;
import net.osmic.backend.media.ImageSupport;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.multipart.MultipartFile;
import java.io.IOException;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/forum")
public class ForumController {
    private final ForumService forum;
    private final ForumImageService images;
    private final Viewers viewers;

    public ForumController(ForumService forum, ForumImageService images, Viewers viewers) { this.forum = forum; this.images = images; this.viewers = viewers; }

    @GetMapping
    public ForumHome home() { return forum.home(); }

    @GetMapping("/boards/{id}")
    public BoardPage board(@PathVariable int id, @RequestParam(defaultValue = "0") int page, HttpServletRequest req) { return forum.board(id, page, viewers.optional(req)); }

    @GetMapping("/topics/{id}")
    public TopicPage topic(@PathVariable long id, @RequestParam(defaultValue = "0") int page, HttpServletRequest req) { return forum.topic(id, page, viewers.optional(req)); }

    @PostMapping("/boards/{id}/topics")
    public IdResult createTopic(@PathVariable int id, @RequestBody NewTopic r, HttpServletRequest req) { return new IdResult(forum.createTopic(viewers.require(req), id, r)); }

    @PostMapping("/topics/{id}/posts")
    public IdResult reply(@PathVariable long id, @RequestBody NewPost r, HttpServletRequest req) { return new IdResult(forum.reply(viewers.require(req), id, r)); }

    @PutMapping("/posts/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void edit(@PathVariable long id, @RequestBody EditPost r, HttpServletRequest req) { forum.editPost(viewers.require(req), id, r.body()); }

    @DeleteMapping("/posts/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable long id, HttpServletRequest req) { forum.deletePost(viewers.require(req), id); }

    @PostMapping("/posts/{id}/react")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void react(@PathVariable long id, @RequestBody ReactRequest r, HttpServletRequest req) { forum.react(viewers.require(req), id, r.kind()); }

    @PostMapping("/posts/{id}/report")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void report(@PathVariable long id, @RequestBody ReportRequest r, HttpServletRequest req) { forum.report(viewers.require(req), id, r.reason()); }

    @PostMapping("/topics/{id}/subscribe")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void subscribe(@PathVariable long id, HttpServletRequest req) { forum.subscribe(viewers.require(req), id, true); }

    @DeleteMapping("/topics/{id}/subscribe")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unsubscribe(@PathVariable long id, HttpServletRequest req) { forum.subscribe(viewers.require(req), id, false); }

    // черновики
    @GetMapping("/drafts")
    public List<DraftDto> drafts(HttpServletRequest req) { return forum.drafts(viewers.require(req)); }

    @PutMapping("/drafts")
    public IdResult saveDraft(@RequestBody DraftRequest r, HttpServletRequest req) { return new IdResult(forum.saveDraft(viewers.require(req), r)); }

    @DeleteMapping("/drafts/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteDraft(@PathVariable long id, HttpServletRequest req) { forum.deleteDraft(viewers.require(req), id); }

    // модерация
    @PostMapping("/topics/{id}/pin")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void pin(@PathVariable long id, @RequestBody FlagRequest r, HttpServletRequest req) { forum.setPinned(viewers.require(req), id, r.value()); }

    @PostMapping("/topics/{id}/close")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void close(@PathVariable long id, @RequestBody FlagRequest r, HttpServletRequest req) { forum.setClosed(viewers.require(req), id, r.value()); }

    @PostMapping("/topics/{id}/move")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void move(@PathVariable long id, @RequestBody MoveRequest r, HttpServletRequest req) { forum.move(viewers.require(req), id, r.boardId()); }

    @DeleteMapping("/topics/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteTopic(@PathVariable long id, HttpServletRequest req) { forum.deleteTopic(viewers.require(req), id); }

    @PostMapping("/users/{nickname}/warn")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void warn(@PathVariable String nickname, @RequestBody ReasonRequest r, HttpServletRequest req) { forum.warn(viewers.require(req), nickname, r.reason()); }

    @PostMapping("/users/{nickname}/block")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void block(@PathVariable String nickname, @RequestBody BlockRequest r, HttpServletRequest req) { forum.block(viewers.require(req), nickname, r.days(), r.reason()); }

    @DeleteMapping("/users/{nickname}/block")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unblock(@PathVariable String nickname, HttpServletRequest req) { forum.unblock(viewers.require(req), nickname); }

    // картинки для сообщений
    @PostMapping(value = "/images", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public Map<String, String> uploadImage(@RequestParam("file") MultipartFile file, HttpServletRequest req) throws IOException {
        String id = images.upload(viewers.require(req), file.getBytes());
        return Map.of("url", "/api/v1/forum/images/" + id);
    }

    @GetMapping("/images/{id}")
    public ResponseEntity<byte[]> image(@PathVariable String id) {
        Object[] img = images.get(id);
        if (img == null) return ResponseEntity.notFound().build();
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(ImageSupport.mime((String) img[1])))
                .cacheControl(CacheControl.maxAge(java.time.Duration.ofDays(30)).cachePublic().immutable())
                .header("X-Content-Type-Options", "nosniff").body((byte[]) img[0]);
    }
}
