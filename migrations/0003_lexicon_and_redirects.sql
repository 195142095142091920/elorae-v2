-- Live Editable Master Lexicon + Dynamic Canon Slug Redirects
CREATE TABLE IF NOT EXISTS lexicon (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  idx INTEGER DEFAULT 0,
  slug TEXT DEFAULT '',
  title TEXT NOT NULL,
  category TEXT DEFAULT 'unsorted',
  phonetic TEXT DEFAULT '',
  ipa TEXT DEFAULT '',
  status TEXT DEFAULT 'locked',
  note TEXT DEFAULT '',
  updated_at TEXT DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_lexicon_slug ON lexicon(slug);
CREATE INDEX IF NOT EXISTS idx_lexicon_title ON lexicon(title);

CREATE TABLE IF NOT EXISTS slug_redirects (
  old_slug TEXT PRIMARY KEY,
  new_slug TEXT NOT NULL,
  created_at TEXT DEFAULT ''
);
