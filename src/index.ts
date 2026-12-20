import { Hono } from 'hono';
import type { ArticleRow, Env, JournalChapterRow, PageRow } from './types';
import { canView, clearSessionCookie, createSessionCookie, getSessionUser, hashPhrase } from './auth';
import {
  renderArticlePage,
  renderIndexPage,
  renderJournalPage,
  renderLoginPage,
  renderSearchPage,
  renderStaticLikePage,
  type IndexSection
} from './templates';

const app = new Hono<{ Bindings: Env }>();

// Health check
app.get('/api/health', async c => {
  const counts = await c.env.DB.prepare(
    `SELECT
      (SELECT COUNT(*) FROM articles) AS articles,
      (SELECT COUNT(*) FROM journal_chapters) AS chapters,
      (SELECT COUNT(*) FROM pages) AS pages,
      (SELECT COUNT(*) FROM media) AS media`
  ).first();
  return c.json({ ok: true, counts });
});

// Compatibility endpoints for v1 client scripts (journal-rise.js cv1 / peek.js / autolink.js / search.js).
// Real access control & search are enforced server-side in D1 queries.
app.get('/edit/visibility.json', c => c.json({ journalChapters: {}, articles: {} }));
app.get('/journal.html', c => c.redirect('/journal/', 301));

// Dynamic D1-powered search index for search.js (PowerToys live panel, thumbnails, context snippets, Index filtering).
// Filtered server-side by the active session so private lore is never sent to unauthorized viewers.
app.get('/search-index.js', async c => {
  const user = await getSessionUser(c);
  const strip = (html: string) =>
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const [artRes, chRes, pageRes] = await Promise.all([
    c.env.DB.prepare(
      `SELECT slug, title, epithet, hero_media_key, body_html, visibility, owner, allowed_players FROM articles ORDER BY title ASC`
    ).all<ArticleRow>(),
    c.env.DB.prepare(
      `SELECT id, journal_key, slug, act, title, summary_html, chronicle_html, hero_art_json, visibility, owner FROM journal_chapters ORDER BY sort_order ASC`
    ).all<JournalChapterRow>(),
    c.env.DB.prepare(
      `SELECT slug, kind, title, body_html, visibility, owner FROM pages WHERE kind IN ('codex','atlas') ORDER BY slug ASC`
    ).all<PageRow>()
  ]);

  const entries: Array<{
    title: string;
    href: string;
    kind: string;
    text: string;
    image: string;
    private: boolean;
    owner: string;
  }> = [];

  for (const a of artRes.results) {
    if (!canView(user, a.visibility, a.owner, a.allowed_players)) continue;
    entries.push({
      title: a.title,
      href: `/articles/${a.slug}/`,
      kind: 'article',
      text: `${a.epithet ? a.epithet + ' ' : ''}${strip(a.body_html)}`.slice(0, 4000),
      image: a.hero_media_key ? `/media/${encodeURIComponent(a.hero_media_key)}` : '',
      private: false,
      owner: a.owner || ''
    });
  }

  for (const ch of chRes.results) {
    if (!canView(user, ch.visibility, ch.owner)) continue;
    let img = '';
    try {
      const arts = JSON.parse(ch.hero_art_json || '[]') as Array<{ src?: string }>;
      if (arts[0]?.src) img = arts[0].src;
    } catch {}
    if (!img) {
      const m = `${ch.summary_html} ${ch.chronicle_html}`.match(/<img[^>]+src="(\/media\/[^"]+)"/i);
      if (m) img = m[1];
    }
    const href = ch.journal_key === 'main' ? `/journal/${ch.slug}/` : `/journal/${ch.journal_key}/${ch.slug}/`;
    const cleanTitle = ch.title.replace(/\s*-\s*The Journal of the Ghostly Wanderer\s*$/i, '');
    const displayTitle = ch.act && !cleanTitle.toLowerCase().includes(ch.act.toLowerCase()) ? `${ch.act} · ${cleanTitle}` : cleanTitle;
    entries.push({
      title: displayTitle,
      href,
      kind: 'journal',
      text: `${strip(ch.summary_html)} ${strip(ch.chronicle_html)}`.slice(0, 5000),
      image: img,
      private: false,
      owner: ch.owner || ''
    });
  }

  for (const p of pageRes.results) {
    if (!canView(user, p.visibility, p.owner)) continue;
    const href = p.slug === 'atlas/index' ? '/atlas/' : `/${p.slug}/`;
    entries.push({
      title: p.title,
      href,
      kind: p.kind,
      text: strip(p.body_html).slice(0, 4000),
      image: '',
      private: false,
      owner: p.owner || ''
    });
  }

  return c.text(`window.SEARCH_INDEX = ${JSON.stringify(entries)};`, 200, {
    'content-type': 'application/javascript; charset=utf-8',
    'cache-control': 'private, max-age=60'
  });
});

