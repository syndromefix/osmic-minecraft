-- Возврат к прежнему никнейму бесплатен и не запускает кулдаун платной смены.
ALTER TABLE nickname_history ADD COLUMN reverted BOOLEAN NOT NULL DEFAULT FALSE;
