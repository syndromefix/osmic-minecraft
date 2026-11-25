package net.osmic.backend.profile;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.io.IOException;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import net.osmic.backend.auth.AuthInterceptor;
import net.osmic.backend.auth.AuthService;
import net.osmic.backend.auth.Dtos.RankDto;
import net.osmic.backend.common.ApiException;
import net.osmic.backend.profile.ProfileDtos.*;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1")
public class PlayerController {
    private final PlayerService players;
    private final FriendService friends;
    private final SkinService skins;
    private final AuthService auth;
    private final SocialService socials;

    public PlayerController(PlayerService players, FriendService friends, SkinService skins, AuthService auth, SocialService socials) {
        this.players = players; this.friends = friends; this.skins = skins; this.auth = auth; this.socials = socials;
    }

    private static UUID me(HttpServletRequest req) { return (UUID) req.getAttribute(AuthInterceptor.ACCOUNT_ATTR); }

    /** Необязательная авторизация для публичных страниц: неверный токен = гость. */
    private UUID optionalViewer(HttpServletRequest req) {
        String h = req.getHeader("Authorization");
        if (h == null || !h.startsWith("Bearer ")) return null;
        return auth.resolveSession(h.substring(7).trim());
    }

    // ----- публичные -----
    @GetMapping("/ranks")
    public List<RankDto> ranks() { return players.ranks(); }

    @GetMapping("/players")
    public PageDto<BriefDto> list(@RequestParam(required = false) String query, @RequestParam(required = false) String rank,
                                  @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "24") int size) {
        return players.list(query, rank, page, size);
    }

    @GetMapping("/players/{nickname}")
    public ProfileDto profile(@PathVariable String nickname, HttpServletRequest req) {
        return players.profile(nickname, optionalViewer(req));
    }

    @GetMapping("/players/{nickname}/friends")
    public List<BriefDto> friendsOf(@PathVariable String nickname, HttpServletRequest req) {
        UUID id = players.requireId(nickname);
        UUID viewer = optionalViewer(req);
        boolean self = id.equals(viewer);
        if (!self && !players.profile(nickname, null).friendsVisible())
            throw new ApiException(HttpStatus.FORBIDDEN, "private", "Игрок скрыл список друзей");
        return friends.friendsOf(id);
    }

    @GetMapping("/players/{nickname}/reactions")
    public PageDto<ReactionDto> reactions(@PathVariable String nickname, @RequestParam(defaultValue = "0") int page) {
        return players.reactions(nickname, page);
    }

    @GetMapping("/players/{nickname}/skin")
    public ResponseEntity<byte[]> skin(@PathVariable String nickname) {
        SkinService.StoredSkin s = skins.find(players.requireId(nickname));
        if (s == null) return ResponseEntity.notFound().build();
        return ResponseEntity.ok()
                .contentType(MediaType.IMAGE_PNG)
                .eTag("\"v" + s.version() + "\"")
                .cacheControl(CacheControl.maxAge(Duration.ofMinutes(5)).cachePublic())
                .header("X-Content-Type-Options", "nosniff")
                .body(s.png());
    }

    // ----- требуют авторизации -----
    @PostMapping("/players/{nickname}/reaction")
    public ReactionResult react(@PathVariable String nickname, @Valid @RequestBody ReactionRequest r, HttpServletRequest req) {
        return players.react(me(req), nickname, r.value());
    }

    @GetMapping("/me/settings")
    public SettingsDto settings(HttpServletRequest req) { return players.settings(me(req)); }

    @PutMapping("/me/settings")
    public SettingsDto updateSettings(@Valid @RequestBody SettingsDto d, HttpServletRequest req) {
        players.updateSettings(me(req), d);
        return players.settings(me(req));
    }

    @PutMapping("/me/status")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void status(@Valid @RequestBody StatusRequest r, HttpServletRequest req) { players.updateStatus(me(req), r.text()); }

    // ----- соцсети: ВКонтакте и Telegram -----
    @GetMapping("/me/socials")
    public SocialsDto mySocials(HttpServletRequest req) { return socials.mine(me(req)); }

    @PutMapping("/me/socials")
    public SocialsDto saveSocials(@Valid @RequestBody SocialsRequest r, HttpServletRequest req) {
        socials.save(me(req), r.vk(), r.telegram());
        return socials.mine(me(req));
    }

    @PutMapping(value = "/me/skin", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void uploadSkin(@RequestParam("file") MultipartFile file,
                           @RequestParam(value = "model", defaultValue = "classic") String model,
                           HttpServletRequest req) throws IOException {
        skins.save(me(req), file.getBytes(), model);
    }

    @DeleteMapping("/me/skin")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteSkin(HttpServletRequest req) { skins.delete(me(req)); }

    // ----- друзья -----
    @GetMapping("/me/friends")
    public FriendsOverview myFriends(HttpServletRequest req) { return friends.overview(me(req)); }

    @PostMapping("/friends/requests/{nickname}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void sendRequest(@PathVariable String nickname, HttpServletRequest req) {
        friends.sendRequest(me(req), players.requireId(nickname));
    }

    @PostMapping("/friends/requests/{nickname}/accept")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void accept(@PathVariable String nickname, HttpServletRequest req) {
        friends.accept(me(req), players.requireId(nickname));
    }

    @DeleteMapping("/friends/requests/{nickname}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removePending(@PathVariable String nickname, HttpServletRequest req) {
        friends.removePending(me(req), players.requireId(nickname));
    }

    @DeleteMapping("/friends/{nickname}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unfriend(@PathVariable String nickname, HttpServletRequest req) {
        friends.unfriend(me(req), players.requireId(nickname));
    }
}
