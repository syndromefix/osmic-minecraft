package net.osmic.backend.economy;

import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.UUID;
import net.osmic.backend.auth.AuthInterceptor;
import net.osmic.backend.auth.Viewers;
import net.osmic.backend.economy.EconomyDtos.ItemDto;
import net.osmic.backend.economy.EconomyDtos.PrivilegeItemDto;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/shop")
public class ShopController {
    private final ShopService shop;
    private final Viewers viewers;

    public ShopController(ShopService shop, Viewers viewers) { this.shop = shop; this.viewers = viewers; }

    private static UUID me(HttpServletRequest req) { return (UUID) req.getAttribute(AuthInterceptor.ACCOUNT_ATTR); }

    @GetMapping("/items")
    public List<ItemDto> items(@RequestParam(required = false) String type, HttpServletRequest req) {
        return shop.items(viewers.optional(req), type);
    }

    @PostMapping("/items/{code}/purchase")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void purchase(@PathVariable String code, HttpServletRequest req) { shop.purchase(me(req), code); }

    @PostMapping("/items/{code}/equip")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void equip(@PathVariable String code, HttpServletRequest req) { shop.equip(me(req), code); }

    @PostMapping("/items/{code}/unequip")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unequip(@PathVariable String code, HttpServletRequest req) { shop.unequip(me(req), code); }

    @GetMapping("/privileges")
    public List<PrivilegeItemDto> privileges(HttpServletRequest req) { return shop.privileges(viewers.optional(req)); }

    @PostMapping("/privileges/{code}/purchase")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void purchasePrivilege(@PathVariable String code, HttpServletRequest req) { shop.purchasePrivilege(me(req), code); }

    @GetMapping("/capes/{code}/texture")
    public ResponseEntity<byte[]> capeTexture(@PathVariable String code) {
        byte[] png = shop.capeTexture(code);
        if (png == null) return ResponseEntity.notFound().build();
        return ResponseEntity.ok().contentType(MediaType.IMAGE_PNG)
                .cacheControl(CacheControl.maxAge(java.time.Duration.ofMinutes(5)).cachePublic())
                .header("X-Content-Type-Options", "nosniff").body(png);
    }
}