// Static WebP media under /media/* is served directly from Cloudflare Workers Static Assets (public/media/)
// Serve newly uploaded WebP artworks stored in D1 media_blobs (static assets in public/media/ are served first by Cloudflare Assets)
app.get('/media/:key{.+}', async c => {
  const key = decodeURIComponent(c.req.param('key'));
  const row = await c.env.DB.prepare(`SELECT mime_type, data FROM media_blobs WHERE r2_key = ?`)
    .bind(key)
    .first<{ mime_type: string; data: number[] | ArrayBuffer }>();
  if (!row) return c.text('Not found', 404);
  const bytes = row.data instanceof ArrayBuffer ? new Uint8Array(row.data) : new Uint8Array(row.data);
  return new Response(bytes, {
    headers: {
      'content-type': row.mime_type || 'image/webp',
      'cache-control': 'public, max-age=31536000, immutable'
    }
  });
});

// Transparent alias: any legacy /assets/Foo.png reference (e.g. from autolink.json / peek.js) redirects cleanly to /media/Foo.webp
app.get('/assets/:file{.+}', c => {
  const raw = decodeURIComponent(c.req.param('file')).split('?')[0];
  const webp = raw.replace(/\.(png|jpg|jpeg)$/i, '.webp');
  return c.redirect(`/media/${encodeURIComponent(webp)}`, 301);
});

// Auth routes
app.get('/login', c => c.redirect('/login/'));
app.get('/login/', c => c.html(renderLoginPage()));

app.post('/api/auth/guest', async c => {
  await createSessionCookie(c, { username: 'guest', role: 'guest', displayName: 'Guest' });
  return c.redirect('/journal/');
});

app.post('/api/auth/logout', c => {
  clearSessionCookie(c);
  return c.redirect('/login/');
});

app.post('/api/auth/login', async c => {
  const wantsJson = (c.req.header('accept') || '').includes('application/json');
  const form = await c.req.parseBody();
  const phrase = String(form.phrase || '').trim();
  if (!phrase) {
    return wantsJson
      ? c.json({ ok: false, error: 'Try again.' }, 400)
      : c.html(renderLoginPage('Try again.'), 400);
  }

  // Check ADMIN_PHRASE secret first
  if (c.env.ADMIN_PHRASE && phrase === c.env.ADMIN_PHRASE) {
    await createSessionCookie(c, { username: 'devin', role: 'admin', displayName: 'Devin' });
    return wantsJson ? c.json({ ok: true, displayName: 'Devin', redirect: '/journal/' }) : c.redirect('/journal/');
  }

  // Check hashed user phrases in D1
  const hashed = await hashPhrase(phrase);
  const userRow = await c.env.DB.prepare(
    `SELECT username, display_name, role FROM users WHERE phrase_hash = ? AND phrase_hash != ''`
  )
    .bind(hashed)
    .first<{ username: string; display_name: string; role: 'admin' | 'player' }>();

  if (!userRow) {
    return wantsJson
      ? c.json({ ok: false, error: 'Try again.' }, 401)
      : c.html(renderLoginPage('Try again.'), 401);
  }

  await createSessionCookie(c, {
    username: userRow.username,
    role: userRow.role,
    displayName: userRow.display_name
  });
  return wantsJson
    ? c.json({ ok: true, displayName: userRow.display_name, redirect: '/journal/' })
    : c.redirect('/journal/');
});

// Root redirects to /login/ if no session, else /journal/
app.get('/', async c => {
  const user = await getSessionUser(c);
  return c.redirect(user ? '/journal/' : '/login/');
});

