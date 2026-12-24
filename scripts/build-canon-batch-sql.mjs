import fs from 'fs';

const scratch = 'C:/Users/User/.gemini/antigravity/brain/66c6fbe9-2e34-4146-9a4d-14ca1b02aa28/scratch';
const readD1 = name => JSON.parse(fs.readFileSync(`${scratch}/${name}`, 'utf8').replace(/^\uFEFF/, ''))[0].results;

const articles = readD1('d1_articles.json');
const chapters = readD1('d1_chapters.json');
const pages = readD1('d1_pages.json');
const lexicon = readD1('d1_lexicon.json');

const RENAMES = [
  { oldSlug: 'annbokar', oldTitle: 'Annbokar', newTitle: 'An Bokar', newSlug: 'an-bokar', replaceText: true },
  { oldSlug: 'elrinal', oldTitle: 'Elrinal', newTitle: 'Elrunal', newSlug: 'elrunal', replaceText: true },
  { oldSlug: 'eremir', oldTitle: 'Eremir', newTitle: 'Aer Emir', newSlug: 'aer-emir', replaceText: true },
  { oldSlug: 'gajid', oldTitle: 'Gajid', newTitle: 'Gajh Ede', newSlug: 'gajh-ede', replaceText: true },
  { oldSlug: 'harrison', oldTitle: 'Harrison', newTitle: 'Harrisen', newSlug: 'harrisen', replaceText: true },
  { oldSlug: 'high-crown', oldTitle: 'High Crown', newTitle: 'Highcrown', newSlug: 'highcrown', replaceText: true },
  { oldSlug: 'high-guard', oldTitle: 'High Guard', newTitle: 'Highguard', newSlug: 'highguard', replaceText: true },
  { oldSlug: 'kennis', oldTitle: 'Kennis', newTitle: 'Kennes', newSlug: 'kennes', replaceText: true },
  { oldSlug: 'korath', oldTitle: 'Korath', newTitle: 'Corranth', newSlug: 'corranth', replaceText: true },
  { oldSlug: 'lord-of-the-four', oldTitle: 'Lord of the Four', newTitle: 'Lord of the Four Pillars', newSlug: 'lord-of-the-four-pillars', replaceText: false },
  { oldSlug: 'massimo', oldTitle: 'Massimo', newTitle: 'Massimor', newSlug: 'massimor', replaceText: true },
  { oldSlug: 'megana', oldTitle: 'Megana', newTitle: 'Magana', newSlug: 'magana', replaceText: true },
  { oldSlug: 'salyo', oldTitle: 'Salyo', newTitle: 'Sowlio Veffe', newSlug: 'sowlio-veffe', replaceText: true },
  { oldSlug: 'sorok', oldTitle: 'Sorok', newTitle: 'Serukh', newSlug: 'serukh', replaceText: true },
  { oldSlug: 'tarmelian', oldTitle: 'Tarmelian', newTitle: 'Tarmellion', newSlug: 'tarmellion', replaceText: true },
  { oldSlug: 'the-adarans', oldTitle: 'The Adarans', newTitle: 'The Adahrans', newSlug: 'the-adahrans', replaceText: true, extraPairs: [['Adarans', 'Adahrans'], ['Adaran', 'Adahran']] },
  { oldSlug: 'the-city-of-pine', oldTitle: 'The City of Pine', newTitle: 'The City of Pyne', newSlug: 'the-city-of-pyne', replaceText: true, extraPairs: [['City of Pine', 'City of Pyne']] },
  { oldSlug: 'the-heskin-tongue', oldTitle: 'The Heskin Tongue', newTitle: 'The Heskan Tongue', newSlug: 'the-heskan-tongue', replaceText: true, extraPairs: [['Heskin', 'Heskan']] },
  { oldSlug: 'the-oracene', oldTitle: 'The Oracene', newTitle: 'The Auracine', newSlug: 'the-auracine', replaceText: true, extraPairs: [['Oracene', 'Auracine']] },
  { oldSlug: 'the-shiokian-altar', oldTitle: 'The Shiokian Altar', newTitle: 'The Shiokan Altar', newSlug: 'the-shiokan-altar', replaceText: true, extraPairs: [['Shiokian', 'Shiokan']] },
  { oldSlug: 'the-shiokian-archdruid-s-sigil', oldTitle: 'The Shiokian Archdruid’s Sigil', newTitle: 'The Shiokan Archdruid’s Sigil', newSlug: 'the-shiokan-archdruid-s-sigil', replaceText: true },
  { oldSlug: 'the-shiokian-druids', oldTitle: 'The Shiokian Druids', newTitle: 'The Shiokan Druids', newSlug: 'the-shiokan-druids', replaceText: true },
  { oldSlug: 'the-shiokian-wolves', oldTitle: 'The Shiokian Wolves', newTitle: 'The Shiokan Wolves', newSlug: 'the-shiokan-wolves', replaceText: true },
  { oldSlug: 'tumasa', oldTitle: 'Tumasa', newTitle: 'Tum Masa', newSlug: 'tum-masa', replaceText: true },
  { oldSlug: 'val-norein', oldTitle: 'Val Norein', newTitle: 'Val’Norain', newSlug: 'val-norain', replaceText: true },
  { oldSlug: 'wren', oldTitle: 'Wren', newTitle: 'Wren Jacan', newSlug: 'wren-jacan', replaceText: false },
  { oldSlug: 'wretched-king', oldTitle: 'Wretched King', newTitle: 'The Wretched King', newSlug: 'the-wretched-king', replaceText: false },
  { oldSlug: 'year-of-the-pink-sapling', oldTitle: 'Year of the Pink Sapling', newTitle: 'The Year of the Pink Sapling', newSlug: 'the-year-of-the-pink-sapling', replaceText: false }
];

