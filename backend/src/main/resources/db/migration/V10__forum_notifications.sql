ALTER TABLE account_settings
    ADD COLUMN notify_social BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN notify_forum  BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE notifications (
    id         BIGSERIAL PRIMARY KEY,
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    type       VARCHAR(24) NOT NULL,
    text       VARCHAR(300) NOT NULL,
    link       VARCHAR(200),
    read_at    TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_notif_account ON notifications (account_id, created_at DESC);
CREATE INDEX ix_notif_unread ON notifications (account_id) WHERE read_at IS NULL;

CREATE TABLE forum_categories (
    id         SMALLSERIAL PRIMARY KEY,
    name       VARCHAR(64) NOT NULL,
    sort_order INT NOT NULL DEFAULT 0
);
CREATE TABLE forum_boards (
    id                SMALLSERIAL PRIMARY KEY,
    category_id       SMALLINT NOT NULL REFERENCES forum_categories(id) ON DELETE CASCADE,
    name              VARCHAR(64) NOT NULL,
    description       VARCHAR(200) NOT NULL DEFAULT '',
    icon              VARCHAR(8) NOT NULL DEFAULT '💬',
    sort_order        INT NOT NULL DEFAULT 0,
    staff_only_topics BOOLEAN NOT NULL DEFAULT FALSE   -- создавать темы может только модерация (новости, правила)
);
CREATE TABLE forum_topics (
    id           BIGSERIAL PRIMARY KEY,
    board_id     SMALLINT NOT NULL REFERENCES forum_boards(id) ON DELETE CASCADE,
    author_id    UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    title        VARCHAR(120) NOT NULL,
    pinned       BOOLEAN NOT NULL DEFAULT FALSE,
    closed       BOOLEAN NOT NULL DEFAULT FALSE,
    deleted      BOOLEAN NOT NULL DEFAULT FALSE,
    views        INT NOT NULL DEFAULT 0,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_post_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_topics_board ON forum_topics (board_id, pinned DESC, last_post_at DESC);
CREATE TABLE forum_posts (
    id            BIGSERIAL PRIMARY KEY,
    topic_id      BIGINT NOT NULL REFERENCES forum_topics(id) ON DELETE CASCADE,
    author_id     UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    body          TEXT NOT NULL,
    quote_post_id BIGINT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    edited_at     TIMESTAMPTZ,
    deleted       BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE INDEX ix_posts_topic ON forum_posts (topic_id, id);
CREATE INDEX ix_posts_author ON forum_posts (author_id);
CREATE TABLE forum_reactions (
    post_id    BIGINT NOT NULL REFERENCES forum_posts(id) ON DELETE CASCADE,
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    kind       VARCHAR(8) NOT NULL CHECK (kind IN ('like','love','laugh','wow')),
    PRIMARY KEY (post_id, account_id)
);
CREATE TABLE forum_subscriptions (
    topic_id   BIGINT NOT NULL REFERENCES forum_topics(id) ON DELETE CASCADE,
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    PRIMARY KEY (topic_id, account_id)
);
CREATE TABLE forum_reports (
    id          BIGSERIAL PRIMARY KEY,
    post_id     BIGINT NOT NULL REFERENCES forum_posts(id) ON DELETE CASCADE,
    reporter_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    reason      VARCHAR(300) NOT NULL,
    status      VARCHAR(8) NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
    handled_by  UUID REFERENCES accounts(id) ON DELETE SET NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (post_id, reporter_id)
);
CREATE TABLE forum_drafts (
    id         BIGSERIAL PRIMARY KEY,
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    board_id   SMALLINT REFERENCES forum_boards(id) ON DELETE SET NULL,
    title      VARCHAR(120) NOT NULL DEFAULT '',
    body       TEXT NOT NULL DEFAULT '',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_drafts_account ON forum_drafts (account_id, updated_at DESC);
CREATE TABLE forum_blocks (
    account_id UUID PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
    until      TIMESTAMPTZ,            -- NULL = бессрочно
    reason     VARCHAR(300) NOT NULL,
    issued_by  UUID REFERENCES accounts(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE forum_warnings (
    id         BIGSERIAL PRIMARY KEY,
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    reason     VARCHAR(300) NOT NULL,
    issued_by  UUID REFERENCES accounts(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Структура форума по умолчанию (настраивается в админ-панели).
INSERT INTO forum_categories (name, sort_order) VALUES
    ('О проекте', 10), ('Игровые режимы', 20), ('Сообщество', 30), ('Поддержка', 40),
    ('Жалобы и обращения', 50), ('Предложения', 60);
INSERT INTO forum_boards (category_id, name, description, icon, sort_order, staff_only_topics)
SELECT c.id, b.name, b.descr, b.icon, b.ord, b.staff
FROM (VALUES
    ('О проекте','Новости OSMIC','Официальные новости проекта','📰',10,true),
    ('О проекте','Обновления','Список изменений и обновлений','🛠️',20,true),
    ('О проекте','Объявления','Важные объявления администрации','📢',30,true),
    ('О проекте','Правила проекта','Правила сервера и форума','📜',40,true),
    ('Игровые режимы','Minigames','BedWars, SkyWars, Murder Mystery','🎮',10,false),
    ('Игровые режимы','Anarchy','Обсуждение режима Anarchy','⚔️',20,false),
    ('Игровые режимы','Vanilla Survival','Обсуждение режима Vanilla Survival','🌲',30,false),
    ('Сообщество','Медиа','Видео, скриншоты, стримы','🎬',10,false),
    ('Сообщество','Флудилка','Общение на любые темы','💬',20,false),
    ('Поддержка','Помощь','Вопросы по игре','❓',10,false),
    ('Поддержка','Технические проблемы','Ошибки, вылеты, лаунчер','🧰',20,false),
    ('Поддержка','Вопросы по аккаунту','Доступ, почта, пароль','🔑',30,false),
    ('Поддержка','Вопросы по донату','Покупки и ORBIT','💳',40,false),
    ('Жалобы и обращения','Жалобы на игроков','Нарушения правил игроками','🚨',10,false),
    ('Жалобы и обращения','Жалобы на персонал','Жалобы на действия персонала','🛡️',20,false),
    ('Жалобы и обращения','Обжалование наказаний','Заявки на снятие наказаний','⚖️',30,false),
    ('Предложения','Предложения','Идеи по развитию проекта','💡',10,false)
) AS b(cat, name, descr, icon, ord, staff)
JOIN forum_categories c ON c.name = b.cat;
