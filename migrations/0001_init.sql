-- Elorae v2 D1 Schema (SQLite at the Edge)

CREATE TABLE IF NOT EXISTS articles (
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  epithet TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'unsorted',
  subcategory TEXT NOT NULL DEFAULT '',
  hero_media_key TEXT NOT NULL DEFAULT '',
  hero_alt TEXT NOT NULL DEFAULT '',
  dossier_html TEXT NOT NULL DEFAULT '',
  body_html TEXT NOT NULL DEFAULT '',
  visibility TEXT NOT NULL DEFAULT 'public', -- public | private | custom
  owner TEXT NOT NULL DEFAULT '',
  allowed_players TEXT NOT NULL DEFAULT '[]', -- JSON array of player usernames
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_articles_category ON articles(category, title);
CREATE INDEX IF NOT EXISTS idx_articles_visibility ON articles(visibility, owner);

CREATE TABLE IF NOT EXISTS journal_chapters (
  id TEXT PRIMARY KEY,
  journal_key TEXT NOT NULL DEFAULT 'main', -- main | jack | sawyer | jon | jason
  slug TEXT NOT NULL,
  act TEXT NOT NULL DEFAULT '',
  chapter_num TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  heading_html TEXT NOT NULL DEFAULT '',
  summary_html TEXT NOT NULL DEFAULT '',
  chronicle_html TEXT NOT NULL DEFAULT '',
  hero_art_json TEXT NOT NULL DEFAULT '[]', -- JSON array of {src, caption}
  sort_order INTEGER NOT NULL DEFAULT 0,
  visibility TEXT NOT NULL DEFAULT 'public',
  owner TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_journal_key_sort ON journal_chapters(journal_key, sort_order);

CREATE TABLE IF NOT EXISTS pages (
  slug TEXT PRIMARY KEY,
  kind TEXT NOT NULL, -- codex | atlas | player | custom
  title TEXT NOT NULL,
  body_html TEXT NOT NULL DEFAULT '',
  meta_json TEXT NOT NULL DEFAULT '{}',
  visibility TEXT NOT NULL DEFAULT 'public',
  owner TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS media (
  id TEXT PRIMARY KEY,
  filename TEXT NOT NULL,
  r2_key TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL DEFAULT 'image/webp',
  bytes INTEGER NOT NULL DEFAULT 0,
  caption TEXT NOT NULL DEFAULT '',
  tags_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS revisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_type TEXT NOT NULL, -- article | journal_chapter | page
  entity_id TEXT NOT NULL,
  snapshot_json TEXT NOT NULL,
  edited_by TEXT NOT NULL DEFAULT 'devin',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_revisions_entity ON revisions(entity_type, entity_id, created_at DESC);

CREATE TABLE IF NOT EXISTS users (
  username TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'player', -- admin | player | guest
  phrase_hash TEXT NOT NULL DEFAULT '',
  character_slugs TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

-- Full-text search across articles, journal chapters, and codex/atlas pages
CREATE VIRTUAL TABLE IF NOT EXISTS lore_fts USING fts5(
  entity_type,
  slug,
  title,
  visibility,
  owner,
  plain_text,
  tokenize='porter unicode61'
);
