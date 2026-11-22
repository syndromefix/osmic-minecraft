-- ===== Разбан/Размут как товары магазина: включение и стартовые цены =====
-- Стартовые значения можно менять в админ-панели (Магазин -> Разбан и размут).
INSERT INTO settings (key, value) VALUES ('unban_enabled', '1'), ('unmute_enabled', '1'), ('cape_price', '300')
ON CONFLICT (key) DO NOTHING;
UPDATE settings SET value = '500' WHERE key = 'unban_cost'  AND value = '0';
UPDATE settings SET value = '200' WHERE key = 'unmute_cost' AND value = '0';

-- ===== Плащ: «право на плащ» покупается один раз, дальше игрок загружает любые плащи =====
CREATE TABLE account_capes (
    account_id  UUID PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
    unlocked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    price_paid  BIGINT NOT NULL,
    png         BYTEA,                         -- текущий плащ (PNG 64x32); NULL = плаща нет
    version     INT NOT NULL DEFAULT 0,
    updated_at  TIMESTAMPTZ
);

-- Старые каталожные плащи больше не продаются (плащи теперь свои). Скрываем, а не удаляем:
-- на них могут ссылаться покупки. Тем, кто успел купить такой плащ, право на плащ выдаётся бесплатно.
UPDATE cosmetic_items SET active = false WHERE type = 'cape';
INSERT INTO account_capes (account_id, price_paid)
SELECT ai.account_id, max(ai.price_paid) FROM account_items ai JOIN cosmetic_items i ON i.id = ai.item_id
WHERE i.type = 'cape' GROUP BY ai.account_id
ON CONFLICT (account_id) DO NOTHING;

-- ===== Картинки, загруженные на форум =====
CREATE TABLE forum_images (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),   -- случайный, неугадываемый адрес
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    data       BYTEA NOT NULL,
    type       VARCHAR(8) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_forum_images_account ON forum_images (account_id, created_at DESC);

-- ===== Описание гильдии с форматированием =====
ALTER TABLE guilds ALTER COLUMN description TYPE VARCHAR(2000);
