-- Привилегии (порядок по возрастанию: player < NOVA < LUNA < ASTRA < NEBULA < COSMOS).
-- ВНИМАНИЕ: цвета — предложение по умолчанию, их можно менять UPDATE-ом / из админ-панели.
INSERT INTO privileges (code, display_name, weight, color_from, color_to) VALUES
    ('nova',   'NOVA',   10, '#62B6FF', '#3B82F6'),
    ('luna',   'LUNA',   20, '#A78BFA', '#8B5CF6'),
    ('astra',  'ASTRA',  30, '#F472B6', '#EC4899'),
    ('nebula', 'NEBULA', 40, '#8A2BE2', '#00D4FF'),
    ('cosmos', 'COSMOS', 50, '#FBBF24', '#F97316');

-- Должности персонала (больший weight = выше в иерархии).
CREATE TABLE staff_positions (
    id           SMALLSERIAL PRIMARY KEY,
    code         VARCHAR(32) NOT NULL UNIQUE,
    display_name VARCHAR(64) NOT NULL,
    weight       INT NOT NULL,
    color        VARCHAR(7)
);
INSERT INTO staff_positions (code, display_name, weight, color) VALUES
    ('chief_admin', 'Главный Админ', 70, '#EF6464'),
    ('admin',       'Админ',         60, '#F97316'),
    ('developer',   'Разработчик',   50, '#43C98B'),
    ('builder',     'Строитель',     40, '#FBBF24'),
    ('moderator',   'Модератор',     30, '#62B6FF'),
    ('helper',      'Хелпер',        20, '#A78BFA'),
    ('media',       'Медиа',         10, '#F472B6');

ALTER TABLE accounts ADD COLUMN staff_position_id SMALLINT REFERENCES staff_positions(id);
