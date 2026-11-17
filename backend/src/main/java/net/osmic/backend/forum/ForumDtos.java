package net.osmic.backend.forum;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import net.osmic.backend.auth.Dtos.RankDto;
import net.osmic.backend.profile.ProfileDtos.PageDto;

public final class ForumDtos {
    private ForumDtos() {}

    public record LastDto(long topicId, String title, String author, String nickColor, Instant at) {}
    public record BoardDto(int id, String name, String description, String icon, boolean staffOnly, long topics, long posts, LastDto last) {}
    public record CategoryDto(int id, String name, List<BoardDto> boards) {}
    public record TopicBrief(long id, String title, int boardId, String boardName, String author, String authorColor, boolean pinned,
                             boolean closed, long replies, int views, Instant createdAt, Instant lastPostAt, String lastAuthor) {}
    public record ForumStats(long topics, long posts, long members) {}
    public record ForumHome(List<CategoryDto> categories, ForumStats stats, List<TopicBrief> latest, List<TopicBrief> popular) {}
    public record BoardPage(int id, String name, String description, boolean canCreate, PageDto<TopicBrief> topics) {}

    public record AuthorDto(String nickname, RankDto rank, Integer skinVersion, Instant registeredAt, long postCount) {}
    public record QuoteDto(long id, String author, String excerpt) {}
    public record PostDto(long id, AuthorDto author, String body, Instant createdAt, Instant editedAt, boolean deleted, QuoteDto quote,
                          Map<String, Integer> reactions, String myReaction, boolean canEdit, boolean canDelete) {}
    public record TopicPage(long id, String title, int boardId, String boardName, boolean pinned, boolean closed, int views, Instant createdAt,
                            boolean subscribed, boolean canReply, boolean canModerate, PageDto<PostDto> posts) {}
    public record DraftDto(long id, Integer boardId, String title, String body, Instant updatedAt) {}

    public record NewTopic(String title, String body, Long draftId) {}
    public record NewPost(String body, Long quotePostId) {}
    public record EditPost(String body) {}
    public record ReactRequest(String kind) {}
    public record ReportRequest(String reason) {}
    public record DraftRequest(Long id, Integer boardId, String title, String body) {}
    public record ReasonRequest(String reason) {}
    public record BlockRequest(Integer days, String reason) {}
    public record MoveRequest(int boardId) {}
    public record FlagRequest(boolean value) {}
    public record IdResult(long id) {}
    public record ReportDto(long id, long postId, long topicId, String topicTitle, String reporter, String postAuthor, String excerpt, String reason, Instant at) {}
}
