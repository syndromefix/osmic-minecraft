-- Привилегии можно продавать за ORBIT: NULL = не продаётся. Цены и описания задаёт администрация.
ALTER TABLE privileges
    ADD COLUMN price_orbit BIGINT CHECK (price_orbit IS NULL OR price_orbit > 0),
    ADD COLUMN description VARCHAR(500) NOT NULL DEFAULT '';

-- Текстура плаща (PNG 64x32) хранится у предмета типа cape.
ALTER TABLE cosmetic_items
    ADD COLUMN texture_png BYTEA,
    ADD COLUMN texture_version INT NOT NULL DEFAULT 1;

-- Журнал активности игрока (вкладка «Активность» в профиле).
CREATE TABLE activity_log (
    id         BIGSERIAL PRIMARY KEY,
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    type       VARCHAR(24) NOT NULL,
    text       VARCHAR(200) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_activity_account ON activity_log (account_id, created_at DESC);
