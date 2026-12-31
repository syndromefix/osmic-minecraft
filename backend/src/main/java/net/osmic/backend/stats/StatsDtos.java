package net.osmic.backend.stats;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.List;
import java.util.Map;

public final class StatsDtos {
    private StatsDtos() {}

    // ---- публичные ----
    public record ModeStatDto(String mode, long games, long wins, long losses, long kills, long deaths, double kd,
                              long playtimeSeconds, Map<String, Long> extra) {}
    public record DayDto(String date, int matches) {}
    public record StatsResponse(List<ModeStatDto> modes, List<DayDto> activity) {}
    public record AchievementDto(String code, String name, String description, String rarity, String category, String icon,
                                 boolean secret, boolean unlocked, Instant unlockedAt, long progress, Long threshold) {}
    public record MatchDto(String mode, String submode, String result, Instant at, int durationSeconds, int kills, int deaths,
                           Integer place, List<String> participants) {}
    public record ActivityDto(String type, String text, Instant at) {}
    public record PunishmentDto(String type, String reason, String scope, String issuedBy, Instant issuedAt, Instant expiresAt, String status, boolean boughtOut) {}
    public record LeaderRow(int pos, String nickname, String nickColor, Integer skinVersion, long value) {}
    public record GuildLeaderRow(int pos, String name, String color, String emblem, int level, int members, long value, Integer avatarVersion) {}

    // ---- внутренние (игровые серверы) ----
    public record PlayerResult(@NotBlank String nickname, @NotBlank String result, @Min(0) int kills, @Min(0) int deaths,
                               Integer place, Map<String, Long> extra) {}
    public record MatchSubmit(@NotBlank @Size(max = 64) String externalId, @NotBlank String mode, @Size(max = 32) String submode,
                              @Min(0) int durationSeconds, Instant finishedAt,
                              @NotEmpty @Size(max = 100) List<@NotNull @Valid PlayerResult> players) {}
    public record PlaytimeEntry(@NotBlank String nickname, @Min(0) long seconds, @Min(0) int kills, @Min(0) int deaths, Map<String, Long> extra) {}
    public record PlaytimeSubmit(@NotBlank @Size(max = 64) String batchId, @NotBlank String mode,
                                 @NotEmpty @Size(max = 500) List<@NotNull @Valid PlaytimeEntry> entries) {}
    public record PresenceSubmit(@NotBlank String nickname, boolean online, String mode) {}
    public record OnlineSubmit(@NotBlank String mode, @Min(0) int count) {}
    public record IngestResult(boolean duplicate, int recorded, List<String> unknownPlayers) {}
}