const REMOVALS = [
  { slug: 'the-air-wisps' },
  { slug: 'the-armor-potency-runes' },
  { slug: 'the-empire-of-reim', redirectTo: 'the-empire-of-raim' },
  { slug: 'the-fourth-rank-spell-scrolls' },
  { slug: 'the-telorin-clef' }
];

const escSql = s => String(s ?? '').replace(/'/g, "''");
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const now = new Date().toISOString();

function applyAllReplacements(html) {
  if (!html) return html;
  let out = html;
  for (const r of RENAMES) {
    if (r.oldSlug !== r.newSlug) {
      out = out.replace(new RegExp(`/articles/${escRe(r.oldSlug)}(?=[/"'#?]|$)`, 'g'), `/articles/${r.newSlug}`);
    }
  }
  out = out.replace(/\/articles\/the-empire-of-reim(?=[/"'#?]|$)/g, '/articles/the-empire-of-raim');

  const parts = out.split(/(<[^>]+>)/g);
  for (let i = 0; i < parts.length; i += 2) {
    let seg = parts[i];
    for (const r of RENAMES) {
      if (r.replaceText) {
        seg = seg.replace(new RegExp(`(?<![A-Za-z0-9])${escRe(r.oldTitle)}(?![A-Za-z0-9])`, 'g'), r.newTitle);
      }
      if (r.extraPairs) {
        for (const [a, b] of r.extraPairs) {
          seg = seg.replace(new RegExp(`(?<![A-Za-z0-9])${escRe(a)}(?![A-Za-z0-9])`, 'g'), b);
        }
      }
    }
    seg = seg.replace(/(?<![A-Za-z0-9])Empire of Reim(?![A-Za-z0-9])/g, 'Empire of Raim');
    parts[i] = seg;
  }
  return parts.join('');
}

function upsertDossierPronunciation(bodyHtml, phonetic, ipa) {
  if (!bodyHtml || !phonetic) return bodyHtml;
  const val = ipa ? `${phonetic} (${ipa})` : phonetic;
  const escVal = val.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  if (/<dt>Pronunciation<\/dt>\s*<dd>[\s\S]*?<\/dd>/i.test(bodyHtml)) {
    return bodyHtml.replace(/<dt>Pronunciation<\/dt>\s*<dd>[\s\S]*?<\/dd>/i, `<dt>Pronunciation</dt><dd>${escVal}</dd>`);
  }
  if (/<dt>Name<\/dt>\s*<dd>[\s\S]*?<\/dd>/i.test(bodyHtml)) {
    return bodyHtml.replace(/(<dt>Name<\/dt>\s*<dd>[\s\S]*?<\/dd>)/i, `$1<dt>Pronunciation</dt><dd>${escVal}</dd>`);
  }
  return bodyHtml;
}

// Build lookup for locked pronunciations by slug (mapping renamed oldSlug -> newSlug too)
const renameByOldSlug = new Map(RENAMES.map(r => [r.oldSlug, r]));
const removeSlugs = new Set(REMOVALS.map(r => r.slug));
const pronBySlug = new Map();
for (const l of lexicon) {
  if (l.status === 'locked' && l.phonetic) {
    const ren = renameByOldSlug.get(l.slug);
    pronBySlug.set(ren ? ren.newSlug : l.slug, { phonetic: l.phonetic, ipa: l.ipa || '' });
  }
}

const sql = [];
let artRenames = 0, artBodyUpdates = 0, artPronUpdates = 0, chUpdates = 0, pgUpdates = 0, artDeletes = 0;

// 1. Slug redirects
for (const r of RENAMES) {
  if (r.oldSlug !== r.newSlug) {
    sql.push(`INSERT OR REPLACE INTO slug_redirects (old_slug, new_slug, created_at) VALUES ('${escSql(r.oldSlug)}', '${escSql(r.newSlug)}', '${escSql(now)}');`);
  }
}
for (const rm of REMOVALS) {
  if (rm.redirectTo) {
    sql.push(`INSERT OR REPLACE INTO slug_redirects (old_slug, new_slug, created_at) VALUES ('${escSql(rm.slug)}', '${escSql(rm.redirectTo)}', '${escSql(now)}');`);
  }
}

// 2. Articles: removals, renames, text replacements, and Dossier pronunciations (never touch vaerek-rathkin)
const existingSlugs = new Set(articles.map(a => a.slug));
for (const a of articles) {
  if (removeSlugs.has(a.slug)) {
    sql.push(`DELETE FROM articles WHERE slug = '${escSql(a.slug)}';`);
    sql.push(`DELETE FROM lore_fts WHERE entity_type = 'article' AND slug = '${escSql(a.slug)}';`);
    artDeletes++;
    continue;
  }
  if (a.slug === 'vaerek-rathkin') continue; // standing guardrail: keep Vaerek untouched

  const ren = renameByOldSlug.get(a.slug);
  let targetSlug = a.slug;
  let targetTitle = a.title;
  if (ren) {
    targetTitle = ren.newTitle;
    if (ren.newSlug !== a.slug && !existingSlugs.has(ren.newSlug)) {
      targetSlug = ren.newSlug;
    }
    artRenames++;
  }

  let body = applyAllReplacements(a.body_html || '');
  if (ren) {
    body = body.replace(
      new RegExp(`(<dt>Name<\\/dt>\\s*<dd>)${escRe(ren.oldTitle)}(<\\/dd>)`, 'i'),
      `$1${ren.newTitle}$2`
    );
  }
  const pron = pronBySlug.get(targetSlug);
  const beforePron = body;
  if (pron) {
    body = upsertDossierPronunciation(body, pron.phonetic, pron.ipa);
    if (body !== beforePron) artPronUpdates++;
  }

  if (targetSlug !== a.slug || targetTitle !== a.title || body !== (a.body_html || '')) {
    if (body !== (a.body_html || '')) artBodyUpdates++;
    sql.push(
      `UPDATE articles SET slug = '${escSql(targetSlug)}', title = '${escSql(targetTitle)}', body_html = '${escSql(body)}', updated_at = '${escSql(now)}' WHERE slug = '${escSql(a.slug)}';`
    );
    if (targetSlug !== a.slug || targetTitle !== a.title) {
      sql.push(`DELETE FROM lore_fts WHERE entity_type = 'article' AND slug = '${escSql(a.slug)}';`);
      sql.push(
        `INSERT INTO lore_fts (entity_type, slug, title, visibility, owner, plain_text) VALUES ('article', '${escSql(targetSlug)}', '${escSql(targetTitle)}', '${escSql(a.visibility)}', '${escSql(a.owner)}', '${escSql(body.replace(/<[^>]+>/g, ' '))}');`
      );
    }
  }
}

// 3. Journal chapters
for (const ch of chapters) {
  const s2 = applyAllReplacements(ch.summary_html || '');
  const c2 = applyAllReplacements(ch.chronicle_html || '');
  if (s2 !== (ch.summary_html || '') || c2 !== (ch.chronicle_html || '')) {
    sql.push(
      `UPDATE journal_chapters SET summary_html = '${escSql(s2)}', chronicle_html = '${escSql(c2)}', updated_at = '${escSql(now)}' WHERE id = '${escSql(ch.id)}';`
    );
    chUpdates++;
  }
}

// 4. Pages + index/structure
for (const pg of pages) {
  const b2 = applyAllReplacements(pg.body_html || '');
  let m2 = pg.meta_json || '';
  if (pg.slug === 'index/structure' && m2) {
    try {
      const parsed = JSON.parse(m2);
      if (Array.isArray(parsed.sections)) {
        for (const sec of parsed.sections) {
          for (const g of sec.groups || []) {
            g.cards = (g.cards || [])
              .filter(card => !removeSlugs.has(card.slug))
              .map(card => {
                const ren = renameByOldSlug.get(card.slug);
                if (ren) return { ...card, slug: ren.newSlug, title: ren.newTitle };
                return card;
              });
          }
        }
      }
      m2 = JSON.stringify(parsed);
    } catch {}
  }
  if (b2 !== (pg.body_html || '') || m2 !== (pg.meta_json || '')) {
    sql.push(
      `UPDATE pages SET body_html = '${escSql(b2)}', meta_json = '${escSql(m2)}', updated_at = '${escSql(now)}' WHERE slug = '${escSql(pg.slug)}';`
    );
    pgUpdates++;
  }
}

// 5. Update lexicon table to reflect renames & removals
for (const rm of REMOVALS) {
  sql.push(`DELETE FROM lexicon WHERE slug = '${escSql(rm.slug)}';`);
}
for (const r of RENAMES) {
  sql.push(
    `UPDATE lexicon SET slug = '${escSql(r.newSlug)}', title = '${escSql(r.newTitle)}', note = '', updated_at = '${escSql(now)}' WHERE slug = '${escSql(r.oldSlug)}';`
  );
}

const outPath = `${scratch}/apply_canon_batch.sql`;
fs.writeFileSync(outPath, sql.join('\n'), 'utf8');
console.log(JSON.stringify({ artRenames, artDeletes, artBodyUpdates, artPronUpdates, chUpdates, pgUpdates, totalStatements: sql.length }, null, 2));
