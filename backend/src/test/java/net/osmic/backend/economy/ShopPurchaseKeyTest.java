package net.osmic.backend.economy;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.util.List;
import java.util.UUID;
import net.osmic.backend.activity.ActivityService;
import net.osmic.backend.common.ApiException;
import net.osmic.backend.common.AuditService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;

/** Ключ журнала при покупке предмета, без базы. Поведение на настоящем PostgreSQL: ShopPurchasePostgresTest. */
class ShopPurchaseKeyTest {
    private static final UUID ACCOUNT = UUID.randomUUID();
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final EconomyService economy = mock(EconomyService.class);
    private final ShopService shop = new ShopService(jdbc, economy, mock(ActivityService.class), mock(AuditService.class));

    @BeforeEach void item() {
        doReturn(List.<Object[]>of(new Object[]{7L, 100L, "Крылья"}))
                .when(jdbc).query(startsWith("SELECT id, price_orbit"), any(RowMapper.class), eq("wings"));
    }

    private void owned(int n) {
        doReturn(n).when(jdbc).queryForObject(startsWith("SELECT count(*) FROM account_items"), eq(Integer.class), eq(ACCOUNT), eq(7L));
    }

    @Test void everyPurchaseHasItsOwnKey() {
        owned(0);
        shop.purchase(ACCOUNT, "wings");
        shop.purchase(ACCOUNT, "wings");
        ArgumentCaptor<String> key = ArgumentCaptor.forClass(String.class);
        verify(economy, times(2)).debit(eq(ACCOUNT), eq(100L), eq("purchase"), key.capture());
        assertNotEquals(key.getAllValues().get(0), key.getAllValues().get(1));
        for (String k : key.getAllValues()) {
            assertTrue(k.startsWith("purchase:" + ACCOUNT + ":7:"), k);
            assertTrue(k.length() <= 100, "idempotency_key VARCHAR(100): " + k.length());
        }
    }

    @Test void ownedItemIsNotDebited() {
        owned(1);
        assertEquals("already_owned", assertThrows(ApiException.class, () -> shop.purchase(ACCOUNT, "wings")).code());
        verify(economy).lockBalance(ACCOUNT);
        verify(economy, never()).debit(any(), anyLong(), any(), any());
    }
}