// Journal (latest visible main chapter)
app.get('/journal', c => c.redirect('/journal/'));
app.get('/journal/', async c => {
  const user = await getSessionUser(c);
  if (!user) return c.redirect('/login/');
  const rawList = await c.env.DB.prepare(
    `SELECT id, slug, act, title, journal_key, visibility, owner FROM journal_chapters WHERE journal_key = 'main' ORDER BY sort_order ASC`
  ).all<{ id: string; slug: string; act: string; title: string; journal_key: string; visibility: string; owner: string }>();
  const list = rawList.results.filter(r => canView(user, r.visibility, r.owner));

  const first = list[0];
  if (!first) return c.text('No journal chapters found', 404);
  const chapter = await c.env.DB.prepare(`SELECT * FROM journal_chapters WHERE id = ?`)
    .bind(first.id)
    .first<JournalChapterRow>();
  if (!chapter) return c.text('Not found', 404);

  return c.html(
    renderJournalPage({
      user,
      chapter,
      chapters: list,
      prevSlug: list[1]?.slug || null,
      nextSlug: null,
      prevLabel: list[1] ? `${list[1].act} · ${list[1].title}` : null,
      nextLabel: null
    })
  );
});

// Legacy v1 & old-slug private journal aliases -> canonical /journal/<owner>/
app.get('/journal/galands-journal', c => c.redirect('/journal/jack/', 301));
app.get('/journal/galands-journal/', c => c.redirect('/journal/jack/', 301));
app.get('/journal/jack/galands-journal/', c => c.redirect('/journal/jack/', 301));
app.get('/journal/vaereks-journal', c => c.redirect('/journal/sawyer/', 301));
app.get('/journal/vaereks-journal/', c => c.redirect('/journal/sawyer/', 301));
app.get('/journal/sawyer/vaereks-journal/', c => c.redirect('/journal/sawyer/', 301));
app.get('/journal/telorins-journal', c => c.redirect('/journal/jon/', 301));
app.get('/journal/telorins-journal/', c => c.redirect('/journal/jon/', 301));
app.get('/journal/jon/telorins-journal/', c => c.redirect('/journal/jon/', 301));
app.get('/journal/ghostly-wanderer', c => c.redirect('/journal/jason/', 301));
app.get('/journal/ghostly-wanderer/', c => c.redirect('/journal/jason/', 301));
app.get('/journal/ghostly-wanderer/:sub/', c => c.redirect('/journal/jason/', 301));

// Redirect missing trailing slashes on /journal/:segment
app.get('/journal/:seg', c => c.redirect(`/journal/${c.req.param('seg')}/`, 301));
app.get('/journal/:owner/:slug', c => c.redirect(`/journal/${c.req.param('owner')}/${c.req.param('slug')}/`, 301));

// Private journal entry (opens latest chapter of that player's private journal)
app.get('/journal/:owner/', async c => {
  const user = await getSessionUser(c);
  if (!user) return c.redirect('/login/');
  const owner = c.req.param('owner');
  if (['jack', 'sawyer', 'jon', 'jason'].includes(owner)) {
    if (user.role !== 'admin' && user.username !== owner) return c.text('Forbidden', 403);
    const list = await c.env.DB.prepare(
      `SELECT id, slug, act, title, journal_key FROM journal_chapters WHERE journal_key = ? ORDER BY sort_order ASC`
    )
      .bind(owner)
      .all<{ id: string; slug: string; act: string; title: string; journal_key: string }>();
    const first = list.results[0];
    if (!first) return c.text('Not found', 404);
    const chapter = await c.env.DB.prepare(`SELECT * FROM journal_chapters WHERE id = ?`)
      .bind(first.id)
      .first<JournalChapterRow>();
    if (!chapter) return c.text('Not found', 404);
    return c.html(
      renderJournalPage({
        user,
        chapter,
        chapters: list.results,
        prevSlug: list.results[1]?.slug || null,
        nextSlug: null,
        prevLabel: list.results[1] ? `${list.results[1].act} · ${list.results[1].title}` : null,
        nextLabel: null
      })
    );
  }
  // Fall through to main journal chapter lookup by slug
  const slug = owner;
  const rawList = await c.env.DB.prepare(
    `SELECT id, slug, act, title, journal_key, visibility, owner FROM journal_chapters WHERE journal_key = 'main' ORDER BY sort_order ASC`
  ).all<{ id: string; slug: string; act: string; title: string; journal_key: string; visibility: string; owner: string }>();
  const list = rawList.results.filter(r => canView(user, r.visibility, r.owner));

  const idx = list.findIndex(r => r.slug === slug);
  if (idx === -1) return c.text('Chapter not found', 404);
  const chapter = await c.env.DB.prepare(`SELECT * FROM journal_chapters WHERE id = ?`)
    .bind(list[idx].id)
    .first<JournalChapterRow>();
  if (!chapter) return c.text('Not found', 404);

  return c.html(
    renderJournalPage({
      user,
      chapter,
      chapters: list,
      prevSlug: list[idx + 1]?.slug || null,
      nextSlug: idx > 0 ? list[idx - 1].slug : null,
      prevLabel: list[idx + 1] ? `${list[idx + 1].act} · ${list[idx + 1].title}` : null,
      nextLabel: idx > 0 ? `${list[idx - 1].act} · ${list[idx - 1].title}` : null
    })
  );
});

