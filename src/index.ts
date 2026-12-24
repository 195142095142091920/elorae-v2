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
      `SELECT id, journal_key, slug, act, title, summary_html, chronicle_html, hero_art_json, visibility, chronicle_visibility, owner FROM journal_chapters ORDER BY sort_order ASC`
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
    const showChron = user?.role === 'admin' || ch.chronicle_visibility !== 'private';
    if (!img) {
      const m = `${ch.summary_html} ${showChron ? ch.chronicle_html : ''}`.match(/<img[^>]+src="(\/media\/[^"]+)"/i);
      if (m) img = m[1];
    }
    const href = ch.journal_key === 'main' ? `/journal/${ch.slug}/` : `/journal/${ch.journal_key}/${ch.slug}/`;
    const cleanTitle = ch.title.replace(/\s*-\s*The Journal of the Ghostly Wanderer\s*$/i, '');
    const displayTitle = ch.act && !cleanTitle.toLowerCase().includes(ch.act.toLowerCase()) ? `${ch.act} · ${cleanTitle}` : cleanTitle;
    entries.push({
      title: displayTitle,
      href,
      kind: 'journal',
      text: `${strip(ch.summary_html)} ${showChron ? strip(ch.chronicle_html) : ''}`.slice(0, 5000),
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
  const [meta, row] = await Promise.all([
    c.env.DB.prepare(`SELECT visibility, allowed_players FROM media WHERE r2_key = ?`).bind(key).first<{ visibility: string; allowed_players: string }>(),
    c.env.DB.prepare(`SELECT mime_type, data FROM media_blobs WHERE r2_key = ?`).bind(key).first<{ mime_type: string; data: number[] | ArrayBuffer }>()
  ]);
  if (meta && meta.visibility && meta.visibility !== 'public') {
    const user = await getSessionUser(c);
    if (!canView(user, meta.visibility, '', meta.allowed_players || '[]')) {
      return c.text('Forbidden', 403);
    }
  }
  if (row) {
    const bytes = row.data instanceof ArrayBuffer ? new Uint8Array(row.data) : new Uint8Array(row.data);
    return new Response(bytes, {
      headers: {
        'content-type': row.mime_type || 'image/webp',
        'cache-control': 'public, max-age=31536000, immutable'
      }
    });
  }
  // If renamed from a static asset before the next deploy, resolve the original static asset key transparently
  let lookup = key;
  for (let hop = 0; hop < 6; hop++) {
    const ren = await c.env.DB.prepare(`SELECT old_key FROM media_renames WHERE new_key = ? ORDER BY id DESC LIMIT 1`)
      .bind(lookup)
      .first<{ old_key: string }>();
    if (!ren || ren.old_key === lookup) break;
    lookup = ren.old_key;
    const blob = await c.env.DB.prepare(`SELECT mime_type, data FROM media_blobs WHERE r2_key = ?`)
      .bind(lookup)
      .first<{ mime_type: string; data: number[] | ArrayBuffer }>();
    if (blob) {
      const bytes = blob.data instanceof ArrayBuffer ? new Uint8Array(blob.data) : new Uint8Array(blob.data);
      return new Response(bytes, {
        headers: { 'content-type': blob.mime_type || 'image/webp', 'cache-control': 'public, max-age=31536000, immutable' }
      });
    }
    const assetUrl = new URL(`/media/${encodeURIComponent(lookup)}`, c.req.url);
    const assetRes = await c.env.ASSETS.fetch(assetUrl.toString());
    if (assetRes.ok) return assetRes;
  }
  return c.text('Not found', 404);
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

// Journal Chapter Covers Grid API (lazy-loaded when user clicks the minimal Covers icon beside the chapter pill)
app.get('/api/journal/covers', async c => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const key = (c.req.query('key') || 'main').trim();
  if (key !== 'main' && user.role !== 'admin' && user.username !== key) {
    return c.json({ error: 'Forbidden' }, 403);
  }
  const res = await c.env.DB.prepare(
    `SELECT slug, act, title, journal_key, visibility, owner, hero_art_json, cover_media_key, summary_html, chronicle_html FROM journal_chapters WHERE journal_key = ? ORDER BY sort_order ASC`
  )
    .bind(key)
    .all<{
      slug: string;
      act: string;
      title: string;
      journal_key: string;
      visibility: string;
      owner: string;
      hero_art_json: string;
      cover_media_key: string;
      summary_html: string;
      chronicle_html: string;
    }>();

  const visible = res.results.filter(r => canView(user, r.visibility, r.owner));
  const basePath = key === 'main' ? '/journal' : `/journal/${key}`;
  const items = visible.map((ch, idx) => {
    let coverSrc = ch.cover_media_key ? `/media/${encodeURIComponent(ch.cover_media_key)}` : '';
    if (!coverSrc) {
      try {
        const arr = JSON.parse(ch.hero_art_json || '[]');
        if (Array.isArray(arr) && arr[0]?.src) coverSrc = arr[0].src;
      } catch {}
    }
    if (!coverSrc) {
      const m = `${ch.summary_html || ''} ${ch.chronicle_html || ''}`.match(/<img[^>]+src="(\/media\/[^"]+)"/i);
      if (m) coverSrc = m[1];
    }
    const actRaw = (ch.act || '').trim();
    let group = 'Other';
    if (/^act\s+iii/i.test(actRaw)) group = 'Act III';
    else if (/^act\s+ii/i.test(actRaw)) group = 'Act II';
    else if (/^act\s+i\b/i.test(actRaw)) group = 'Act I';
    else if (/prologue/i.test(actRaw)) group = 'Prologue';
    return {
      idx: idx + 1,
      slug: ch.slug,
      act: actRaw || (key === 'main' ? 'Prologue' : ''),
      group,
      title: ch.title,
      href: `${basePath}/${ch.slug}/`,
      coverSrc,
      isCustomCover: Boolean(ch.cover_media_key)
    };
  });
  return c.json({ items });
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
  if (JOURNAL_SLUG_REDIRECTS[slug]) return c.redirect(`/journal/${JOURNAL_SLUG_REDIRECTS[slug]}/`, 301);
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

// Article & main journal slug 301 redirects (canon renames)
const SLUG_REDIRECTS: Record<string, string> = {
  iliumagor: 'ilium-aghor',
  'nil-heen': 'nilheen',
  alaric: 'alaric-morn',
  telorin: 'telorin-nelis',
  baiji: 'baiji-en',
  kojin: 'kojin-en',
  vaerek: 'vaerek-rathkin',
  'haethlin-dream': 'haethlin-in-the-dream',
  sindel: 'sindelvasymor'
};
const JOURNAL_SLUG_REDIRECTS: Record<string, string> = {
  'act-i-vi-the-lord-of-the-four': 'act-i-vi-the-lord-of-the-four-pillars',
  'act-i-x-the-storm-on-the-sorok-road': 'act-i-x-a-storm-in-serukh'
};

// Article
app.get('/articles/:slug', async c => {
  const slug = c.req.param('slug');
  if (SLUG_REDIRECTS[slug]) return c.redirect(`/articles/${SLUG_REDIRECTS[slug]}/`, 301);
  const dyn = await c.env.DB.prepare(`SELECT new_slug FROM slug_redirects WHERE old_slug = ?`).bind(slug).first<{ new_slug: string }>();
  if (dyn?.new_slug && dyn.new_slug !== slug) return c.redirect(`/articles/${dyn.new_slug}/`, 301);
  return c.redirect(`/articles/${slug}/`, 302);
});
app.get('/articles/:slug/', async c => {
  const user = await getSessionUser(c);
  if (!user) return c.redirect('/login/');
  const slug = c.req.param('slug');
  if (SLUG_REDIRECTS[slug]) return c.redirect(`/articles/${SLUG_REDIRECTS[slug]}/`, 301);
  const dyn = await c.env.DB.prepare(`SELECT new_slug FROM slug_redirects WHERE old_slug = ?`).bind(slug).first<{ new_slug: string }>();
  if (dyn?.new_slug && dyn.new_slug !== slug) return c.redirect(`/articles/${dyn.new_slug}/`, 301);
  const [article, structRow, privMediaRes] = await Promise.all([
    c.env.DB.prepare(`SELECT * FROM articles WHERE slug = ?`).bind(slug).first<ArticleRow>(),
    c.env.DB.prepare(`SELECT meta_json FROM pages WHERE slug = 'index/structure'`).first<{ meta_json: string }>(),
    c.env.DB.prepare(`SELECT r2_key, visibility, allowed_players FROM media WHERE visibility != 'public'`).all<{ r2_key: string; visibility: string; allowed_players: string }>()
  ]);
  if (!article) return c.text('Article not found', 404);
  if (!canView(user, article.visibility, article.owner, article.allowed_players)) {
    return c.text('Not found', 404);
  }
  // Filter any per-user restricted artworks out of the article hero/slideshow for non-allowed viewers
  if (user.role !== 'admin' && privMediaRes.results.length > 0) {
    const blocked = new Set<string>();
    for (const pm of privMediaRes.results) {
      if (!canView(user, pm.visibility, '', pm.allowed_players || '[]')) blocked.add(pm.r2_key);
    }
    if (blocked.size > 0) {
      let arts: Array<{ key: string; alt: string }> = [];
      try { arts = JSON.parse(article.hero_arts_json || '[]'); } catch {}
      const filtered = Array.isArray(arts) ? arts.filter(a => a && a.key && !blocked.has(a.key)) : [];
      article.hero_arts_json = JSON.stringify(filtered);
      if (article.hero_media_key && blocked.has(article.hero_media_key)) {
        article.hero_media_key = filtered[0]?.key || '';
        article.hero_alt = filtered[0]?.alt || '';
      }
    }
  }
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
  return c.html(renderArticlePage(user, article, sections));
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

// Admin Media Catalog API (all WebP artworks for Gallery viewer/editor + per-user privacy + usage map)
app.get('/api/admin/media', async c => {
  const user = await getSessionUser(c);
  if (!user || user.role !== 'admin') return c.json({ error: 'Unauthorized' }, 403);
  const [mediaRes, usersRes, artRes, chRes] = await Promise.all([
    c.env.DB.prepare(
      `SELECT id, filename, r2_key, caption, tags_json, bytes, created_at, visibility, allowed_players FROM media ORDER BY filename ASC`
    ).all<{ id: string; filename: string; r2_key: string; caption: string; tags_json: string; bytes: number; created_at: string; visibility: string; allowed_players: string }>(),
    c.env.DB.prepare(`SELECT username FROM users WHERE role != 'admin' ORDER BY username ASC`).all<{ username: string }>(),
    c.env.DB.prepare(`SELECT slug, title, hero_media_key, hero_arts_json, body_html FROM articles`).all<{ slug: string; title: string; hero_media_key: string; hero_arts_json: string; body_html: string }>(),
    c.env.DB.prepare(`SELECT slug, title, journal_key, summary_html, chronicle_html, hero_art_json FROM journal_chapters`).all<{ slug: string; title: string; journal_key: string; summary_html: string; chronicle_html: string; hero_art_json: string }>()
  ]);

  const usageMap = new Map<string, Array<{ kind: 'article' | 'journal'; title: string; href: string }>>();
  const addUse = (rawKey: string, entry: { kind: 'article' | 'journal'; title: string; href: string }) => {
    let k = rawKey;
    try { k = decodeURIComponent(rawKey); } catch {}
    k = k.replace(/^\/media\//, '').trim();
    if (!k) return;
    const list = usageMap.get(k) || [];
    if (!list.some(x => x.href === entry.href)) {
      list.push(entry);
      usageMap.set(k, list);
    }
  };

  for (const a of artRes.results) {
    const entry = { kind: 'article' as const, title: a.title, href: `/articles/${a.slug}/` };
    if (a.hero_media_key) addUse(a.hero_media_key, entry);
    if (a.hero_arts_json) {
      try {
        const arr = JSON.parse(a.hero_arts_json);
        if (Array.isArray(arr)) for (const x of arr) if (x?.key) addUse(x.key, entry);
      } catch {}
    }
    if (a.body_html) {
      for (const m of a.body_html.matchAll(/\/media\/([^"'\s)]+)/gi)) addUse(m[1], entry);
    }
  }
  for (const ch of chRes.results) {
    const href = ch.journal_key === 'main' ? `/journal/${ch.slug}/` : `/journal/${ch.journal_key}/${ch.slug}/`;
    const entry = { kind: 'journal' as const, title: ch.title, href };
    if (ch.hero_art_json) {
      try {
        const arr = JSON.parse(ch.hero_art_json);
        if (Array.isArray(arr)) for (const x of arr) if (x?.src) addUse(x.src, entry);
      } catch {}
    }
    const blob = `${ch.summary_html || ''} ${ch.chronicle_html || ''}`;
    for (const m of blob.matchAll(/\/media\/([^"'\s)]+)/gi)) addUse(m[1], entry);
  }

  return c.json({
    players: usersRes.results.map(u => u.username),
    items: mediaRes.results.map(m => {
      let tags: string[] = [];
      let allowed: string[] = [];
      try { tags = JSON.parse(m.tags_json || '[]'); } catch {}
      try { allowed = JSON.parse(m.allowed_players || '[]'); } catch {}
      return {
        id: m.id,
        filename: m.filename,
        src: `/media/${encodeURIComponent(m.r2_key)}`,
        r2_key: m.r2_key,
        caption: m.caption || '',
        tags: Array.isArray(tags) ? tags : [],
        bytes: m.bytes || 0,
        created_at: m.created_at || '',
        visibility: m.visibility || 'public',
        allowed_players: Array.isArray(allowed) ? allowed : [],
        used_in: usageMap.get(m.r2_key) || []
      };
    })
  });
});

// Admin Media Metadata & Per-User Privacy Update API
app.post('/api/admin/media/update', async c => {
  const user = await getSessionUser(c);
  if (!user || user.role !== 'admin') return c.json({ error: 'Unauthorized' }, 403);
  const body = await c.req.json<{ id: string; caption?: string; tags?: string[]; visibility?: string; allowed_players?: string[] }>();
  if (!body.id) return c.json({ error: 'Missing id' }, 400);
  const caption = String(body.caption || '').trim();
  const tags = Array.isArray(body.tags)
    ? body.tags.map(t => String(t).trim()).filter(Boolean)
    : [];
  const visibility = body.visibility === 'private' ? 'private' : 'public';
  const allowed = Array.isArray(body.allowed_players)
    ? body.allowed_players.map(u => String(u).trim()).filter(Boolean)
    : [];
  await c.env.DB.prepare(`UPDATE media SET caption = ?, tags_json = ?, visibility = ?, allowed_players = ? WHERE id = ?`)
    .bind(caption, JSON.stringify(tags), visibility, JSON.stringify(allowed), body.id)
    .run();
  return c.json({ ok: true, id: body.id, caption, tags, visibility, allowed_players: allowed });
});

// Admin Media Rename API (secure single-segment rename across media, media_blobs, articles, journal_chapters + PC sync queue)
app.post('/api/admin/media/rename', async c => {
  const user = await getSessionUser(c);
  if (!user || user.role !== 'admin') return c.json({ error: 'Unauthorized' }, 403);
  const body = await c.req.json<{ id: string; new_filename: string }>();
  if (!body.id || !body.new_filename) return c.json({ error: 'Missing id or new_filename' }, 400);

  const existing = await c.env.DB.prepare(`SELECT id, filename, r2_key FROM media WHERE id = ?`)
    .bind(body.id)
    .first<{ id: string; filename: string; r2_key: string }>();
  if (!existing) return c.json({ error: 'Artwork not found' }, 404);

  // Strict single-segment filename validation (no path separators, traversal, control chars, or Windows reserved names)
  const raw = String(body.new_filename).trim();
  if (/[\/\\:*?"<>|\x00-\x1f]/.test(raw) || raw.includes('..')) {
    return c.json({ error: 'Invalid filename characters' }, 400);
  }
  const stem = raw.replace(/\.(webp|png|jpe?g)$/i, '').trim();
  if (!stem || stem.length > 110 || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(stem)) {
    return c.json({ error: 'Invalid or reserved filename' }, 400);
  }
  const newKey = `${stem}.webp`;
  const oldKey = existing.r2_key;
  if (newKey === oldKey) {
    return c.json({ ok: true, id: existing.id, filename: oldKey, r2_key: oldKey, src: `/media/${encodeURIComponent(oldKey)}` });
  }

  const dup = await c.env.DB.prepare(`SELECT id FROM media WHERE r2_key = ? OR filename = ?`)
    .bind(newKey, newKey)
    .first<{ id: string }>();
  if (dup) return c.json({ error: `A file named "${newKey}" already exists` }, 409);

  const newId = newKey.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const oldEnc = encodeURIComponent(oldKey);
  const newEnc = encodeURIComponent(newKey);
  const now = new Date().toISOString();

  // Rewrite references across articles and journal_chapters
  const [arts, chs] = await Promise.all([
    c.env.DB.prepare(`SELECT slug, hero_media_key, hero_arts_json, body_html FROM articles`).all<{
      slug: string; hero_media_key: string; hero_arts_json: string; body_html: string;
    }>(),
    c.env.DB.prepare(`SELECT id, hero_art_json, summary_html, chronicle_html FROM journal_chapters`).all<{
      id: string; hero_art_json: string; summary_html: string; chronicle_html: string;
    }>()
  ]);

  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare(`UPDATE media SET id = ?, filename = ?, r2_key = ? WHERE id = ?`).bind(newId, newKey, newKey, existing.id),
    c.env.DB.prepare(`UPDATE media_blobs SET r2_key = ? WHERE r2_key = ?`).bind(newKey, oldKey),
    c.env.DB.prepare(`INSERT INTO media_renames (old_key, new_key, renamed_at, synced_local) VALUES (?, ?, ?, 0)`).bind(oldKey, newKey, now)
  ];

  const replaceMediaRef = (s: string) =>
    s
      .split(`/media/${oldEnc}`).join(`/media/${newEnc}`)
      .split(`/media/${oldKey}`).join(`/media/${newKey}`);

  for (const a of arts.results) {
    let changed = false;
    let hk = a.hero_media_key || '';
    if (hk === oldKey) { hk = newKey; changed = true; }
    let haj = a.hero_arts_json || '[]';
    if (haj.includes(oldKey)) {
      try {
        const arr = JSON.parse(haj);
        if (Array.isArray(arr)) {
          for (const x of arr) { if (x && x.key === oldKey) { x.key = newKey; changed = true; } }
          haj = JSON.stringify(arr);
        }
      } catch {}
    }
    let bh = a.body_html || '';
    const bh2 = replaceMediaRef(bh);
    if (bh2 !== bh) { bh = bh2; changed = true; }
    if (changed) {
      stmts.push(
        c.env.DB.prepare(`UPDATE articles SET hero_media_key = ?, hero_arts_json = ?, body_html = ? WHERE slug = ?`)
          .bind(hk, haj, bh, a.slug)
      );
    }
  }

  for (const ch of chs.results) {
    const haj2 = replaceMediaRef(ch.hero_art_json || '[]');
    const sum2 = replaceMediaRef(ch.summary_html || '');
    const chr2 = replaceMediaRef(ch.chronicle_html || '');
    if (haj2 !== (ch.hero_art_json || '[]') || sum2 !== (ch.summary_html || '') || chr2 !== (ch.chronicle_html || '')) {
      stmts.push(
        c.env.DB.prepare(`UPDATE journal_chapters SET hero_art_json = ?, summary_html = ?, chronicle_html = ? WHERE id = ?`)
          .bind(haj2, sum2, chr2, ch.id)
      );
    }
  }

  await c.env.DB.batch(stmts);
  return c.json({
    ok: true,
    old_key: oldKey,
    id: newId,
    filename: newKey,
    r2_key: newKey,
    src: `/media/${newEnc}`
  });
});

// Admin Media Delete API (remove artwork from Gallery)
app.post('/api/admin/media/delete', async c => {
  const user = await getSessionUser(c);
  if (!user || user.role !== 'admin') return c.json({ error: 'Unauthorized' }, 403);
  const body = await c.req.json<{ id: string; r2_key?: string }>();
  if (!body.id) return c.json({ error: 'Missing id' }, 400);
  const existing = await c.env.DB.prepare(`SELECT r2_key FROM media WHERE id = ?`).bind(body.id).first<{ r2_key: string }>();
  const key = existing?.r2_key || body.r2_key || '';
  await c.env.DB.batch([
    c.env.DB.prepare(`DELETE FROM media WHERE id = ?`).bind(body.id),
    ...(key ? [c.env.DB.prepare(`DELETE FROM media_blobs WHERE r2_key = ?`).bind(key)] : [])
  ]);
  return c.json({ ok: true, id: body.id });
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
    hero_arts?: Array<{ key: string; alt: string }>;
  }>();
  const existing = await c.env.DB.prepare(`SELECT * FROM articles WHERE slug = ?`).bind(body.slug).first<ArticleRow>();
  if (!existing) return c.json({ error: 'Not found' }, 404);

  const now = new Date().toISOString();
  const heroKey = body.hero_media_key !== undefined ? body.hero_media_key : existing.hero_media_key;
  const heroAlt = body.hero_alt !== undefined ? body.hero_alt : existing.hero_alt;
  const heroArtsJson = Array.isArray(body.hero_arts)
    ? JSON.stringify(body.hero_arts.filter(a => a && a.key))
    : (existing.hero_arts_json || '[]');
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO revisions (entity_type, entity_id, snapshot_json, edited_by, created_at) VALUES ('article', ?, ?, ?, ?)`
    ).bind(body.slug, JSON.stringify(existing), user.username, now),
    c.env.DB.prepare(
      `UPDATE articles SET title = ?, epithet = ?, visibility = ?, hero_media_key = ?, hero_alt = ?, hero_arts_json = ?, body_html = ?, updated_at = ? WHERE slug = ?`
    ).bind(body.title, body.epithet || '', body.visibility || 'public', heroKey, heroAlt, heroArtsJson, body.body_html || '', now, body.slug),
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
    chronicle_visibility?: string;
    summary_html: string;
    chronicle_html: string;
    hero_art?: Array<{ src: string; caption: string }>;
    cover_media_key?: string;
  }>();
  const existing = await c.env.DB.prepare(`SELECT * FROM journal_chapters WHERE id = ?`).bind(body.id).first<JournalChapterRow>();
  if (!existing) return c.json({ error: 'Not found' }, 404);

  const now = new Date().toISOString();
  const vis = body.visibility || existing.visibility;
  const chronVis = body.chronicle_visibility || existing.chronicle_visibility || 'public';
  const heroArtJson = Array.isArray(body.hero_art) ? JSON.stringify(body.hero_art) : existing.hero_art_json;
  const coverKey = body.cover_media_key !== undefined ? String(body.cover_media_key || '').trim() : (existing.cover_media_key || '');
  const plain = `${body.summary_html || ''} ${chronVis === 'public' ? body.chronicle_html || '' : ''}`.replace(/<[^>]+>/g, ' ');
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO revisions (entity_type, entity_id, snapshot_json, edited_by, created_at) VALUES ('journal_chapter', ?, ?, ?, ?)`
    ).bind(body.id, JSON.stringify(existing), user.username, now),
    c.env.DB.prepare(
      `UPDATE journal_chapters SET title = ?, act = ?, visibility = ?, chronicle_visibility = ?, summary_html = ?, chronicle_html = ?, hero_art_json = ?, cover_media_key = ?, updated_at = ? WHERE id = ?`
    ).bind(body.title, body.act || '', vis, chronVis, body.summary_html || '', body.chronicle_html || '', heroArtJson, coverKey, now, body.id),
    c.env.DB.prepare(`DELETE FROM lore_fts WHERE entity_type = 'journal' AND slug = ?`).bind(body.id),
    c.env.DB.prepare(
      `INSERT INTO lore_fts (entity_type, slug, title, visibility, owner, plain_text) VALUES ('journal', ?, ?, ?, ?, ?)`
    ).bind(body.id, `${body.act} ${body.title}`.trim(), vis, existing.owner, plain)
  ]);
  return c.json({ ok: true, updated_at: now });
});

// ============================================================================
// Admin Master Lexicon API (live CRUD + Dossier pronunciation sync + sitewide canon rename propagation)
// ============================================================================
function lexSlugify(str: string): string {
  return String(str || '')
    .toLowerCase()
    .replace(/['’]/g, '-')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Replace text-node occurrences of oldName -> newName safely outside HTML tags, plus exact /articles/oldSlug/ URLs
function replaceCanonInHtml(html: string, oldName: string, newName: string, oldSlug: string, newSlug: string): string {
  if (!html) return html;
  let out = html;
  if (oldSlug && newSlug && oldSlug !== newSlug) {
    out = out.replace(new RegExp(`/articles/${escapeRe(oldSlug)}(?=[/"'#?]|$)`, 'g'), `/articles/${newSlug}`);
  }
  if (oldName && newName && oldName !== newName) {
    const parts = out.split(/(<[^>]+>)/g);
    const re = new RegExp(`(?<![A-Za-z0-9])${escapeRe(oldName)}(?![A-Za-z0-9])`, 'g');
    for (let i = 0; i < parts.length; i += 2) {
      parts[i] = parts[i].replace(re, newName);
    }
    out = parts.join('');
  }
  return out;
}

function phoneticToIpa(phonetic: string): string {
  const raw = String(phonetic || '').trim();
  if (!raw) return '';
  const words = raw.split(/\s+/).filter(Boolean);
  const mapSyl = (syl: string): string => {
    const lower = syl.toLowerCase();
    // Exact common function words
    if (lower === 'thuh') return 'ðə';
    if (lower === 'uv') return 'əv';
    if (lower === 'and') return 'ænd';
    if (lower === 'in') return 'ɪn';
    if (lower === 'to') return 'tuː';

    let s = lower;
    const rules: Array<[RegExp, string]> = [
      [/ch/g, 'tʃ'],
      [/sh/g, 'ʃ'],
      [/zh/g, 'ʒ'],
      [/th/g, 'θ'],
      [/ng/g, 'ŋ'],
      [/air/g, 'ɛər'],
      [/eer/g, 'ɪər'],
      [/oor/g, 'ʊər'],
      [/ahr/g, 'ɑːr'],
      [/ar/g, 'ɑːr'],
      [/or/g, 'ɔːr'],
      [/ur/g, 'ɜːr'],
      [/er/g, 'ər'],
      [/ow/g, 'aʊ'],
      [/oy/g, 'ɔɪ'],
      [/ay/g, 'eɪ'],
      [/ee/g, 'iː'],
      [/oo/g, 'uː'],
      [/aw/g, 'ɔː'],
      [/oh/g, 'oʊ'],
      [/ah/g, 'ɑː'],
      [/ye/g, 'aɪ'],
      [/uh/g, 'ə'],
      [/ih/g, 'ɪ'],
      [/eh/g, 'ɛ'],
      [/j/g, 'dʒ'],
      [/y/g, 'j'],
      [/k/g, 'k'],
      [/g/g, 'ɡ'],
      [/a/g, 'æ'],
      [/e/g, 'ɛ'],
      [/i/g, 'ɪ'],
      [/o/g, 'ɒ'],
      [/u/g, 'ʌ']
    ];
    for (const [re, rep] of rules) s = s.replace(re, rep);
    return s;
  };
  const ipaWords = words.map(w => {
    const syls = w.split('-').filter(Boolean);
    const out: string[] = [];
    for (let i = 0; i < syls.length; i++) {
      const sy = syls[i];
      const isStressed = syls.length > 1 && sy === sy.toUpperCase() && /[A-Z]/.test(sy);
      const conv = mapSyl(sy);
      out.push((isStressed ? 'ˈ' : i > 0 ? '.' : '') + conv);
    }
    return out.join('').replace(/\.ˈ/g, 'ˈ');
  });
  return `/${ipaWords.join(' ')}/`;
}

function upsertDossierPronunciation(bodyHtml: string, phonetic: string, ipa: string): string {
  if (!bodyHtml || !phonetic) return bodyHtml;
  const val = ipa ? `${phonetic} (${ipa})` : phonetic;
  const escVal = val.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  if (/<dt>Pronunciation<\/dt>\s*<dd>[\s\S]*?<\/dd>/i.test(bodyHtml)) {
    return bodyHtml.replace(/<dt>Pronunciation<\/dt>\s*<dd>[\s\S]*?<\/dd>/i, `<dt>Pronunciation</dt><dd>${escVal}</dd>`);
  }
  if (/<dt>Name<\/dt>\s*<dd>[\s\S]*?<\/dd>/i.test(bodyHtml)) {
    return bodyHtml.replace(
      /(<dt>Name<\/dt>\s*<dd>[\s\S]*?<\/dd>)/i,
      `$1<dt>Pronunciation</dt><dd>${escVal}</dd>`
    );
  }
  return bodyHtml;
}

app.get('/api/admin/lexicon', async c => {
  const user = await getSessionUser(c);
  if (!user || user.role !== 'admin') return c.json({ error: 'Unauthorized' }, 403);
  const res = await c.env.DB.prepare(
    `SELECT id, idx, slug, title, category, phonetic, ipa, status, note, updated_at FROM lexicon ORDER BY LOWER(title) ASC`
  ).all();
  return c.json({ items: res.results });
});

app.get('/api/admin/lexicon/export', async c => {
  const user = await getSessionUser(c);
  if (!user || user.role !== 'admin') return c.json({ error: 'Unauthorized' }, 403);
  const res = await c.env.DB.prepare(
    `SELECT title, phonetic, ipa, status FROM lexicon WHERE status = 'locked' AND phonetic != '' ORDER BY LOWER(title) ASC`
  ).all<{ title: string; phonetic: string; ipa: string; status: string }>();
  const map: Record<string, { phonetic: string; ipa: string }> = {};
  for (const r of res.results) {
    map[r.title] = { phonetic: r.phonetic, ipa: r.ipa || '' };
  }
  return new Response(JSON.stringify(map, null, 2), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': 'attachment; filename="elorae-pronunciation-lexicon.json"'
    }
  });
});

app.post('/api/admin/lexicon/save', async c => {
  const user = await getSessionUser(c);
  if (!user || user.role !== 'admin') return c.json({ error: 'Unauthorized' }, 403);
  const body = await c.req.json<{
    id?: number | null;
    title: string;
    slug?: string;
    category?: string;
    phonetic?: string;
    ipa?: string;
    autoIpa?: boolean;
    status?: string;
    note?: string;
    syncSitewide?: boolean;
  }>();
  const title = String(body.title || '').trim();
  if (!title) return c.json({ error: 'Title is required' }, 400);
  const phonetic = String(body.phonetic || '').trim();
  let ipa = String(body.ipa || '').trim();
  const category = String(body.category || 'unsorted').trim();
  const status = String(body.status || 'locked').trim();
  const note = String(body.note || '').trim();
  const syncSitewide = body.syncSitewide !== false;
  const now = new Date().toISOString();

  let existing: { id: number; idx: number; slug: string; title: string; category: string; phonetic: string; ipa: string; status: string; note: string } | null = null;
  if (body.id) {
    existing = await c.env.DB.prepare(`SELECT * FROM lexicon WHERE id = ?`).bind(body.id).first();
  }

  // Auto-generate Standard IPA whenever TTS phonetic changed (and user didn't manually override IPA) or IPA is empty
  if (phonetic && (body.autoIpa || !ipa || (existing && existing.phonetic !== phonetic && ipa === existing.ipa))) {
    ipa = phoneticToIpa(phonetic);
  }

  const oldTitle = existing ? existing.title : '';
  const oldSlug = existing ? existing.slug : String(body.slug || '').trim();
  const isRename = Boolean(existing && oldTitle && oldTitle !== title);
  const newSlug = isRename ? lexSlugify(title) : (oldSlug || lexSlugify(title));

  let articlesUpdated = 0;
  let chaptersUpdated = 0;
  let pagesUpdated = 0;
  let dossierUpdated = false;

  if (syncSitewide) {
    // 1. If renamed, propagate title + slug across articles, slug_redirects, journal_chapters, pages, and index/structure
    if (isRename) {
      const [artRow, allArts, allChs, allPages] = await Promise.all([
        c.env.DB.prepare(`SELECT * FROM articles WHERE slug = ?`).bind(oldSlug).first<ArticleRow>(),
        c.env.DB.prepare(`SELECT slug, title, body_html FROM articles`).all<{ slug: string; title: string; body_html: string }>(),
        c.env.DB.prepare(`SELECT id, summary_html, chronicle_html FROM journal_chapters`).all<{ id: string; summary_html: string; chronicle_html: string }>(),
        c.env.DB.prepare(`SELECT slug, body_html, meta_json FROM pages`).all<{ slug: string; body_html: string; meta_json: string }>()
      ]);

      const stmts: D1PreparedStatement[] = [];
      if (oldSlug && newSlug && oldSlug !== newSlug) {
        stmts.push(
          c.env.DB.prepare(`INSERT OR REPLACE INTO slug_redirects (old_slug, new_slug, created_at) VALUES (?, ?, ?)`)
            .bind(oldSlug, newSlug, now)
        );
      }

      if (artRow) {
        stmts.push(
          c.env.DB.prepare(`INSERT INTO revisions (entity_type, entity_id, snapshot_json, edited_by, created_at) VALUES ('article', ?, ?, ?, ?)`)
            .bind(oldSlug, JSON.stringify(artRow), user.username, now)
        );
        let newBody = replaceCanonInHtml(artRow.body_html || '', oldTitle, title, oldSlug, newSlug);
        if (phonetic) newBody = upsertDossierPronunciation(newBody, phonetic, ipa);
        // Check if target slug already exists (don't collide)
        const collision = newSlug !== oldSlug
          ? await c.env.DB.prepare(`SELECT slug FROM articles WHERE slug = ?`).bind(newSlug).first()
          : null;
        const targetSlug = collision ? oldSlug : newSlug;
        stmts.push(
          c.env.DB.prepare(`UPDATE articles SET slug = ?, title = ?, body_html = ?, updated_at = ? WHERE slug = ?`)
            .bind(targetSlug, title, newBody, now, oldSlug)
        );
        stmts.push(c.env.DB.prepare(`DELETE FROM lore_fts WHERE entity_type = 'article' AND slug = ?`).bind(oldSlug));
        stmts.push(
          c.env.DB.prepare(`INSERT INTO lore_fts (entity_type, slug, title, visibility, owner, plain_text) VALUES ('article', ?, ?, ?, ?, ?)`)
            .bind(targetSlug, title, artRow.visibility, artRow.owner, newBody.replace(/<[^>]+>/g, ' '))
        );
        articlesUpdated++;
        dossierUpdated = Boolean(phonetic);
      }

      for (const a of allArts.results) {
        if (a.slug === oldSlug) continue;
        const bh2 = replaceCanonInHtml(a.body_html || '', oldTitle, title, oldSlug, newSlug);
        if (bh2 !== (a.body_html || '')) {
          stmts.push(c.env.DB.prepare(`UPDATE articles SET body_html = ?, updated_at = ? WHERE slug = ?`).bind(bh2, now, a.slug));
          articlesUpdated++;
        }
      }

      for (const ch of allChs.results) {
        const s2 = replaceCanonInHtml(ch.summary_html || '', oldTitle, title, oldSlug, newSlug);
        const c2 = replaceCanonInHtml(ch.chronicle_html || '', oldTitle, title, oldSlug, newSlug);
        if (s2 !== (ch.summary_html || '') || c2 !== (ch.chronicle_html || '')) {
          stmts.push(c.env.DB.prepare(`UPDATE journal_chapters SET summary_html = ?, chronicle_html = ?, updated_at = ? WHERE id = ?`).bind(s2, c2, now, ch.id));
          chaptersUpdated++;
        }
      }

      for (const pg of allPages.results) {
        const b2 = replaceCanonInHtml(pg.body_html || '', oldTitle, title, oldSlug, newSlug);
        let m2 = pg.meta_json || '';
        if (pg.slug === 'index/structure' && m2) {
          try {
            const parsed = JSON.parse(m2);
            let mChanged = false;
            if (Array.isArray(parsed.sections)) {
              for (const sec of parsed.sections) {
                for (const g of sec.groups || []) {
                  for (const card of g.cards || []) {
                    if (card.slug === oldSlug || card.title === oldTitle) {
                      card.slug = newSlug;
                      card.title = title;
                      mChanged = true;
                    }
                  }
                }
              }
            }
            if (mChanged) m2 = JSON.stringify(parsed);
          } catch {}
        }
        if (b2 !== (pg.body_html || '') || m2 !== (pg.meta_json || '')) {
          stmts.push(c.env.DB.prepare(`UPDATE pages SET body_html = ?, meta_json = ?, updated_at = ? WHERE slug = ?`).bind(b2, m2, now, pg.slug));
          pagesUpdated++;
        }
      }

      // Execute in chunks of 40 statements to stay well within D1 batch limits
      for (let i = 0; i < stmts.length; i += 40) {
        await c.env.DB.batch(stmts.slice(i, i + 40));
      }
    } else if (phonetic && newSlug) {
      // Pronunciation-only sync into the matching article's #dossier
      const artRow = await c.env.DB.prepare(`SELECT slug, body_html FROM articles WHERE slug = ?`).bind(newSlug).first<{ slug: string; body_html: string }>();
      if (artRow?.body_html) {
        const updatedBody = upsertDossierPronunciation(artRow.body_html, phonetic, ipa);
        if (updatedBody !== artRow.body_html) {
          await c.env.DB.prepare(`UPDATE articles SET body_html = ?, updated_at = ? WHERE slug = ?`).bind(updatedBody, now, newSlug).run();
          dossierUpdated = true;
        }
      }
    }
  }

  let savedId = existing?.id || 0;
  if (existing) {
    await c.env.DB.prepare(
      `UPDATE lexicon SET slug = ?, title = ?, category = ?, phonetic = ?, ipa = ?, status = ?, note = ?, updated_at = ? WHERE id = ?`
    ).bind(newSlug, title, category, phonetic, ipa, status, note, now, existing.id).run();
  } else {
    const maxIdx = await c.env.DB.prepare(`SELECT COALESCE(MAX(idx), 0) AS m FROM lexicon`).first<{ m: number }>();
    const res = await c.env.DB.prepare(
      `INSERT INTO lexicon (idx, slug, title, category, phonetic, ipa, status, note, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind((maxIdx?.m || 0) + 1, newSlug, title, category, phonetic, ipa, status, note, now).run();
    savedId = Number(res.meta.last_row_id || 0);
  }

  const saved = await c.env.DB.prepare(`SELECT * FROM lexicon WHERE id = ?`).bind(savedId).first();
  return c.json({
    ok: true,
    item: saved,
    sync: {
      renamed: isRename,
      oldSlug,
      newSlug,
      articlesUpdated,
      chaptersUpdated,
      pagesUpdated,
      dossierUpdated
    }
  });
});

app.post('/api/admin/lexicon/delete', async c => {
  const user = await getSessionUser(c);
  if (!user || user.role !== 'admin') return c.json({ error: 'Unauthorized' }, 403);
  const body = await c.req.json<{ id: number; deleteArticle?: boolean }>();
  if (!body.id) return c.json({ error: 'Missing id' }, 400);
  const existing = await c.env.DB.prepare(`SELECT * FROM lexicon WHERE id = ?`).bind(body.id).first<{ id: number; slug: string; title: string }>();
  if (!existing) return c.json({ error: 'Not found' }, 404);

  const now = new Date().toISOString();
  const stmts: D1PreparedStatement[] = [c.env.DB.prepare(`DELETE FROM lexicon WHERE id = ?`).bind(existing.id)];
  let articleDeleted = false;

  if (body.deleteArticle && existing.slug) {
    const art = await c.env.DB.prepare(`SELECT * FROM articles WHERE slug = ?`).bind(existing.slug).first<ArticleRow>();
    if (art) {
      stmts.push(
        c.env.DB.prepare(`INSERT INTO revisions (entity_type, entity_id, snapshot_json, edited_by, created_at) VALUES ('article', ?, ?, ?, ?)`)
          .bind(existing.slug, JSON.stringify(art), user.username, now)
      );
      stmts.push(c.env.DB.prepare(`DELETE FROM articles WHERE slug = ?`).bind(existing.slug));
      stmts.push(c.env.DB.prepare(`DELETE FROM lore_fts WHERE entity_type = 'article' AND slug = ?`).bind(existing.slug));
      articleDeleted = true;
    }
    const structRow = await c.env.DB.prepare(`SELECT meta_json FROM pages WHERE slug = 'index/structure'`).first<{ meta_json: string }>();
    if (structRow?.meta_json) {
      try {
        const parsed = JSON.parse(structRow.meta_json);
        let changed = false;
        if (Array.isArray(parsed.sections)) {
          for (const sec of parsed.sections) {
            for (const g of sec.groups || []) {
              const before = (g.cards || []).length;
              g.cards = (g.cards || []).filter((card: { slug?: string }) => card.slug !== existing.slug);
              if (g.cards.length !== before) changed = true;
            }
          }
        }
        if (changed) {
          stmts.push(c.env.DB.prepare(`UPDATE pages SET meta_json = ?, updated_at = ? WHERE slug = 'index/structure'`).bind(JSON.stringify(parsed), now));
        }
      } catch {}
    }
  }

  await c.env.DB.batch(stmts);
  return c.json({ ok: true, id: existing.id, articleDeleted });
});

export default app;
