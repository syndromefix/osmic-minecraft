package net.osmic.backend.economy;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import net.osmic.backend.auth.AuthInterceptor;
import net.osmic.backend.economy.EconomyDtos.*;
import net.osmic.backend.profile.ProfileDtos.PageDto;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
public class EconomyController {
    private final EconomyService economy;
    private final PaymentService payments;
    private final NicknameService nicknames;

    public EconomyController(EconomyService economy, PaymentService payments, NicknameService nicknames) {
        this.economy = economy; this.payments = payments; this.nicknames = nicknames;
    }

    private static UUID me(HttpServletRequest req) { return (UUID) req.getAttribute(AuthInterceptor.ACCOUNT_ATTR); }

    @GetMapping("/me/orbit/transactions")
    public PageDto<TxDto> history(@RequestParam(defaultValue = "0") int page, HttpServletRequest req) {
        return economy.history(me(req), page);
    }

    @GetMapping("/payments/packages")
    public PackagesResponse packages() { return payments.packages(); }

    @PostMapping("/payments/orders")
    public OrderResponse order(@Valid @RequestBody OrderRequest r, HttpServletRequest req) {
        return payments.createOrder(me(req), r.packageCode());
    }

    /** Публичный, но защищён подписью. Тело читаем как строку — подпись считается от сырых байтов. */
    @PostMapping(value = "/payments/webhook", consumes = "application/json")
    public void webhook(@RequestBody String raw, @RequestHeader(value = "X-Osmic-Signature", required = false) String sig) {
        payments.webhook(raw, sig);
    }

    @GetMapping("/me/nickname-change")
    public NicknameInfo nicknameInfo(HttpServletRequest req) { return nicknames.info(me(req)); }

    @PostMapping("/me/nickname-change")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changeNickname(@Valid @RequestBody NicknameRequest r, HttpServletRequest req) {
        nicknames.change(me(req), r.nickname());
    }
}
