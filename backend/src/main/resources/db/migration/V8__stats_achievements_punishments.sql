-- Матчи (история) и события статистики (единственный источник для профиля и лидербордов).
CREATE TABLE matches (
    id               BIGSERIAL PRIMARY KEY,
    external_id      VARCHAR(64) NOT NULL UNIQUE,   -- идемпотентность: тот же матч не запишется дважды
    mode             VARCHAR(24) NOT NULL,
    submode          VARCHAR(32),
    duration_seconds INT NOT NULL CHECK (duration_seconds >= 0),
    finished_at      TIMESTAMPTZ NOT NULL,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE match_players (
    match_id   BIGINT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    result     VARCHAR(8) NOT NULL CHECK (result IN ('win','loss','draw')),
    kills      INT NOT NULL DEFAULT 0,
    deaths     INT NOT NULL DEFAULT 0,
    place      INT,
    PRIMARY KEY (match_id, account_id)
);
CREATE INDEX ix_mp_account ON match_players (account_id, match_id DESC);

CREATE TABLE stat_events (
    id               BIGSERIAL PRIMARY KEY,
    account_id       UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    mode             VARCHAR(24) NOT NULL,
    games            INT NOT NULL DEFAULT 0,
    wins             INT NOT NULL DEFAULT 0,
    losses           INT NOT NULL DEFAULT 0,
    kills            INT NOT NULL DEFAULT 0,
    deaths           INT NOT NULL DEFAULT 0,
    playtime_seconds BIGINT NOT NULL DEFAULT 0,
    extra            JSONB NOT NULL DEFAULT '{}',     -- числовые показатели режима (beds_broken, wins_murderer ...)
    source_id        VARCHAR(100) UNIQUE,             -- идемпотентность пакетов от серверов
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_stat_account_mode ON stat_events (account_id, mode);
CREATE INDEX ix_stat_mode_time ON stat_events (mode, created_at);

CREATE TABLE achievements (
    id          BIGSERIAL PRIMARY KEY,
    code        VARCHAR(48) NOT NULL UNIQUE,
    name        VARCHAR(80) NOT NULL,
    description VARCHAR(300) NOT NULL DEFAULT '',
    rarity      VARCHAR(10) NOT NULL DEFAULT 'common' CHECK (rarity IN ('common','rare','epic','legendary')),
    category    VARCHAR(16) NOT NULL DEFAULT 'general'
                CHECK (category IN ('general','bedwars','skywars','murdermystery','anarchy','vanilla','social','seasonal')),
    secret      BOOLEAN NOT NULL DEFAULT FALSE,
    icon        VARCHAR(8) NOT NULL DEFAULT '🏆',
    stat_mode   VARCHAR(24),     -- режим для автоматического условия; '*' = все режимы; NULL = выдаётся вручную/сервером
    stat_key    VARCHAR(32),     -- games|wins|losses|kills|deaths|playtime_seconds или ключ из extra
    threshold   BIGINT CHECK (threshold IS NULL OR threshold > 0),
    active      BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE TABLE account_achievements (
    account_id     UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    achievement_id BIGINT NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
    unlocked_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (account_id, achievement_id)
);

CREATE TABLE punishments (
    id            BIGSERIAL PRIMARY KEY,
    account_id    UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    type          VARCHAR(8) NOT NULL CHECK (type IN ('ban','mute','kick','warn')),
    reason        VARCHAR(300) NOT NULL,
    scope         VARCHAR(24) NOT NULL DEFAULT 'network',  -- network или код режима
    issued_by     UUID REFERENCES accounts(id) ON DELETE SET NULL,
    issued_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at    TIMESTAMPTZ,                              -- NULL = бессрочно
    revoked_at    TIMESTAMPTZ,
    revoked_by    UUID REFERENCES accounts(id) ON DELETE SET NULL,
    internal_note VARCHAR(500)                              -- служебная заметка, публично не показывается
);
CREATE INDEX ix_punish_account ON punishments (account_id, issued_at DESC);
