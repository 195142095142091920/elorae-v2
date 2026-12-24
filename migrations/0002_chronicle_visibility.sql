ALTER TABLE journal_chapters ADD COLUMN chronicle_visibility TEXT NOT NULL DEFAULT 'public';
UPDATE journal_chapters SET chronicle_visibility = 'private' WHERE journal_key = 'main';
