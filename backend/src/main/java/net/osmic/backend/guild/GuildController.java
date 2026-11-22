package net.osmic.backend.guild;

import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import net.osmic.backend.auth.Viewers;
import net.osmic.backend.guild.GuildDtos.*;
import net.osmic.backend.media.ImageSupport;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.multipart.MultipartFile;
import java.io.IOException;
import net.osmic.backend.profile.PlayerService;
import net.osmic.backend.profile.ProfileDtos.PageDto;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
public class GuildController {
    private final GuildService guilds;
    private final PlayerService players;
    private final Viewers viewers;

    public GuildController(GuildService guilds, PlayerService players, Viewers viewers) { this.guilds = guilds; this.players = players; this.viewers = viewers; }

    @GetMapping("/guilds")
    public PageDto<GuildBrief> list(@RequestParam(required = false) String query, @RequestParam(required = false) String sort,
                                    @RequestParam(required = false) String dir, @RequestParam(defaultValue = "0") int minMembers,
                                    @RequestParam(defaultValue = "0") int minLevel, @RequestParam(defaultValue = "0") int page) {
        return guilds.list(query, sort, dir, minMembers, minLevel, page, 24);
    }

    @GetMapping("/guilds/{name}")
    public GuildDetail detail(@PathVariable String name, HttpServletRequest req) { return guilds.detail(name, viewers.optional(req)); }

    @GetMapping("/players/{nickname}/guild")
    public PlayerGuild ofPlayer(@PathVariable String nickname) { return guilds.ofPlayer(players.requireId(nickname)); }

    @PutMapping("/guilds/mine")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void update(@RequestBody UpdateRequest r, HttpServletRequest req) { guilds.update(viewers.require(req), r); }

    @DeleteMapping("/guilds/mine")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void disband(HttpServletRequest req) { guilds.disband(viewers.require(req)); }

    @PostMapping("/guilds/mine/leave")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void leave(HttpServletRequest req) { guilds.leave(viewers.require(req)); }

    @PostMapping("/guilds/mine/invite/{nickname}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void invite(@PathVariable String nickname, HttpServletRequest req) { guilds.invite(viewers.require(req), nickname); }

    @PostMapping("/guilds/mine/kick/{nickname}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void kick(@PathVariable String nickname, HttpServletRequest req) { guilds.kick(viewers.require(req), nickname); }

    @PostMapping("/guilds/mine/role/{nickname}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void role(@PathVariable String nickname, @RequestBody RoleRequest r, HttpServletRequest req) { guilds.setRole(viewers.require(req), nickname, r.role()); }

    @PostMapping("/guilds/mine/transfer/{nickname}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void transfer(@PathVariable String nickname, HttpServletRequest req) { guilds.transfer(viewers.require(req), nickname); }

    @GetMapping("/me/guild-invites")
    public List<InviteDto> invites(HttpServletRequest req) { return guilds.invites(viewers.require(req)); }

    @PostMapping("/guilds/invites/{name}/accept")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void accept(@PathVariable String name, HttpServletRequest req) { guilds.acceptInvite(viewers.require(req), name); }

    @PostMapping("/guilds/invites/{name}/decline")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void decline(@PathVariable String name, HttpServletRequest req) { guilds.declineInvite(viewers.require(req), name); }

    // ----- картинки гильдии -----
    @PutMapping(value = "/guilds/mine/{kind}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void setImage(@PathVariable String kind, @RequestParam("file") MultipartFile file, HttpServletRequest req) throws IOException {
        guilds.setImage(viewers.require(req), kind, file.getBytes());
    }

    @DeleteMapping("/guilds/mine/{kind}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void clearImage(@PathVariable String kind, HttpServletRequest req) { guilds.clearImage(viewers.require(req), kind); }

    @GetMapping("/guilds/{name}/{kind}")
    public ResponseEntity<byte[]> image(@PathVariable String name, @PathVariable String kind) {
        Object[] img = guilds.image(name, kind);
        if (img == null) return ResponseEntity.notFound().build();
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(ImageSupport.mime((String) img[1])))
                .eTag("\"v" + img[2] + "\"").cacheControl(CacheControl.maxAge(java.time.Duration.ofMinutes(10)).cachePublic())
                .header("X-Content-Type-Options", "nosniff").body((byte[]) img[0]);
    }
}
