-- Привязка профиля к соцсетям (ВКонтакте, Telegram): хранится только короткое имя профиля (handle),
-- ссылка собирается из него на сервере. Один профиль соцсети можно привязать только к одному аккаунту.
CREATE TABLE social_links (
    account_id UUID        NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    network    VARCHAR(16) NOT NULL CHECK (network IN ('vk', 'telegram')),
    handle     VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (account_id, network)
);
CREATE UNIQUE INDEX ux_social_links_handle ON social_links (network, lower(handle));