// Private journal chapters (server-side owner/admin enforcement)
app.get('/journal/:owner/:slug/', async c => {
  const user = await getSessionUser(c);
  if (!user) return c.redirect('/login/');
  const owner = c.req.param('owner');
  const slug = c.req.param('slug');
  if (user.role !== 'admin' && user.username !== owner) {
    return c.text('Forbidden', 403);
  }
  const list = await c.env.DB.prepare(
    `SELECT id, slug, act, title, journal_key FROM journal_chapters WHERE journal_key = ? ORDER BY sort_order ASC`
  )
    .bind(owner)
    .all<{ id: string; slug: string; act: string; title: string; journal_key: string }>();
  const idx = list.results.findIndex(r => r.slug === slug);
  if (idx === -1) return c.text('Not found', 404);
  const chapter = await c.env.DB.prepare(`SELECT * FROM journal_chapters WHERE id = ?`)
    .bind(list.results[idx].id)
    .first<JournalChapterRow>();
  if (!chapter) return c.text('Not found', 404);

  return c.html(
    renderJournalPage({
      user,
      chapter,
      chapters: list.results,
      prevSlug: list.results[idx + 1]?.slug || null,
      nextSlug: idx > 0 ? list.results[idx - 1].slug : null,
      prevLabel: list.results[idx + 1] ? `${list.results[idx + 1].act} · ${list.results[idx + 1].title}` : null,
      nextLabel: idx > 0 ? `${list.results[idx - 1].act} · ${list.results[idx - 1].title}` : null
    })
  );
});

// Index (authoritative taxonomy + subcategories from index/structure, filtered server-side by visibility)
app.get('/index', c => c.redirect('/index/ancients/'));
app.get('/index/', c => c.redirect('/index/ancients/'));
app.get('/index/ancients', c => c.redirect('/index/ancients/'));
app.get('/index/ancients/', async c => {
  const user = await getSessionUser(c);
  if (!user) return c.redirect('/login/');
  const structRow = await c.env.DB.prepare(`SELECT meta_json FROM pages WHERE slug = 'index/structure'`).first<{ meta_json: string }>();
  let sections: IndexSection[] = [];
  if (structRow?.meta_json) {
    try {
      const parsed = JSON.parse(structRow.meta_json) as { sections?: IndexSection[] };
      sections = (parsed.sections || []).map(sec => ({
        ...sec,
        groups: sec.groups.map(g => ({
          ...g,
          cards: g.cards.filter(card => canView(user, card.visibility, card.owner))
        }))
      }));
    } catch {}
  }
  return c.html(renderIndexPage(user, sections));
});

// Article
app.get('/articles/:slug', c => c.redirect(`/articles/${c.req.param('slug')}/`));
app.get('/articles/:slug/', async c => {
  const user = await getSessionUser(c);
  if (!user) return c.redirect('/login/');
  const slug = c.req.param('slug');
  const article = await c.env.DB.prepare(`SELECT * FROM articles WHERE slug = ?`).bind(slug).first<ArticleRow>();
  if (!article) return c.text('Article not found', 404);
  if (!canView(user, article.visibility, article.owner, article.allowed_players)) {
    return c.text('Not found', 404);
  }
  return c.html(renderArticlePage(user, article));
});

// Codex & Atlas
app.get('/codex', c => c.redirect('/codex/lore/'));
app.get('/codex/', c => c.redirect('/codex/lore/'));
app.get('/codex/:slug/', async c => {
  const user = await getSessionUser(c);
  if (!user) return c.redirect('/login/');
  const page = await c.env.DB.prepare(`SELECT * FROM pages WHERE slug = ?`)
    .bind(`codex/${c.req.param('slug')}`)
    .first<PageRow>();
  if (!page) return c.text('Not found', 404);
  return c.html(renderStaticLikePage(user, page));
});

