-- Настройки, редактируемые администрацией (позже — через админ-панель).
CREATE TABLE settings (
    key        VARCHAR(64) PRIMARY KEY,
    value      VARCHAR(256) NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Значения по умолчанию (заглушки до админ-панели; меняются UPDATE-ом).
INSERT INTO settings (key, value) VALUES ('nickname_change_cost', '100'), ('nickname_change_cooldown_days', '30');

CREATE TABLE nickname_history (
    id           BIGSERIAL PRIMARY KEY,
    account_id   UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    old_nickname VARCHAR(16) NOT NULL,
    new_nickname VARCHAR(16) NOT NULL,
    cost         BIGINT NOT NULL,
    changed_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_nick_hist_account ON nickname_history (account_id, changed_at DESC);

-- Каталог косметики. Цена хранится только здесь: клиенту цену доверять нельзя.
CREATE TABLE cosmetic_items (
    id          BIGSERIAL PRIMARY KEY,
    code        VARCHAR(48) NOT NULL UNIQUE,
    name        VARCHAR(64) NOT NULL,
    description VARCHAR(255) NOT NULL DEFAULT '',
    type        VARCHAR(16) NOT NULL CHECK (type IN ('cape','pet','wings','aura','hands','legs','head','effect')),
    price_orbit BIGINT NOT NULL CHECK (price_orbit > 0),
    active      BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order  INT NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Покупка единоразовая: PK не даёт купить предмет дважды.
CREATE TABLE account_items (
    account_id  UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    item_id     BIGINT NOT NULL REFERENCES cosmetic_items(id),
    price_paid  BIGINT NOT NULL,
    acquired_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (account_id, item_id)
);

-- Один надетый предмет на каждый тип.
CREATE TABLE account_equipped (
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    type       VARCHAR(16) NOT NULL,
    item_id    BIGINT NOT NULL REFERENCES cosmetic_items(id),
    PRIMARY KEY (account_id, type)
);

CREATE TABLE orbit_packages (
    id          BIGSERIAL PRIMARY KEY,
    code        VARCHAR(48) NOT NULL UNIQUE,
    name        VARCHAR(64) NOT NULL,
    orbit_amount BIGINT NOT NULL CHECK (orbit_amount > 0),
    bonus_orbit BIGINT NOT NULL DEFAULT 0 CHECK (bonus_orbit >= 0),
    price_minor BIGINT NOT NULL CHECK (price_minor > 0),   -- в минимальных единицах (копейки/центы)
    currency    CHAR(3) NOT NULL,
    active      BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order  INT NOT NULL DEFAULT 0
);

CREATE TABLE payment_orders (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id          UUID NOT NULL REFERENCES accounts(id),
    package_id          BIGINT NOT NULL REFERENCES orbit_packages(id),
    orbit_total         BIGINT NOT NULL,        -- снимок: orbit_amount + bonus на момент заказа
    amount_minor        BIGINT NOT NULL,
    currency            CHAR(3) NOT NULL,
    status              VARCHAR(12) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','failed')),
    provider_payment_id VARCHAR(100) UNIQUE,    -- защита от повторного зачисления одного платежа
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    paid_at             TIMESTAMPTZ
);
CREATE INDEX ix_orders_account ON payment_orders (account_id, created_at DESC);
