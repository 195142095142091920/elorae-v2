export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  SESSION_SECRET?: string;
  ADMIN_PHRASE?: string;
}

export interface SessionUser {
  username: string;
  role: 'admin' | 'player' | 'guest';
  displayName: string;
}

export interface ArticleRow {
  slug: string;
  title: string;
  epithet: string;
  category: string;
  subcategory: string;
  hero_media_key: string;
  hero_alt: string;
  dossier_html: string;
  body_html: string;
  visibility: string;
  owner: string;
  allowed_players: string;
  updated_at: string;
}

export interface JournalChapterRow {
  id: string;
  journal_key: string;
  slug: string;
  act: string;
  chapter_num: string;
  title: string;
  heading_html: string;
  summary_html: string;
  chronicle_html: string;
  hero_art_json: string;
  sort_order: number;
  visibility: string;
  owner: string;
  updated_at: string;
}

export interface PageRow {
  slug: string;
  kind: string;
  title: string;
  body_html: string;
  meta_json: string;
  visibility: string;
  owner: string;
  updated_at: string;
}
