-- Роли и права админ-панели. Список прав (строки) задан в коде (Perm.java), здесь хранятся назначения.
CREATE TABLE roles (
    id         SMALLSERIAL PRIMARY KEY,
    code       VARCHAR(32) NOT NULL UNIQUE,
    name       VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE role_permissions (
    role_id    SMALLINT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission VARCHAR(48) NOT NULL,
    PRIMARY KEY (role_id, permission)
);
CREATE TABLE account_roles (
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    role_id    SMALLINT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    granted_by UUID REFERENCES accounts(id) ON DELETE SET NULL,
    granted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (account_id, role_id)
);

CREATE TABLE news (
    id         BIGSERIAL PRIMARY KEY,
    kind       VARCHAR(8) NOT NULL DEFAULT 'news' CHECK (kind IN ('news','update','event')),
    title      VARCHAR(120) NOT NULL,
    body       TEXT NOT NULL,
    author_id  UUID REFERENCES accounts(id) ON DELETE SET NULL,
    published  BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_news_created ON news (created_at DESC);

CREATE TABLE seasons (
    id        SMALLSERIAL PRIMARY KEY,
    name      VARCHAR(64) NOT NULL,
    starts_at TIMESTAMPTZ NOT NULL,
    ends_at   TIMESTAMPTZ NOT NULL CHECK (ends_at > starts_at)
);
