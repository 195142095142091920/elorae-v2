#!/usr/bin/env node
/**
 * Automated v1 -> v2 exporter for elorae.world.
 * Reads C:\Users\User\elorae-world (READ-ONLY) and generates:
 *   1. C:\Users\User\elorae-v2\seed\seed-articles.sql
 *   2. C:\Users\User\elorae-v2\seed\seed-journal.sql
 *   3. C:\Users\User\elorae-v2\seed\seed-pages-media.sql
 *   4. C:\Users\User\elorae-v2\public\ (copied core CSS & favicon for exact visual parity)
 *   5. C:\Users\User\elorae-v2\dist-media\ (batch WebP-converted assets ready for R2 upload)
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const V2_ROOT = path.resolve(__dirname, '..');
const V1_ROOT = process.env.ELORAE_V1_ROOT || 'C:\\Users\\User\\elorae-world';
const SEED_DIR = path.join(V2_ROOT, 'seed');
const PUBLIC_DIR = path.join(V2_ROOT, 'public');
const MEDIA_OUT = path.join(V2_ROOT, 'dist-media');
const SKIP_WEBP = process.argv.includes('--skip-webp');

fs.mkdirSync(SEED_DIR, { recursive: true });
fs.mkdirSync(PUBLIC_DIR, { recursive: true });
fs.mkdirSync(MEDIA_OUT, { recursive: true });

function sqlStr(val) {
  if (val === null || val === undefined) return "''";
  return "'" + String(val).replace(/'/g, "''") + "'";
}

function decodeEntities(str) {
  return str
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;|&apos;/g, "'")
    .replace(/&rsquo;|&lsquo;/g, "'")
    .replace(/&rdquo;|&ldquo;/g, '"');
}

function stripHtml(html) {
  return decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTitle(html, fallback) {
  const m = html.match(/<title>([^<]+)<\/title>/i);
  if (!m) return fallback;
  return decodeEntities(m[1]).replace(/\s*[-–|]\s*Elorae\s*$/i, '').trim() || fallback;
}

function rewriteAssetUrls(html) {
  // Strip legacy Cloudflare /cdn-cgi/image srcset & sizes so browsers always load crisp /media/*.webp directly
  return html
    .replace(/\s+srcset="[^"]*"/gi, '')
    .replace(/\s+sizes="[^"]*"/gi, '')
    .replace(/\/cdn-cgi\/image\/[^"'\s]+\/assets\//gi, '/assets/')
    .replace(/\/assets\/([^"'\s?]+)\.(png|jpg|jpeg|webp)(\?[^"'\s]*)?/gi, (_, name, ext) => {
      const decoded = decodeURIComponent(name);
      if (decoded.includes('/')) return `/assets/${name}.${ext}`;
      return `/media/${encodeURIComponent(toWebpName(decoded + '.' + ext))}`;
    });
}

function toWebpName(filename) {
  const ext = path.extname(filename).toLowerCase();
  if (['.png', '.jpg', '.jpeg'].includes(ext)) {
    return filename.slice(0, -ext.length) + '.webp';
  }
  return filename;
}

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

const now = new Date().toISOString();

// 1. Copy core stylesheets & icons from v1 into public/ for pixel-identical look
const staticFiles = [
  'styles.css',
  'html.css',
  'journal-rise.css',
  'article-rise.css',
  'codex-layout.css',
  'codex.css',
  'atlas-overview.css',
  'ghostly.css',
  'favicon.svg',
  'favicon.ico',
  'apple-touch-icon.png'
];
for (const f of staticFiles) {
  const src = path.join(V1_ROOT, f);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(PUBLIC_DIR, f));
  }
}

// 2. Export Articles (535)
const articleSql = ['-- Seed: Articles + FTS'];
const articlesDir = path.join(V1_ROOT, 'articles');
let articleCount = 0;

for (const file of fs.readdirSync(articlesDir).sort()) {
  if (!file.endsWith('.html')) continue;
  const slug = file.replace(/\.html$/i, '');
  const html = fs.readFileSync(path.join(articlesDir, file), 'utf8');
  const title = extractTitle(html, slug);

  const epMatch = html.match(/<p class="art-epithet">([\s\S]*?)<\/p>/i);
  const epithet = epMatch ? stripHtml(epMatch[1]) : '';

  const catMatch = html.match(/<a class="art-back" href="\/index\/ancients\/#([^"]+)"/i);
  const category = catMatch ? catMatch[1].toLowerCase() : 'unsorted';

  const heroSecMatch = html.match(/<section class="art-hero([^"]*)"[^>]*>([\s\S]*?)<\/section>/i);
  let heroMediaKey = '';
  let heroAlt = '';
  if (heroSecMatch) {
    const imgM = heroSecMatch[2].match(/<img[^>]+src="([^"]+)"[^>]*>/i);
    if (imgM) {
      const rawSrc = imgM[1].replace(/^.*\/assets\//i, '').split('?')[0];
      heroMediaKey = toWebpName(decodeURIComponent(rawSrc));
      const altM = imgM[0].match(/alt="([^"]*)"/i);
      heroAlt = altM ? decodeEntities(altM[1]) : title;
    }
  }

  const mainMatch = html.match(/<main\b([^>]*)>([\s\S]*?)<\/main>/i);
  const mainAttrs = mainMatch ? mainMatch[1] : '';
  const isPrivate = /\bprivate\b/i.test(mainAttrs);
  const ownerMatch = mainAttrs.match(/data-owner="([^"]+)"/i);
  const owner = ownerMatch ? ownerMatch[1] : '';
  const visibility = isPrivate ? 'private' : 'public';
  const bodyHtml = rewriteAssetUrls(mainMatch ? mainMatch[2].trim() : '');
  const plainText = stripHtml(bodyHtml);

  articleSql.push(
    `INSERT OR REPLACE INTO articles (slug, title, epithet, category, subcategory, hero_media_key, hero_alt, dossier_html, body_html, visibility, owner, allowed_players, updated_at) VALUES (${sqlStr(slug)}, ${sqlStr(title)}, ${sqlStr(epithet)}, ${sqlStr(category)}, '', ${sqlStr(heroMediaKey)}, ${sqlStr(heroAlt)}, '', ${sqlStr(bodyHtml)}, ${sqlStr(visibility)}, ${sqlStr(owner)}, '[]', ${sqlStr(now)});`
  );
  articleSql.push(
    `INSERT INTO lore_fts (entity_type, slug, title, visibility, owner, plain_text) VALUES ('article', ${sqlStr(slug)}, ${sqlStr(title)}, ${sqlStr(visibility)}, ${sqlStr(owner)}, ${sqlStr(plainText)});`
  );
  articleCount++;
}

fs.writeFileSync(path.join(SEED_DIR, 'seed-articles.sql'), articleSql.join('\n') + '\n');

// 3. Export Journal Chapters (main + private journals)
const journalSql = ['-- Seed: Journal Chapters + FTS'];
let journalCount = 0;

function pushJournalInsert(id, journalKey, slug, act, title, headingHtml, summaryHtml, chronicleHtml, heroArtJson, sortOrder, visibility, owner, plainText) {
  const CHUNK = 35000;
  const firstChron = chronicleHtml.slice(0, CHUNK);
  journalSql.push(
    `INSERT OR REPLACE INTO journal_chapters (id, journal_key, slug, act, chapter_num, title, heading_html, summary_html, chronicle_html, hero_art_json, sort_order, visibility, owner, updated_at) VALUES (${sqlStr(id)}, ${sqlStr(journalKey)}, ${sqlStr(slug)}, ${sqlStr(act)}, '', ${sqlStr(title)}, ${sqlStr(headingHtml)}, ${sqlStr(summaryHtml.slice(0, CHUNK))}, ${sqlStr(firstChron)}, ${sqlStr(heroArtJson)}, ${sortOrder}, ${sqlStr(visibility)}, ${sqlStr(owner)}, ${sqlStr(now)});`
  );
  for (let off = CHUNK; off < chronicleHtml.length; off += CHUNK) {
    journalSql.push(
      `UPDATE journal_chapters SET chronicle_html = chronicle_html || ${sqlStr(chronicleHtml.slice(off, off + CHUNK))} WHERE id = ${sqlStr(id)};`
    );
  }
  journalSql.push(
    `INSERT INTO lore_fts (entity_type, slug, title, visibility, owner, plain_text) VALUES ('journal', ${sqlStr(id)}, ${sqlStr(title)}, ${sqlStr(visibility)}, ${sqlStr(owner)}, ${sqlStr(plainText.slice(0, 45000))});`
  );
}

function exportJournal(relPath, journalKey, owner = '') {
  const full = path.join(V1_ROOT, relPath);
  if (!fs.existsSync(full)) return;
  const html = fs.readFileSync(full, 'utf8');
  const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  const main = mainMatch ? mainMatch[1] : html;
  const headingTag = /<h2\b[^>]*>[\s\S]*?(?:Act|Prologue)\b/i.test(main)
    ? 'h2'
    : /<h1\b[^>]*>[\s\S]*?(?:Act|Prologue)\b/i.test(main)
      ? 'h1'
      : /<h2\b/i.test(main)
        ? 'h2'
        : null;
  const splitRe = headingTag ? new RegExp(`(?=<${headingTag}\\b[^>]*>)`, 'i') : null;
  const testRe = headingTag ? new RegExp(`<${headingTag}\\b`, 'i') : null;
  const parts = splitRe ? main.split(splitRe).filter(p => testRe.test(p)) : [];
  const visibility = owner ? 'private' : 'public';

  if (parts.length === 0) {
    const baseSlug = slugify(relPath.replace(/\/index\.html$/i, '').replace(/^journal\//i, '')) || journalKey;
    const title = extractTitle(html, baseSlug);
    const id = `${journalKey}:${baseSlug}`;
    const bodyHtml = rewriteAssetUrls(main.trim());
    pushJournalInsert(id, journalKey, baseSlug, '', title, title, '', bodyHtml, '[]', journalCount, visibility, owner, stripHtml(bodyHtml));
    journalCount++;
    return;
  }

  let order = 0;
  const hRe = new RegExp(`<${headingTag}\\b[^>]*>([\\s\\S]*?)<\\/${headingTag}>`, 'i');
  for (const chunk of parts) {
    order++;
    const hMatch = chunk.match(hRe);
    const headingHtml = hMatch ? hMatch[1].trim() : `Chapter ${order}`;
    const cleanHeading = stripHtml(headingHtml);
    const strongM = headingHtml.match(/<strong>([\s\S]*?)<\/strong>/i);
    const lines = headingHtml.split(/<br\s*\/?>/i).map(s => stripHtml(s)).filter(Boolean);
    const title = strongM ? stripHtml(strongM[1]) : (lines.length > 1 ? lines.slice(1).join(' · ') : cleanHeading);
    const actLine = lines[0] || headingHtml.replace(/<br\s*\/?>[\s\S]*$/i, '').trim();
    const slug = slugify(cleanHeading) || `ch-${order}`;
    const id = `${journalKey}:${slug}`;

    const afterH2 = chunk.replace(hRe, '').trim();
    const summaryMatch = afterH2.match(/^([\s\S]*?)<h3[^>]*>\s*Summary\s*<\/h3>([\s\S]*?)(?=<h3\b|$)/i);
    const chronicleMatch = afterH2.match(/<h3[^>]*>\s*Full Chronicle\s*<\/h3>([\s\S]*?)$/i);
    const preSummaryHtml = summaryMatch ? summaryMatch[1].trim() : '';
    const summaryHtml = rewriteAssetUrls(summaryMatch ? summaryMatch[2].trim() : '');
    const chronicleBody = chronicleMatch ? chronicleMatch[1].trim() : afterH2;
    const chronicleHtml = rewriteAssetUrls(
      preSummaryHtml ? `${preSummaryHtml}\n${chronicleBody}` : chronicleBody
    );

    const heroArt = [];
    for (const figM of chunk.matchAll(/<figure[^>]*>[\s\S]*?<img[^>]+src="([^"]+)"[^>]*>[\s\S]*?(?:<figcaption[^>]*>([\s\S]*?)<\/figcaption>)?[\s\S]*?<\/figure>/gi)) {
      const rawSrc = figM[1].replace(/^.*\/assets\//i, '').split('?')[0];
      heroArt.push({
        src: `/media/${encodeURIComponent(toWebpName(decodeURIComponent(rawSrc)))}`,
        caption: figM[2] ? stripHtml(figM[2]) : ''
      });
    }

    const isRevival = id === 'main:act-iii-li-the-revival';
    pushJournalInsert(
      id,
      journalKey,
      slug,
      stripHtml(actLine),
      title,
      headingHtml,
      summaryHtml,
      chronicleHtml,
      JSON.stringify(heroArt),
      order,
      isRevival ? 'private' : visibility,
      isRevival ? 'devin' : owner,
      stripHtml(summaryHtml + ' ' + chronicleHtml)
    );
    journalCount++;
  }
}

exportJournal('journal/index.html', 'main', '');
exportJournal('journal/galands-journal/index.html', 'jack', 'jack');
exportJournal('journal/vaereks-journal/index.html', 'sawyer', 'sawyer');
exportJournal('journal/telorins-journal/index.html', 'jon', 'jon');
exportJournal('journal/ghostly-wanderer/my-tale/index.html', 'jason', 'jason');
exportJournal('journal/ghostly-wanderer/heldrancs-tale/index.html', 'jason', 'jason');
exportJournal('journal/ghostly-wanderer/the-dark/index.html', 'jason', 'jason');
exportJournal('journal/ghostly-wanderer/the-demonic-lords/index.html', 'jason', 'jason');
exportJournal('journal/ghostly-wanderer/the-glaurfeldt/index.html', 'jason', 'jason');
exportJournal('journal/ghostly-wanderer/reference/index.html', 'jason', 'jason');

fs.writeFileSync(path.join(SEED_DIR, 'seed-journal.sql'), journalSql.join('\n') + '\n');

// 4. Export Codex + Atlas Pages (preserving exact bodyClass, section-bar subnav, toc rail, and scripts)
const pagesSql = ['-- Seed: Codex, Atlas, Index Structure, Media & Users'];
let pageCount = 0;

for (const kind of ['codex', 'atlas']) {
  const dir = path.join(V1_ROOT, kind);
  if (!fs.existsSync(dir)) continue;
  for (const file of fs.readdirSync(dir).sort()) {
    if (!file.endsWith('.html')) continue;
    const slug = `${kind}/${file.replace(/\.html$/i, '')}`;
    const html = fs.readFileSync(path.join(dir, file), 'utf8');
    const title = extractTitle(html, file.replace(/\.html$/i, ''));
    const bodyClassM = html.match(/<body\b[^>]*class="([^"]*)"/i);
    const sectionBarM = html.match(/<nav\b[^>]*id="section-bar"[^>]*>[\s\S]*?<\/nav>/i);
    const tocM = html.match(/<aside\b[^>]*class="[^"]*toc[^"]*"[^>]*>[\s\S]*?<\/aside>/i);
    const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
    const mainClassM = html.match(/<main\b[^>]*class="([^"]*)"/i);
    const scripts = [...html.matchAll(/<script\b[^>]+src="\/([^"?]+)(?:\?[^"]*)?"[^>]*>/gi)]
      .map(m => m[1])
      .filter(s => !['session-gate.js', 'login.js', 'player-mark.js', 'edit/edit.js', 'edit/core.js', 'edit/vis.js'].includes(s));
    const meta = {
      bodyClass: bodyClassM ? bodyClassM[1] : `${kind}-page`,
      mainClass: mainClassM ? mainClassM[1] : 'read',
      sectionBarHtml: sectionBarM ? sectionBarM[0] : '',
      tocHtml: tocM ? tocM[0] : '',
      scripts: [...new Set(scripts)]
    };
    const bodyHtml = rewriteAssetUrls(mainMatch ? mainMatch[1].trim() : '');
    pagesSql.push(
      `INSERT OR REPLACE INTO pages (slug, kind, title, body_html, meta_json, visibility, owner, updated_at) VALUES (${sqlStr(slug)}, ${sqlStr(kind)}, ${sqlStr(title)}, ${sqlStr(bodyHtml)}, ${sqlStr(JSON.stringify(meta))}, 'public', '', ${sqlStr(now)});`
    );
    pagesSql.push(
      `INSERT INTO lore_fts (entity_type, slug, title, visibility, owner, plain_text) VALUES (${sqlStr(kind)}, ${sqlStr(slug)}, ${sqlStr(title)}, 'public', '', ${sqlStr(stripHtml(bodyHtml))});`
    );
    pageCount++;
  }
}

// 4b. Parse authoritative Index taxonomy & card order verbatim from index/ancients/index.html
const indexHtmlPath = path.join(V1_ROOT, 'index', 'ancients', 'index.html');
if (fs.existsSync(indexHtmlPath)) {
  const idxHtml = fs.readFileSync(indexHtmlPath, 'utf8');
  const mainM = idxHtml.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  const sections = [];
  if (mainM) {
    for (const secM of mainM[1].matchAll(/<section\b[^>]*class="index-cat"[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/section>/gi)) {
      const catId = secM[1];
      const secBody = secM[2];
      const h2M = secBody.match(/<h2>([\s\S]*?)<\/h2>/i);
      const catTitle = h2M ? stripHtml(h2M[1]) : catId;
      const groups = [];
      // Split by <h3 class="index-sub" id="...">...</h3> if present (Factions)
      const subParts = secBody.split(/(?=<h3\b[^>]*class="index-sub")/i);
      for (const part of subParts) {
        const h3M = part.match(/<h3\b[^>]*class="index-sub"[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/h3>/i);
        const cards = [];
        for (const cM of part.matchAll(/<a\b([^>]*class="index-card[^"]*"[^>]*)>([\s\S]*?)<\/a>/gi)) {
          const attrs = cM[1];
          const inner = cM[2];
          const hrefM = attrs.match(/href="\/articles\/([^/"#]+)\/?"/i);
          if (!hrefM) continue;
          const idM = attrs.match(/id="([^"]+)"/i);
          const epM = attrs.match(/data-epithet="([^"]*)"/i);
          const ownerM = attrs.match(/data-owner="([^"]+)"/i);
          const isPriv = /\bprivate\b/i.test(attrs);
          const titleM = inner.match(/<span>([\s\S]*?)<\/span>/i);
          const imgM = inner.match(/<img[^>]+src="([^"]+)"/i);
          let imgSrc = '';
          if (imgM) {
            const raw = imgM[1].replace(/^.*\/assets\//i, '').split('?')[0];
            imgSrc = `/media/${encodeURIComponent(toWebpName(decodeURIComponent(raw)))}`;
          }
          cards.push({
            id: idM ? idM[1] : `${catId}-${hrefM[1]}`,
            slug: hrefM[1],
            title: titleM ? stripHtml(titleM[1]) : hrefM[1],
            epithet: epM ? decodeEntities(epM[1]) : '',
            img: imgSrc,
            visibility: isPriv ? 'private' : 'public',
            owner: ownerM ? ownerM[1] : ''
          });
        }
        if (cards.length > 0 || h3M) {
          groups.push({
            subId: h3M ? h3M[1] : '',
            subTitle: h3M ? stripHtml(h3M[1]) : '',
            cards
          });
        }
      }
      sections.push({ id: catId, title: catTitle, groups });
    }
  }
  pagesSql.push(
    `INSERT OR REPLACE INTO pages (slug, kind, title, body_html, meta_json, visibility, owner, updated_at) VALUES ('index/structure', 'index', 'Index', '', ${sqlStr(JSON.stringify({ sections }))}, 'public', '', ${sqlStr(now)});`
  );
}

// Default roster (passphrase hashes configured via Worker secret / admin setup, never stored in plaintext)
const roster = [
  ['devin', 'Devin', 'admin', '[]'],
  ['sawyer', 'Sawyer', 'player', '["vaerek"]'],
  ['jack', 'Jack', 'player', '["galand-helviath"]'],
  ['jon', 'Jon', 'player', '["telorin","silar-scorria"]'],
  ['julie', 'Julie', 'player', '["saoirse"]'],
  ['sylum', 'Sylum', 'player', '["alaric"]'],
  ['jason', 'Jason', 'player', '[]']
];
for (const [u, d, r, chars] of roster) {
  pagesSql.push(
    `INSERT OR IGNORE INTO users (username, display_name, role, phrase_hash, character_slugs, created_at) VALUES (${sqlStr(u)}, ${sqlStr(d)}, ${sqlStr(r)}, '', ${sqlStr(chars)}, ${sqlStr(now)});`
  );
}

// 5. Batch-convert assets/ to WebP (or catalog existing WebP/SVG)
const assetsDir = path.join(V1_ROOT, 'assets');
let mediaCount = 0;
let origBytes = 0;
let webpBytes = 0;
let converted = 0;

const catalogPath = path.join(V1_ROOT, 'edit', 'media', 'catalog.json');
const catalogTags = new Map();
if (fs.existsSync(catalogPath)) {
  try {
    const cat = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
    const list = Array.isArray(cat) ? cat : (cat.items || Object.values(cat));
    for (const item of list) {
      if (item && (item.file || item.path || item.src)) {
        const key = path.basename(decodeURIComponent(item.file || item.path || item.src));
        catalogTags.set(key.toLowerCase(), {
          caption: item.caption || item.title || '',
          tags: Array.isArray(item.tags) ? item.tags : []
        });
      }
    }
  } catch {}
}

if (fs.existsSync(assetsDir)) {
  for (const file of fs.readdirSync(assetsDir).sort()) {
    const src = path.join(assetsDir, file);
    const stat = fs.statSync(src);
    if (!stat.isFile()) continue;
    const ext = path.extname(file).toLowerCase();
    const outName = toWebpName(file);
    const dest = path.join(MEDIA_OUT, outName);
    origBytes += stat.size;

    if (!SKIP_WEBP) {
      if (['.png', '.jpg', '.jpeg'].includes(ext)) {
        if (!fs.existsSync(dest)) {
          try {
            execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', src, '-c:v', 'libwebp', '-quality', '88', '-compression_level', '5', dest]);
            converted++;
          } catch {
            fs.copyFileSync(src, path.join(MEDIA_OUT, file));
          }
        }
      } else {
        if (!fs.existsSync(dest)) fs.copyFileSync(src, dest);
      }
    }

    const outSize = fs.existsSync(dest) ? fs.statSync(dest).size : stat.size;
    webpBytes += outSize;
    const meta = catalogTags.get(file.toLowerCase()) || { caption: '', tags: [] };
    const mime = outName.endsWith('.webp') ? 'image/webp' : (ext === '.svg' ? 'image/svg+xml' : 'application/octet-stream');

    pagesSql.push(
      `INSERT OR REPLACE INTO media (id, filename, r2_key, mime_type, bytes, caption, tags_json, created_at) VALUES (${sqlStr(slugify(outName))}, ${sqlStr(outName)}, ${sqlStr(outName)}, ${sqlStr(mime)}, ${outSize}, ${sqlStr(meta.caption)}, ${sqlStr(JSON.stringify(meta.tags))}, ${sqlStr(now)});`
    );
    mediaCount++;
  }
}

fs.writeFileSync(path.join(SEED_DIR, 'seed-pages-media.sql'), pagesSql.join('\n') + '\n');

console.log(JSON.stringify({
  articles: articleCount,
  journalChapters: journalCount,
  codexAtlasPages: pageCount,
  mediaFiles: mediaCount,
  webpConverted: converted,
  originalMB: +(origBytes / 1024 / 1024).toFixed(1),
  optimizedMB: +(webpBytes / 1024 / 1024).toFixed(1),
  savingsPct: origBytes ? +((1 - webpBytes / origBytes) * 100).toFixed(1) : 0
}, null, 2));