app.get('/atlas', c => c.redirect('/atlas/'));
app.get('/atlas/', async c => {
  const user = await getSessionUser(c);
  if (!user) return c.redirect('/login/');
  const page = await c.env.DB.prepare(`SELECT * FROM pages WHERE slug = 'atlas/index'`).first<PageRow>();
  if (!page) return c.text('Not found', 404);
  return c.html(renderStaticLikePage(user, page));
});

app.get('/atlas/:slug/', async c => {
  const user = await getSessionUser(c);
  if (!user) return c.redirect('/login/');
  const page = await c.env.DB.prepare(`SELECT * FROM pages WHERE slug = ?`)
    .bind(`atlas/${c.req.param('slug')}`)
    .first<PageRow>();
  if (!page) return c.text('Not found', 404);
  return c.html(renderStaticLikePage(user, page));
});

// Server-side FTS5 Search (respects visibility!)
app.get('/search', c => c.redirect('/search/'));
app.get('/search/', async c => {
  const user = await getSessionUser(c);
  if (!user) return c.redirect('/login/');
  const q = (c.req.query('q') || '').trim();
  let results: Array<{ entity_type: string; slug: string; title: string; snippet: string }> = [];
  if (q) {
    const safeQ = q.replace(/["*]/g, ' ').trim();
    const isAdmin = user.role === 'admin';
    const sql = isAdmin
      ? `SELECT entity_type, slug, title, snippet(lore_fts, 5, '<mark>', '</mark>', ' … ', 24) AS snippet
         FROM lore_fts WHERE lore_fts MATCH ? ORDER BY bm25(lore_fts) LIMIT 30`
      : `SELECT entity_type, slug, title, snippet(lore_fts, 5, '<mark>', '</mark>', ' … ', 24) AS snippet
         FROM lore_fts WHERE lore_fts MATCH ? AND (visibility = 'public' OR owner = ?) ORDER BY bm25(lore_fts) LIMIT 30`;
    try {
      const stmt = isAdmin ? c.env.DB.prepare(sql).bind(safeQ) : c.env.DB.prepare(sql).bind(safeQ, user.username);
      const res = await stmt.all<{ entity_type: string; slug: string; title: string; snippet: string }>();
      results = res.results;
    } catch {}
  }
  return c.html(renderSearchPage(user, q, results));
});

// Admin Media Upload API (accepts WebP/image binary from browser Gallery uploader -> stores in D1 media_blobs + media catalog)
app.post('/api/admin/upload', async c => {
  const user = await getSessionUser(c);
  if (!user || user.role !== 'admin') return c.json({ error: 'Unauthorized' }, 403);
  const form = await c.req.formData();
  const file = form.get('file');
  if (!(file instanceof File)) return c.json({ error: 'Missing file' }, 400);
  const rawName = String(form.get('filename') || file.name || `upload-${Date.now()}.webp`)
    .replace(/[^a-zA-Z0-9._\s-]/g, '')
    .trim();
  const safeName = rawName.endsWith('.webp') ? rawName : rawName.replace(/\.[^.]+$/, '') + '.webp';
  const caption = String(form.get('caption') || '').trim();
  const buf = new Uint8Array(await file.arrayBuffer());
  if (buf.byteLength > 1_800_000) {
    return c.json({ error: 'Image too large after WebP compression (max 1.8 MB)' }, 413);
  }
  const now = new Date().toISOString();
  const id = safeName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT OR REPLACE INTO media_blobs (r2_key, mime_type, data, bytes, created_at) VALUES (?, ?, ?, ?, ?)`
    ).bind(safeName, file.type || 'image/webp', buf, buf.byteLength, now),
    c.env.DB.prepare(
      `INSERT OR REPLACE INTO media (id, filename, r2_key, mime_type, bytes, caption, tags_json, created_at) VALUES (?, ?, ?, ?, ?, ?, '[]', ?)`
    ).bind(id, safeName, safeName, file.type || 'image/webp', buf.byteLength, caption, now)
  ]);
  return c.json({
    ok: true,
    item: {
      id,
      filename: safeName,
      r2_key: safeName,
      src: `/media/${encodeURIComponent(safeName)}`,
      caption
    }
  });
});

// Admin Media Catalog API (all WebP artworks for Gallery picker)
app.get('/api/admin/media', async c => {
  const user = await getSessionUser(c);
  if (!user || user.role !== 'admin') return c.json({ error: 'Unauthorized' }, 403);
  const res = await c.env.DB.prepare(
    `SELECT id, filename, r2_key, caption, tags_json FROM media ORDER BY filename ASC`
  ).all<{ id: string; filename: string; r2_key: string; caption: string; tags_json: string }>();
  return c.json({
    items: res.results.map(m => ({
      id: m.id,
      filename: m.filename,
      src: `/media/${encodeURIComponent(m.r2_key)}`,
      r2_key: m.r2_key,
      caption: m.caption || ''
    }))
  });
});

// Admin Instant Save APIs (Devin only, with automatic revision snapshots + FTS5 update)
app.post('/api/admin/article', async c => {
  const user = await getSessionUser(c);
  if (!user || user.role !== 'admin') return c.json({ error: 'Unauthorized' }, 403);
  const body = await c.req.json<{
    slug: string;
    title: string;
    epithet: string;
    visibility: string;
    body_html: string;
    hero_media_key?: string;
    hero_alt?: string;
  }>();
  const existing = await c.env.DB.prepare(`SELECT * FROM articles WHERE slug = ?`).bind(body.slug).first<ArticleRow>();
  if (!existing) return c.json({ error: 'Not found' }, 404);

  const now = new Date().toISOString();
  const heroKey = body.hero_media_key !== undefined ? body.hero_media_key : existing.hero_media_key;
  const heroAlt = body.hero_alt !== undefined ? body.hero_alt : existing.hero_alt;
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO revisions (entity_type, entity_id, snapshot_json, edited_by, created_at) VALUES ('article', ?, ?, ?, ?)`
    ).bind(body.slug, JSON.stringify(existing), user.username, now),
    c.env.DB.prepare(
      `UPDATE articles SET title = ?, epithet = ?, visibility = ?, hero_media_key = ?, hero_alt = ?, body_html = ?, updated_at = ? WHERE slug = ?`
    ).bind(body.title, body.epithet || '', body.visibility || 'public', heroKey, heroAlt, body.body_html || '', now, body.slug),
    c.env.DB.prepare(`DELETE FROM lore_fts WHERE entity_type = 'article' AND slug = ?`).bind(body.slug),
    c.env.DB.prepare(
      `INSERT INTO lore_fts (entity_type, slug, title, visibility, owner, plain_text) VALUES ('article', ?, ?, ?, ?, ?)`
    ).bind(body.slug, body.title, body.visibility || 'public', existing.owner, (body.body_html || '').replace(/<[^>]+>/g, ' '))
  ]);
  return c.json({ ok: true, updated_at: now });
});

