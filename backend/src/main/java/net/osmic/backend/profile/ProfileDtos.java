package net.osmic.backend.profile;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import net.osmic.backend.auth.Dtos.RankDto;

/** Внутренние ID в DTO отсутствуют намеренно. */
public final class ProfileDtos {
    private ProfileDtos() {}

    public record ViewerDto(boolean isSelf, String friendStatus, int myReaction) {}

    public record GuildBadge(String name, String tag, String color) {}

    /** Привязанная соцсеть: network = vk | telegram, url собирается сервером из имени профиля. */
    public record SocialLinkDto(String network, String handle, String url) {}
    public record SocialsDto(String vk, String telegram) {}
    public record SocialsRequest(@Size(max = 200) String vk, @Size(max = 200) String telegram) {}

    public record ProfileDto(String nickname, RankDto rank, String statusText,
                             Instant registeredAt, boolean online, String currentMode,
                             int likes, int dislikes, Integer skinVersion,
                             Integer friendsCount, boolean friendsVisible, GuildBadge guild,
                             List<SocialLinkDto> socials, ViewerDto viewer) {
        public ProfileDto withViewer(ViewerDto v) {
            return new ProfileDto(nickname, rank, statusText, registeredAt, online, currentMode,
                    likes, dislikes, skinVersion, friendsCount, friendsVisible, guild, socials, v);
        }
    }

    public record BriefDto(String nickname, RankDto rank, boolean online, Integer skinVersion) {}
    public record PageDto<T>(List<T> items, long total, int page, int size) {}
    /** В истории реакций раскрывается только цвет ника, название ранга не показывается. */
    public record ReactionDto(String nickname, String nickColor, int value, Instant at, Integer skinVersion) {}
    public record ReactionRequest(@NotNull @Min(-1) @Max(1) Integer value) {}
    public record ReactionResult(int likes, int dislikes, int myReaction) {}
    public record SettingsDto(@NotNull Boolean showFriends, @NotNull Boolean showActivity, @NotNull Boolean showCurrentMode,
                              @NotNull Boolean statsPublic, @NotNull Boolean acceptFriendRequests,
                              @NotNull Boolean notifySocial, @NotNull Boolean notifyForum) {}
    public record StatusRequest(@NotNull @Size(max = 100) String text) {}
    public record FriendsOverview(List<BriefDto> friends, List<BriefDto> incoming, List<BriefDto> outgoing) {}
}
