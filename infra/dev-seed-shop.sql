-- ТОЛЬКО ДЛЯ РАЗРАБОТКИ. Тестовые товары и пакеты, чтобы проверить магазин. НЕ запускать на production.
-- Реальный каталог будет заводиться из админ-панели (Фаза 9).
INSERT INTO cosmetic_items (code, name, description, type, price_orbit, sort_order) VALUES
  ('dev_cape_1',  'Тестовый плащ',    'Только для разработки', 'cape',  100, 1),
  ('dev_cape_2',  'Тестовый плащ 2',  'Только для разработки', 'cape',  150, 2),
  ('dev_wings_1', 'Тестовые крылья',  'Только для разработки', 'wings', 250, 1),
  ('dev_pet_1',   'Тестовый питомец', 'Только для разработки', 'pet',   150, 1)
ON CONFLICT (code) DO NOTHING;

INSERT INTO orbit_packages (code, name, orbit_amount, bonus_orbit, price_minor, currency, sort_order) VALUES
  ('dev_100', 'Тестовый пакет 100', 100,  0, 10000, 'RUB', 1),
  ('dev_500', 'Тестовый пакет 500', 500, 50, 45000, 'RUB', 2)
ON CONFLICT (code) DO NOTHING;
