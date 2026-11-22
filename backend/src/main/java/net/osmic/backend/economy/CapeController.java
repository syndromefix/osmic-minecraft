package net.osmic.backend.economy;

import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.time.Duration;
import net.osmic.backend.auth.Viewers;
import net.osmic.backend.economy.EconomyDtos.CapeInfo;
import net.osmic.backend.profile.PlayerService;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1")
public class CapeController {
    private final CapeService capes;
    private final PlayerService players;
    private final Viewers viewers;

    public CapeController(CapeService capes, PlayerService players, Viewers viewers) { this.capes = capes; this.players = players; this.viewers = viewers; }

    @GetMapping("/me/cape")
    public CapeInfo info(HttpServletRequest req) { return capes.info(viewers.require(req)); }

    @PostMapping("/me/cape/purchase")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void purchase(HttpServletRequest req) { capes.purchase(viewers.require(req)); }

    @PutMapping(value = "/me/cape", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void upload(@RequestParam("file") MultipartFile file, HttpServletRequest req) throws IOException {
        capes.upload(viewers.require(req), file.getBytes());
    }

    @DeleteMapping("/me/cape")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remove(HttpServletRequest req) { capes.remove(viewers.require(req)); }

    /** Плащ игрока (PNG) — для 3D-просмотра и игровых клиентов. */
    @GetMapping("/players/{nickname}/cape")
    public ResponseEntity<byte[]> cape(@PathVariable String nickname) {
        Object[] c = capes.publicCape(players.requireId(nickname));
        if (c == null) return ResponseEntity.notFound().build();
        return ResponseEntity.ok().contentType(MediaType.IMAGE_PNG).eTag("\"v" + c[1] + "\"")
                .cacheControl(CacheControl.maxAge(Duration.ofMinutes(5)).cachePublic())
                .header("X-Content-Type-Options", "nosniff").body((byte[]) c[0]);
    }
}
