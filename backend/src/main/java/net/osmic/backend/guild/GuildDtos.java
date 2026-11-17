package net.osmic.backend.guild;

import java.time.Instant;
import java.util.List;
import net.osmic.backend.auth.Dtos.RankDto;

public final class GuildDtos {
    private GuildDtos() {}

    public record GuildBrief(String name, String tag, String emblem, int level, int members) {}
    public record MemberDto(String nickname, RankDto rank, Integer skinVersion, String role, boolean online) {}
    public record Totals(long games, long wins, long kills) {}
    public record GuildViewer(String myRole, boolean invited) {}
    public record GuildDetail(String name, String tag, String emblem, String description, int level, long xp, Instant createdAt,
                              List<MemberDto> members, Totals totals, GuildViewer viewer) {}
    /** Для вкладки «Гильдия» в профиле. */
    public record PlayerGuild(String name, String tag, String emblem, int level, int members, String role, Totals totals) {}
    public record InviteDto(String guildName, String emblem, Instant at) {}
    public record CreateRequest(String name, String tag, String emblem, String description) {}
    public record UpdateRequest(String description, String emblem) {}
    public record RoleRequest(String role) {}
}
