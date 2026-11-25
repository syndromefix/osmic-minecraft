package net.osmic.backend.economy;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;
import java.util.List;

public final class EconomyDtos {
    private EconomyDtos() {}

    public record TxDto(long amount, long balanceAfter, String kind, Instant at) {}
    public record ItemDto(String code, String name, String description, String type, long price, boolean owned, boolean equipped, Integer textureVersion,
                          Integer imageVersion, boolean imageAnimated) {}
    public record PrivilegeItemDto(String code, String name, String description, long price, String colorFrom, String colorVia,
                                   String colorTo, String nickColor, boolean owned, boolean current) {}
    public record BuyoutDto(long id, String type, String reason, String scope, Instant expiresAt, boolean purchasable, String note) {}
    public record BuyoutOverview(long unbanCost, boolean unbanEnabled, long unmuteCost, boolean unmuteEnabled, List<BuyoutDto> items) {}
    public record CapeInfo(long price, boolean unlocked, boolean hasCape, Integer version) {}
    public record PackageDto(String code, String name, long orbitAmount, long bonusOrbit, long priceMinor, String currency) {}
    /** available=false, пока не подключён платёжный провайдер. */
    public record PackagesResponse(boolean available, List<PackageDto> packages) {}
    public record OrderRequest(@NotBlank String packageCode) {}
    public record OrderResponse(String paymentUrl) {}
    /** previous — прежние никнеймы аккаунта (включая ник при регистрации), к которым можно вернуться бесплатно. */
    public record NicknameInfo(long cost, int cooldownDays, Instant nextChangeAt, List<String> previous) {}
    public record NicknameRequest(@NotBlank @Pattern(regexp = "^[A-Za-z0-9_]{3,16}$",
            message = "Никнейм: 3-16 символов, латиница, цифры, _") String nickname) {}
    public record WebhookEvent(String orderRef, String providerPaymentId, String status, long amountMinor, String currency) {}
}
