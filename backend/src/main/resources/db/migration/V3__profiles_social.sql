ALTER TABLE accounts ADD COLUMN status_text VARCHAR(100) NOT NULL DEFAULT '';

CREATE TABLE account_settings (
    account_id              UUID PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
    show_friends            BOOLEAN NOT NULL DEFAULT TRUE,
    show_activity           BOOLEAN NOT NULL DEFAULT TRUE,
    show_current_mode       BOOLEAN NOT NULL DEFAULT TRUE,
    stats_public            BOOLEAN NOT NULL DEFAULT TRUE,
    accept_friend_requests  BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE skins (
    account_id UUID PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
    png        BYTEA NOT NULL,
    model      VARCHAR(8) NOT NULL DEFAULT 'classic' CHECK (model IN ('classic','slim')),
    version    INT NOT NULL DEFAULT 1,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE friendships (
    id           BIGSERIAL PRIMARY KEY,
    requester_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    addressee_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    status       VARCHAR(8) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted')),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    responded_at TIMESTAMPTZ,
    CHECK (requester_id <> addressee_id)
);
-- Одна пара аккаунтов = одна запись, независимо от направления.
CREATE UNIQUE INDEX ux_friendships_pair ON friendships (LEAST(requester_id, addressee_id), GREATEST(requester_id, addressee_id));
CREATE INDEX ix_friendships_requester ON friendships (requester_id, status);
CREATE INDEX ix_friendships_addressee ON friendships (addressee_id, status);

CREATE TABLE profile_reactions (
    target_id  UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    voter_id   UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    value      SMALLINT NOT NULL CHECK (value IN (1, -1)),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (target_id, voter_id),           -- один голос на аккаунт
    CHECK (target_id <> voter_id)
);
CREATE INDEX ix_reactions_voter ON profile_reactions (voter_id);
