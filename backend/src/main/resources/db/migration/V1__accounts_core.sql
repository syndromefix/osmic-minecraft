-- Независимые аккаунты: никакой сущности "владелец", объединяющей аккаунты.
CREATE TABLE privileges (
    id          SMALLSERIAL PRIMARY KEY,
    code        VARCHAR(32) NOT NULL UNIQUE,
    display_name VARCHAR(64) NOT NULL,
    weight      INT NOT NULL DEFAULT 0,      -- порядок сортировки
    color_from  VARCHAR(7),
    color_to    VARCHAR(7)
);
-- Только базовая запись. Остальные привилегии (NOVA, LUNA и т.д.) добавляются
-- из реальной конфигурации проекта, а не придумываются здесь.
INSERT INTO privileges (code, display_name, weight) VALUES ('player', 'Игрок', 0);

CREATE TABLE accounts (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email             VARCHAR(254) NOT NULL,
    nickname          VARCHAR(16)  NOT NULL,
    password_hash     VARCHAR(100) NOT NULL,
    privilege_id      SMALLINT NOT NULL REFERENCES privileges(id) DEFAULT 1,
    email_verified_at TIMESTAMPTZ,
    orbit_balance     BIGINT NOT NULL DEFAULT 0 CHECK (orbit_balance >= 0),
    status            VARCHAR(16) NOT NULL DEFAULT 'active',
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX ux_accounts_email ON accounts (lower(email));
CREATE UNIQUE INDEX ux_accounts_nickname ON accounts (lower(nickname));

CREATE TABLE email_verification_codes (
    id          BIGSERIAL PRIMARY KEY,
    account_id  UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    code_hash   VARCHAR(64) NOT NULL,        -- HMAC-SHA256, сам код не хранится
    expires_at  TIMESTAMPTZ NOT NULL,
    attempts    INT NOT NULL DEFAULT 0,
    consumed_at TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_evc_account ON email_verification_codes (account_id, created_at DESC);

CREATE TABLE sessions (
    id           BIGSERIAL PRIMARY KEY,
    account_id   UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    token_hash   VARCHAR(64) NOT NULL UNIQUE, -- SHA-256 от токена
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at   TIMESTAMPTZ NOT NULL,
    last_used_at TIMESTAMPTZ,
    revoked_at   TIMESTAMPTZ,
    user_agent   VARCHAR(255),
    ip           VARCHAR(45)
);
CREATE INDEX ix_sessions_account ON sessions (account_id);

-- Журнал ORBIT: только серверные операции, идемпотентность по ключу.
CREATE TABLE orbit_transactions (
    id              BIGSERIAL PRIMARY KEY,
    account_id      UUID NOT NULL REFERENCES accounts(id),
    amount          BIGINT NOT NULL CHECK (amount <> 0),
    balance_after   BIGINT NOT NULL CHECK (balance_after >= 0),
    kind            VARCHAR(32) NOT NULL,
    idempotency_key VARCHAR(100) NOT NULL UNIQUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_orbit_tx_account ON orbit_transactions (account_id, created_at DESC);

CREATE TABLE audit_log (
    id               BIGSERIAL PRIMARY KEY,
    actor_account_id UUID,
    action           VARCHAR(64) NOT NULL,
    target           VARCHAR(128),
    details          JSONB,
    ip               VARCHAR(45),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_audit_created ON audit_log (created_at DESC);
