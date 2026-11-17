CREATE TABLE guilds (
    id          BIGSERIAL PRIMARY KEY,
    name        VARCHAR(24) NOT NULL,
    tag         VARCHAR(5),
    emblem      VARCHAR(8) NOT NULL DEFAULT '🛡️',
    description VARCHAR(300) NOT NULL DEFAULT '',
    level       INT NOT NULL DEFAULT 1,       -- повышается игровыми серверами/администрацией
    xp          BIGINT NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX ux_guilds_name ON guilds (lower(name));
CREATE UNIQUE INDEX ux_guilds_tag ON guilds (lower(tag)) WHERE tag IS NOT NULL;

CREATE TABLE guild_members (
    guild_id   BIGINT NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
    account_id UUID NOT NULL UNIQUE REFERENCES accounts(id) ON DELETE CASCADE,  -- один аккаунт = одна гильдия
    role       VARCHAR(8) NOT NULL DEFAULT 'member' CHECK (role IN ('leader','officer','member')),
    joined_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (guild_id, account_id)
);
CREATE UNIQUE INDEX ux_guild_one_leader ON guild_members (guild_id) WHERE role='leader';

CREATE TABLE guild_invites (
    guild_id   BIGINT NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    invited_by UUID REFERENCES accounts(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (guild_id, account_id)
);
