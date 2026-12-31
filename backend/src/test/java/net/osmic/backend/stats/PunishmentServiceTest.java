package net.osmic.backend.stats;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import net.osmic.backend.admin.PermissionService;
import net.osmic.backend.common.ApiException;
import net.osmic.backend.common.AuditService;
import net.osmic.backend.stats.StatsDtos.PunishmentDto;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;

/** Логика без БД; сам SQL здесь не выполняется. */
class PunishmentServiceTest {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final PunishmentService service = new PunishmentService(jdbc, mock(AuditService.class), mock(PermissionService.class));
    private final UUID id = UUID.randomUUID();
    private final PunishmentDto mute = new PunishmentDto("mute", "Спам", "network", "Admin", Instant.now(), null, "active", false);

    private void account(String status) {
        doReturn(List.of(new PunishmentService.Account(id, status))).when(jdbc).query(contains("FROM accounts WHERE"), any(RowMapper.class), eq("Tester"));
    }
    private void punishments(PunishmentDto... rows) {
        doReturn(List.of(rows)).when(jdbc).query(contains("FROM punishments"), any(RowMapper.class), eq(id));
    }

    @Test void activeQueryHasNoLimitAndNoInternalNote() {
        service.active(id);
        ArgumentCaptor<String> sql = ArgumentCaptor.forClass(String.class);
        verify(jdbc).query(sql.capture(), any(RowMapper.class), eq(id));
        assertFalse(sql.getValue().toUpperCase().contains("LIMIT"));
        assertFalse(sql.getValue().contains("internal_note"));
    }

    @Test void activeAccountGetsOnlyRealPunishments() {
        account("active");
        punishments(mute);
        assertEquals(List.of(mute), service.activeForServer("Tester"));
    }

    @Test void activeAccountWithoutPunishmentsGetsEmptyList() {
        account("active");
        punishments();
        assertEquals(List.of(), service.activeForServer("Tester"));
    }

    @Test void disabledAccountIsReportedAsBanFollowedByRealPunishments() {
        account("disabled");
        punishments(mute);
        List<PunishmentDto> r = service.activeForServer("Tester");
        assertEquals(2, r.size());
        PunishmentDto ban = r.get(0);
        assertEquals("ban", ban.type());
        assertEquals("active", ban.status());
        assertEquals("network", ban.scope());
        assertEquals(PunishmentService.DISABLED_REASON, ban.reason());
        assertNotNull(ban.issuedAt());
        assertNull(ban.expiresAt());
        assertEquals(mute, r.get(1));
    }

    @Test void unknownNicknameIsNotFound() {
        assertEquals(HttpStatus.NOT_FOUND, assertThrows(ApiException.class, () -> service.activeForServer("Nobody")).status());
    }

    @Test void malformedNicknameIsNotFoundWithoutQuery() {
        for (String nick : new String[]{null, "", "ab", "a b c", "ник"})
            assertEquals(HttpStatus.NOT_FOUND, assertThrows(ApiException.class, () -> service.activeForServer(nick)).status());
        verifyNoInteractions(jdbc);
    }
}
