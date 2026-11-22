package net.osmic.backend.guild;

import java.time.Instant;
import java.util.List;
import net.osmic.backend.auth.Dtos.RankDto;

public final class GuildDtos {
    private GuildDtos() {}

    public record GuildBrief(String name, String tag, String color, String emblem, int level, int members, long wins, Integer avatarVersion) {}
    public record MemberDto(String nickname, RankDto rank, Integer skinVersion, String role, boolean online) {}
    public record Totals(long games, long wins, long kills) {}
    public record GuildViewer(String myRole, boolean invited) {}
    public record GuildDetail(String name, String tag, String color, String emblem, String description, int level, long xp, Instant createdAt,
                              Integer avatarVersion, Integer bannerVersion, List<MemberDto> members, Totals totals, GuildViewer viewer) {}
    /** Для вкладки «Гильдия» и значка гильдии в профиле. */
    public record PlayerGuild(String name, String tag, String color, String emblem, Integer avatarVersion, int level, int members, String role, Totals totals) {}
    public record InviteDto(String guildName, String emblem, String color, Instant at) {}
    public record UpdateRequest(String description, String emblem) {}
    public record RoleRequest(String role) {}

    // ---- запросы от игровых серверов ----
    public record GameCreate(String leader, String name, String tag, String color, String emblem, String description) {}
    public record GameUpdate(String color, Integer level, Long xp, String description, String tag) {}
    public record GameMember(String nickname, String role) {}
}