app.post('/api/admin/journal', async c => {
  const user = await getSessionUser(c);
  if (!user || user.role !== 'admin') return c.json({ error: 'Unauthorized' }, 403);
  const body = await c.req.json<{
    id: string;
    title: string;
    act: string;
    visibility?: string;
    summary_html: string;
    chronicle_html: string;
    hero_art?: Array<{ src: string; caption: string }>;
  }>();
  const existing = await c.env.DB.prepare(`SELECT * FROM journal_chapters WHERE id = ?`).bind(body.id).first<JournalChapterRow>();
  if (!existing) return c.json({ error: 'Not found' }, 404);

  const now = new Date().toISOString();
  const vis = body.visibility || existing.visibility;
  const heroArtJson = Array.isArray(body.hero_art) ? JSON.stringify(body.hero_art) : existing.hero_art_json;
  const plain = `${body.summary_html || ''} ${body.chronicle_html || ''}`.replace(/<[^>]+>/g, ' ');
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO revisions (entity_type, entity_id, snapshot_json, edited_by, created_at) VALUES ('journal_chapter', ?, ?, ?, ?)`
    ).bind(body.id, JSON.stringify(existing), user.username, now),
    c.env.DB.prepare(
      `UPDATE journal_chapters SET title = ?, act = ?, visibility = ?, summary_html = ?, chronicle_html = ?, hero_art_json = ?, updated_at = ? WHERE id = ?`
    ).bind(body.title, body.act || '', vis, body.summary_html || '', body.chronicle_html || '', heroArtJson, now, body.id),
    c.env.DB.prepare(`DELETE FROM lore_fts WHERE entity_type = 'journal' AND slug = ?`).bind(body.id),
    c.env.DB.prepare(
      `INSERT INTO lore_fts (entity_type, slug, title, visibility, owner, plain_text) VALUES ('journal', ?, ?, ?, ?, ?)`
    ).bind(body.id, `${body.act} ${body.title}`.trim(), vis, existing.owner, plain)
  ]);
  return c.json({ ok: true, updated_at: now });
});

export default app;
