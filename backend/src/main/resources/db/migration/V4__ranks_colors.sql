-- Цвета рангов: градиент из трёх цветов (from -> via -> to) и отдельный цвет никнейма.
ALTER TABLE privileges ADD COLUMN color_via VARCHAR(7), ADD COLUMN nick_color VARCHAR(7);
ALTER TABLE staff_positions
    ADD COLUMN color_from VARCHAR(7), ADD COLUMN color_via VARCHAR(7),
    ADD COLUMN color_to VARCHAR(7),   ADD COLUMN nick_color VARCHAR(7);

UPDATE privileges SET color_from='#A78BFA', color_via='#C4B5FD', color_to='#E9D5FF', nick_color='#DDD6FE' WHERE code='nova';
UPDATE privileges SET color_from='#60A5FA', color_via='#93C5FD', color_to='#CFFAFE', nick_color='#BAE6FD' WHERE code='luna';
UPDATE privileges SET color_from='#C084FC', color_via='#E9A8FF', color_to='#FBCFE8', nick_color='#F5D0FE' WHERE code='astra';
UPDATE privileges SET color_from='#DB2777', color_via='#E879C9', color_to='#A78BFA', nick_color='#F0ABFC' WHERE code='nebula';
UPDATE privileges SET color_from='#F59E0B', color_via='#FBBF24', color_to='#FDE68A', nick_color='#FEF3C7' WHERE code='cosmos';

UPDATE staff_positions SET color_from='#EC4899', color_via='#F472B6', color_to='#FDA4AF', nick_color='#FBCFE8' WHERE code='media';
UPDATE staff_positions SET color_from='#059669', color_via='#34D399', color_to='#A7F3D0', nick_color='#BBF7D0' WHERE code='helper';
UPDATE staff_positions SET color_from='#0284C7', color_via='#38BDF8', color_to='#BAE6FD', nick_color='#BAE6FD' WHERE code='moderator';
UPDATE staff_positions SET color_from='#A16207', color_via='#D6A36A', color_to='#FDE68A', nick_color='#FDE68A' WHERE code='builder';
UPDATE staff_positions SET color_from='#7C3AED', color_via='#A78BFA', color_to='#DDD6FE', nick_color='#DDD6FE' WHERE code='developer';
UPDATE staff_positions SET color_from='#DC2626', color_via='#F87171', color_to='#FECACA', nick_color='#FECACA' WHERE code='admin';
UPDATE staff_positions SET color_from='#D97706', color_via='#FBBF24', color_to='#FFF1A8', nick_color='#FFF1A8' WHERE code='chief_admin';

ALTER TABLE staff_positions DROP COLUMN color;

-- Эффективный ранг аккаунта: должность персонала ЗАМЕНЯЕТ привилегию (не добавляется к ней).
CREATE VIEW account_ranks AS
SELECT a.id AS account_id,
       CASE WHEN sp.id IS NOT NULL THEN 'staff' ELSE 'privilege' END AS kind,
       CASE WHEN sp.id IS NOT NULL THEN sp.code ELSE p.code END AS code,
       CASE WHEN sp.id IS NOT NULL THEN sp.display_name ELSE p.display_name END AS display_name,
       CASE WHEN sp.id IS NOT NULL THEN sp.color_from ELSE p.color_from END AS color_from,
       CASE WHEN sp.id IS NOT NULL THEN sp.color_via  ELSE p.color_via  END AS color_via,
       CASE WHEN sp.id IS NOT NULL THEN sp.color_to   ELSE p.color_to   END AS color_to,
       CASE WHEN sp.id IS NOT NULL THEN sp.nick_color ELSE p.nick_color END AS nick_color,
       CASE WHEN sp.id IS NOT NULL THEN 1000 + sp.weight ELSE p.weight END AS sort_weight
FROM accounts a
JOIN privileges p ON p.id = a.privilege_id
LEFT JOIN staff_positions sp ON sp.id = a.staff_position_id;
