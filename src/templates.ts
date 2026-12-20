import type { ArticleRow, JournalChapterRow, PageRow, SessionUser } from './types';

export function esc(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface IndexCardItem {
  id: string;
  slug: string;
  title: string;
  epithet: string;
  img: string;
  visibility: string;
  owner: string;
}

export interface IndexSection {
  id: string;
  title: string;
  groups: Array<{
    subId: string;
    subTitle: string;
    cards: IndexCardItem[];
  }>;
}

const ADMIN_EDITOR_CSS = `
.v2-auth-slot{position:absolute;right:20px;top:50%;transform:translateY(-50%);display:flex;align-items:center;gap:10px;z-index:20}
.v2-auth-btn{background:none;border:none;color:rgba(236,230,220,.72);font:500 11px/1 system-ui,-apple-system,sans-serif;letter-spacing:.2em;text-transform:uppercase;cursor:pointer;padding:6px 8px}
.v2-auth-btn:hover{color:#fff}
`;

function renderRichEditorOverlay(opts: {
  mode: 'journal' | 'article';
  id: string;
  title: string;
  subLabel: string;
  subPlaceholder: string;
  visibility: string;
  art: Array<{ src: string; caption: string }>;
  fields: Array<{ label: string; html: string; large?: boolean }>;
}): string {
  const toolbar = `
    <div class="ve-toolbar" role="toolbar" aria-label="Formatting">
      <button type="button" class="ve-tb-btn" data-cmd="bold" title="Bold (Ctrl+B)" aria-label="Bold"><strong>B</strong></button>
      <button type="button" class="ve-tb-btn" data-cmd="italic" title="Italic (Ctrl+I)" aria-label="Italic"><em>I</em></button>
      <button type="button" class="ve-tb-btn" data-cmd="underline" title="Underline (Ctrl+U)" aria-label="Underline"><u>U</u></button>
      <span class="ve-tb-sep"></span>
      <button type="button" class="ve-tb-btn" data-action="h2" title="Heading 2" aria-label="Heading 2">H2</button>
      <button type="button" class="ve-tb-btn" data-action="h3" title="Heading 3" aria-label="Heading 3">H3</button>
      <button type="button" class="ve-tb-btn" data-action="dlg" title="Dialogue Line (Ctrl+Shift+D)" aria-label="Dialogue Line">“”</button>
      <button type="button" class="ve-tb-btn" data-action="quote" title="Blockquote" aria-label="Blockquote"><svg viewBox="0 0 16 16"><path d="M3 6h4v4H4v2m6-6h4v4h-3v2"/></svg></button>
      <span class="ve-tb-sep"></span>
      <button type="button" class="ve-tb-btn" data-cmd="insertUnorderedList" title="Bulleted List" aria-label="Bulleted List"><svg viewBox="0 0 16 16"><path d="M6 4h8M6 8h8M6 12h8M2.5 4h.5M2.5 8h.5M2.5 12h.5"/></svg></button>
      <button type="button" class="ve-tb-btn" data-cmd="insertOrderedList" title="Numbered List" aria-label="Numbered List"><svg viewBox="0 0 16 16"><path d="M6 4h8M6 8h8M6 12h8M2 4h1v2M2 8h1.5M2 12h1.5"/></svg></button>
      <button type="button" class="ve-tb-btn" data-action="link" title="Insert Link" aria-label="Insert Link"><svg viewBox="0 0 16 16"><path d="M6.5 9.5l3-3M5 7L3.5 8.5a2.5 2.5 0 0 0 3.5 3.5L8.5 10.5M11 9l1.5-1.5a2.5 2.5 0 0 0-3.5-3.5L7.5 5.5"/></svg></button>
      <span class="ve-tb-sep"></span>
      <button type="button" class="ve-tb-btn" data-cmd="undo" title="Undo (Ctrl+Z)" aria-label="Undo"><svg viewBox="0 0 16 16"><path d="M4 7h6a3 3 0 1 1 0 6H7M4 7l3-3M4 7l3 3"/></svg></button>
      <button type="button" class="ve-tb-btn" data-cmd="redo" title="Redo (Ctrl+Y)" aria-label="Redo"><svg viewBox="0 0 16 16"><path d="M12 7H6a3 3 0 1 0 0 6h3M12 7L9 4M12 7l-3 3"/></svg></button>
      <button type="button" class="ve-tb-btn" data-action="clear" title="Clear Formatting" aria-label="Clear Formatting"><svg viewBox="0 0 16 16"><path d="M3 13l10-10M5 4h8M8 4l-2 9"/></svg></button>
      <span class="ve-tb-sep"></span>
      <button type="button" class="ve-tb-btn" id="ve-toggle-raw" title="Toggle Raw HTML" aria-label="Toggle Raw HTML">&lt;/&gt;</button>
    </div>`;

  const sections = opts.fields
    .map(
      f => `<div class="ve-sec-label">${esc(f.label)}</div>
      <div class="ve-surface${f.large ? ' ve-surface-lg' : ''}" contenteditable="true" spellcheck="true">${f.html}</div>
      <textarea class="ve-raw" spellcheck="false">${esc(f.html)}</textarea>`
    )
    .join('');

  return `<link rel="stylesheet" href="/v2-editor.css">
<div class="ve-overlay" id="ve-overlay" data-mode="${opts.mode}" data-id="${esc(opts.id)}" data-art="${esc(JSON.stringify(opts.art))}" data-ee-ui>
  <div class="ve-topbar">
    ${toolbar}
    <div class="ve-actions">
      <select class="ve-vis" id="ve-vis" aria-label="Visibility">
        <option value="public"${opts.visibility === 'public' ? ' selected' : ''}>Public</option>
        <option value="private"${opts.visibility !== 'public' ? ' selected' : ''}>Private</option>
      </select>
      <button type="button" class="ve-btn" id="ve-close">Close</button>
      <button type="button" class="ve-btn ve-btn-save" id="ve-save">Save</button>
    </div>
  </div>
  <div class="ve-shell">
    <div class="ve-meta-row">
      <input class="ve-kicker-in" id="ve-sub" value="${esc(opts.subLabel)}" placeholder="${esc(opts.subPlaceholder)}">
    </div>
    <input class="ve-title-in" id="ve-title" value="${esc(opts.title)}" placeholder="Title">
    <div class="ve-sec-label">${opts.mode === 'journal' ? 'Background Art & Captions' : 'Hero Art'}</div>
    <div class="ve-art-box">
      <div class="ve-art-strip" id="ve-art-strip"></div>
      <div class="ve-art-controls">
        <input class="ve-art-cap" id="ve-art-cap" placeholder="Caption for selected artwork...">
        <button type="button" class="ve-tb-btn" id="ve-art-left" title="Move left" aria-label="Move left">&#8592;</button>
        <button type="button" class="ve-tb-btn" id="ve-art-right" title="Move right" aria-label="Move right">&#8594;</button>
        <button type="button" class="ve-tb-btn" id="ve-art-del" title="Remove artwork" aria-label="Remove artwork">&times;</button>
      </div>
    </div>
    ${sections}
  </div>
</div>
<div class="ve-gal-modal" id="ve-gal-modal" data-ee-ui>
  <div class="ve-gal-box">
    <div class="ve-gal-head">
      <input class="ve-gal-search" id="ve-gal-search" type="search" placeholder="Search Gallery art by filename or caption...">
      <label class="ve-btn ve-btn-save" style="display:inline-flex;align-items:center;cursor:pointer">
        Upload Art
        <input type="file" id="ve-gal-upload" accept="image/*" hidden>
      </label>
      <button type="button" class="ve-btn" id="ve-gal-close">Close</button>
    </div>
    <div class="ve-gal-grid" id="ve-gal-grid"></div>
  </div>
</div>
<div class="ve-toast" id="ve-toast"></div>
<script src="/v2-editor.js" defer></script>`;
}

function masthead(active: 'atlas' | 'codex' | 'index' | 'journal' | 'search' | '', user: SessionUser | null, editTrigger = false): string {
  const isAdmin = user?.role === 'admin';
  const authHtml =
    user && user.role !== 'guest'
      ? `<span class="v2-auth-slot">${isAdmin && editTrigger ? '<button type="button" class="v2-auth-btn" id="v2-open-edit">Edit</button>' : ''}<form method="post" action="/api/auth/logout" style="margin:0"><button type="submit" class="v2-auth-btn">Log out</button></form></span>`
      : `<span class="v2-auth-slot"><a class="v2-auth-btn" href="/login/">Enter</a></span>`;

  return `<div class="mast"><header class="topbar"><span class="mark"></span><form action="/search/"><input id="seek" name="q" type="search" placeholder="Search" aria-label="Search"></form><nav class="filters"><a class="${active === 'atlas' ? 'active' : ''}" href="/atlas/">Atlas</a><a class="${active === 'codex' ? 'active' : ''}" href="/codex/lore/">Codex</a><a class="${active === 'index' ? 'active' : ''}" href="/index/ancients/">Index</a><a class="${active === 'journal' ? 'active' : ''}" href="/journal/">Journal</a><a class="" href="https://play.elorae.world/" target="_blank" rel="noreferrer noopener">Play</a></nav>${authHtml}</header></div>`;
}

export function renderLoginPage(errorMsg = ''): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Elorae</title>
<link rel="stylesheet" href="/styles.css">
<link rel="stylesheet" href="/html.css">
<link rel="icon" href="/favicon.svg">
</head>
<body class="login-page">
<div class="mast"><header class="topbar login-top"><span class="mark"></span></header></div>
<main class="login-card">
<div class="login-box">
<p class="login-kicker" id="login-elorae">ELORAE</p>
<form id="login-form" method="post" action="/api/auth/login" autocomplete="off">
<p class="login-err" id="login-err"${errorMsg ? '' : ' hidden'}>${esc(errorMsg || 'Try again.')}</p>
<input id="login-code" name="phrase" type="password" autocomplete="off" spellcheck="false" placeholder="Phrase" autofocus>
<div class="login-actions" id="login-enter-actions">
<button type="submit" id="login-submit">Enter</button>
</div>
</form>
<div class="login-swap" id="login-swap">
<div class="login-stage" id="login-welcome-stage">
<p class="login-welcome" id="login-welcome" hidden>Welcome</p>
<p class="login-name" id="login-name" hidden></p>
</div>
</div>
<form id="login-guest-form" method="post" action="/api/auth/guest" style="margin:0">
<button type="submit" id="login-guest" class="login-guest">Guest</button>
</form>
</div>
</main>
<canvas id="friend-glow"></canvas>
<script src="/glow.js"></script>
<script>
(() => {
  const form = document.getElementById('login-form');
  const guestForm = document.getElementById('login-guest-form');
  const err = document.getElementById('login-err');
  const input = document.getElementById('login-code');
  const welcome = document.getElementById('login-welcome');
  const nameEl = document.getElementById('login-name');
  form?.addEventListener('submit', async e => {
    e.preventDefault();
    if (err) err.hidden = true;
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { accept: 'application/json' },
        body: new FormData(form)
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (err) { err.textContent = data.error || 'Try again.'; err.hidden = false; }
        input?.select();
        return;
      }
      form.hidden = true;
      if (guestForm) guestForm.hidden = true;
      if (welcome) welcome.hidden = false;
      if (nameEl) { nameEl.textContent = data.displayName || ''; nameEl.hidden = false; }
      setTimeout(() => { location.href = data.redirect || '/journal/'; }, 1200);
    } catch {
      form.submit();
    }
  });
})();
</script>
</body>
</html>`;
}

function formatChapterDropdownLabel(act: string, title: string): { group: string; label: string } {
  const cleanTitle = title
    .replace(/^(?:Act\s+[IVXLCDM0]+|Prologue)(?:\s*[,.:\-]\s*|\s+)(?:Chapter\s+)?[IVXLCDM]+\s*[:·\-–—]?\s*/i, '')
    .trim() || title;
  const mPro = /^Prologue[,\s]+([IVXLCDM]+)/i.exec(act);
  if (mPro) {
    return { group: 'Prologue', label: `Prologue ${mPro[1].toUpperCase()} · ${cleanTitle}` };
  }
  const mAct = /^Act\s+([IVXLCDM]+)[,\s]+(?:Chapter\s+)?([IVXLCDM]+)/i.exec(act);
  if (mAct) {
    return { group: `Act ${mAct[1].toUpperCase()}`, label: `${mAct[1].toUpperCase()}. ${mAct[2].toUpperCase()} · ${cleanTitle}` };
  }
  return { group: 'Chapters', label: act ? `${act} · ${cleanTitle}` : cleanTitle };
}

function parseChapterKicker(act: string, title: string, journalKey = 'main'): { kicker: string; cleanTitle: string } {
  const cleanTitle =
    title
      .replace(/\s*-\s*The Journal of the Ghostly Wanderer\s*$/i, '')
      .replace(/^(?:Act\s+[IVXLCDM0]+|Prologue)(?:\s*[,.:\-]\s*|\s+)(?:Chapter\s+)?[IVXLCDM]+\s*[:·\-–—]?\s*/i, '')
      .trim() || title;
  if (journalKey === 'jason') return { kicker: 'The Ghostly Wanderer', cleanTitle };
  const mPro = /^Prologue[,\s]+([IVXLCDM]+)/i.exec(act);
  if (mPro) return { kicker: `Prologue - ${mPro[1].toUpperCase()}`, cleanTitle };
  const mAct = /^Act\s+([IVXLCDM]+)[,\s]+(?:Chapter\s+)?([IVXLCDM]+)/i.exec(act);
  if (mAct) return { kicker: `${mAct[1].toUpperCase()} - ${mAct[2].toUpperCase()}`, cleanTitle };
  return { kicker: act || '', cleanTitle };
}

export function renderJournalPage(opts: {
  user: SessionUser | null;
  chapter: JournalChapterRow;
  chapters: Array<{ id: string; slug: string; act: string; title: string; journal_key: string }>;
  prevSlug: string | null;
  nextSlug: string | null;
  prevLabel?: string | null;
  nextLabel?: string | null;
}): string {
  const basePath = opts.chapter.journal_key === 'main' ? '/journal' : `/journal/${opts.chapter.journal_key}`;
  let slides: Array<{ src: string; caption: string }> = [];
  try {
    slides = JSON.parse(opts.chapter.hero_art_json || '[]');
  } catch {}
  if (slides.length === 0) {
    const combined = `${opts.chapter.summary_html}\n${opts.chapter.chronicle_html}`;
    for (const m of combined.matchAll(/<figure[^>]*>[\s\S]*?<img[^>]+src="(\/media\/[^"]+)"[^>]*>[\s\S]*?(?:<figcaption[^>]*>([\s\S]*?)<\/figcaption>)?[\s\S]*?<\/figure>(?:\s*<h6[^>]*>([\s\S]*?)<\/h6>)?/gi)) {
      const capText = (m[2] || m[3] || '').replace(/<[^>]+>/g, '').trim();
      slides.push({ src: m[1], caption: capText });
    }
    if (slides.length === 0) {
      const m = combined.match(/<img[^>]+src="(\/media\/[^"]+)"/i);
      if (m) slides.push({ src: m[1], caption: '' });
    }
  }

  const firstSlide = slides[0] || null;
  const preloadHeroTag = firstSlide
    ? `<link rel="preload" as="image" href="${esc(firstSlide.src)}" fetchpriority="high">`
    : '';

  // Only include private journal links for authorized logged-in owners or admin — NEVER for Guests
  const privateLinks: Array<{ owner: string; href: string; label: string }> = [
    { owner: 'jason', href: '/journal/jason/', label: 'The Ghostly Wanderer' },
    { owner: 'jack', href: '/journal/jack/', label: "Galand's Journal" },
    { owner: 'sawyer', href: '/journal/sawyer/', label: "Vaerek's Journal" },
    { owner: 'jon', href: '/journal/jon/', label: "Telorin's Journal" }
  ];
  const visiblePrivate =
    opts.user && opts.user.role !== 'guest'
      ? privateLinks.filter(p => opts.user!.role === 'admin' || opts.user!.username === p.owner)
      : [];

  const curFmt = formatChapterDropdownLabel(opts.chapter.act, opts.chapter.title.replace(/\s*-\s*The Journal of the Ghostly Wanderer\s*$/i, ''));
  const { kicker, cleanTitle } = parseChapterKicker(opts.chapter.act, opts.chapter.title, opts.chapter.journal_key);

  // Build Act-grouped dropdown HTML directly on the server (zero JS DOM patching)
  let listHtml = '';
  if (opts.chapter.journal_key !== 'main') {
    listHtml += `<a class="jr-home" href="/journal/">&#8592; Main Journal</a>`;
  }
  if (visiblePrivate.length) {
    listHtml += `<div class="jr-more">Private Journal</div>`;
    for (const p of visiblePrivate) {
      listHtml += `<a class="jr-pj${p.owner === opts.chapter.journal_key ? ' on' : ''}" href="${esc(p.href)}">${esc(p.label)}</a>`;
    }
  }
  let lastGroup = '';
  for (const ch of opts.chapters) {
    const fmt = formatChapterDropdownLabel(ch.act, ch.title);
    if (fmt.group !== lastGroup) {
      listHtml += `<div class="jr-act">${esc(fmt.group)}</div>`;
      lastGroup = fmt.group;
    }
    const isOn = ch.slug === opts.chapter.slug;
    listHtml += `<a href="${esc(`${basePath}/${ch.slug}/`)}"${isOn ? ' class="on" aria-current="true"' : ''}>${esc(fmt.label)}</a>`;
  }

  const arrowL = '<svg viewBox="0 0 12 20" aria-hidden="true"><path d="M10 2 2 10l8 8"/></svg>';
  const arrowR = '<svg viewBox="0 0 12 20" aria-hidden="true"><path d="m2 2 8 8-8 8"/></svg>';
  const prevHref = opts.prevSlug ? `${basePath}/${opts.prevSlug}/` : null;
  const nextHref = opts.nextSlug ? `${basePath}/${opts.nextSlug}/` : null;

  const prevArrowHtml = prevHref
    ? `<a class="jr-arrow jr-prev" rel="prev" href="${esc(prevHref)}" data-tip="${esc(opts.prevLabel ? formatChapterDropdownLabel(opts.prevLabel.split(' · ')[0] || '', opts.prevLabel.split(' · ').slice(1).join(' · ') || opts.prevLabel).label : 'Previous')}" aria-label="${esc(opts.prevLabel ? `Previous, ${opts.prevLabel}` : 'Previous chapter')}">${arrowL}</a>`
    : `<span class="jr-arrow jr-prev jr-dis" aria-disabled="true">${arrowL}</span>`;
  const nextArrowHtml = nextHref
    ? `<a class="jr-arrow jr-next" rel="next" href="${esc(nextHref)}" data-tip="${esc(opts.nextLabel ? formatChapterDropdownLabel(opts.nextLabel.split(' · ')[0] || '', opts.nextLabel.split(' · ').slice(1).join(' · ') || opts.nextLabel).label : 'Next')}" aria-label="${esc(opts.nextLabel ? `Next, ${opts.nextLabel}` : 'Next chapter')}">${arrowR}</a>`
    : `<span class="jr-arrow jr-next jr-dis" aria-disabled="true">${arrowR}</span>`;

  const footHtml =
    (prevHref && opts.prevLabel
      ? `<a class="jr-earlier" href="${esc(prevHref)}">&#8249;&ensp;${esc(formatChapterDropdownLabel(opts.prevLabel.split(' · ')[0] || '', opts.prevLabel.split(' · ').slice(1).join(' · ') || opts.prevLabel).label)}</a>`
      : '') +
    (nextHref && opts.nextLabel
      ? `<a class="jr-later" href="${esc(nextHref)}">${esc(formatChapterDropdownLabel(opts.nextLabel.split(' · ')[0] || '', opts.nextLabel.split(' · ').slice(1).join(' · ') || opts.nextLabel).label)}&ensp;&#8250;</a>`
      : '');

  const editorModal =
    opts.user?.role === 'admin'
      ? renderRichEditorOverlay({
          mode: 'journal',
          id: opts.chapter.id,
          title: opts.chapter.title,
          subLabel: opts.chapter.act,
          subPlaceholder: 'Act / Chapter (e.g. Act III, LI)',
          visibility: opts.chapter.visibility,
          art: slides,
          fields: [
            { label: 'Summary', html: opts.chapter.summary_html },
            { label: 'Full Chronicle', html: opts.chapter.chronicle_html, large: true }
          ]
        })
      : '';

  const heading = opts.chapter.journal_key === 'jason'
    ? esc(cleanTitle)
    : (opts.chapter.heading_html || `${esc(opts.chapter.act)}<br><strong>${esc(cleanTitle)}</strong>`);

  return `<!doctype html>
<html lang="en" class="jr jr-done">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(cleanTitle)} · Journal - Elorae</title>
${preloadHeroTag}
<link rel="stylesheet" href="/styles.css">
<link rel="stylesheet" href="/html.css">
<link rel="stylesheet" href="/journal-rise.css">
<style>.topbar .rail-toggle,aside.toc,#section-bar,html.jr:not(.jr-classic) body.journal-rise main.read > figure,html.jr:not(.jr-classic) body.journal-rise main.read > figure + h6,html.jr:not(.jr-classic) body.journal-rise main.read > figure + h6 + hr,html.jr:not(.jr-classic) body.journal-rise main.read > hr:has(+ figure){display:none!important}body.journal-page main.read > p + p,body.journal-page main.read > figure + p,body.journal-page main.read > hr + p,body.journal-page main.read > h6 + p{margin-top:1.25em}body.journal-page main.read p.dlg{text-indent:1.7em;margin-top:.4em!important;margin-bottom:0!important}body.journal-page main.read p:not(.dlg)+p.dlg,body.journal-page main.read p.dlg+p:not(.dlg){margin-top:1.25em!important}.jr-arrow{opacity:.92;pointer-events:auto;cursor:pointer}.jr-arrow:hover{opacity:1;color:#fff}.jr-arrow.jr-dis{opacity:.25;pointer-events:none;cursor:default}${ADMIN_EDITOR_CSS}</style>
<link rel="icon" href="/favicon.svg">
</head>
<body class="journal-page journal-flow journal-rise${opts.user?.role === 'admin' ? ' login-devin' : ''}">
<div class="jr-stage" aria-hidden="true" data-slides="${esc(JSON.stringify(slides))}">
  ${firstSlide ? `<img class="jr-art on" src="${esc(firstSlide.src)}" alt="" fetchpriority="high" decoding="async">` : '<img class="jr-art" alt="" decoding="async">'}
  <img class="jr-art" alt="" decoding="async">
  <div class="jr-vig"></div>
  <div class="jr-veil"></div>
</div>
${masthead('journal', opts.user, true)}
<div class="jr-ui jr-topfade"></div>
<nav class="jr-ui jr-nav" aria-label="Journal chapters">
  ${prevArrowHtml}
  <details class="jr-dd">
    <summary aria-label="Choose chapter"><span class="jr-sl">${esc(curFmt.label)}</span></summary>
    <div class="jr-list">${listHtml}</div>
  </details>
  ${nextArrowHtml}
</nav>
<header class="jr-ui jr-hero">
  <div class="jr-kicker">${esc(kicker)}</div>
  <div class="jr-title">${esc(cleanTitle)}</div>
  <div class="jr-sub"></div>
  <button class="jr-cue" type="button"><span>Scroll to read</span><svg viewBox="0 0 20 12" aria-hidden="true"><path d="m2 2 8 8 8-8"/></svg></button>
</header>
<main class="with-toc read">
<h2>${heading}</h2>
${opts.chapter.summary_html ? `<h3>Summary</h3>\n${opts.chapter.summary_html}\n<h3>Full Chronicle</h3>` : ''}
${opts.chapter.chronicle_html}
</main>
<nav class="jr-ui jr-foot" aria-label="Chapter navigation">${footHtml}</nav>
${firstSlide?.caption ? `<div class="jr-ui jr-cap" aria-hidden="true">${esc(firstSlide.caption)}</div>` : ''}
${slides.length > 1 ? `<div class="jr-ui jr-capctl" role="group" aria-label="Background art"><button class="jr-cb" type="button" data-dir="-1" aria-label="Previous background">${arrowL}</button><span class="jr-cdots"></span><button class="jr-cb" type="button" data-dir="1" aria-label="Next background">${arrowR}</button></div>` : ''}
${editorModal}
<div class="v2-toast" id="v2-toast"></div>
<canvas id="friend-glow"></canvas>
<script src="/search.js" defer></script>
<script src="/glow.js" defer></script>
<script src="/v2-rise.js" defer></script>
<script src="/peek.js" defer></script>
<script src="/autolink.js" defer></script>
</body>
</html>`;
}

export function renderIndexPage(user: SessionUser | null, sections: IndexSection[]): string {
  const subLabels: Record<string, string> = {
    armies: 'Demonic Armies',
    kindred: 'Draconic Kindred',
    heartroot: 'Druids of Heartroot Sanctuary',
    'the-empire-of-raim': 'The Empire of Raim',
    'remnants-of-thalane': 'Remnants of Thalane',
    'the-elite': 'The Elite',
    'the-faithful': 'The Faithful'
  };
  const labelForSub = (subId: string, subTitle: string) =>
    subLabels[subId] || (subTitle && subTitle !== subId ? subTitle : subId.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()));
  const chevronSvg =
    '<svg viewBox="0 0 6 10" aria-hidden="true"><polyline points="1,1 5,5 1,9" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>';

  const tocCats = sections
    .map((sec, idx) => {
      const hasGroups = sec.groups.some(g => g.subTitle || g.subId);
      const nestHtml = hasGroups
        ? sec.groups
            .filter(g => g.cards.length > 0)
            .map(
              g =>
                `<div class="toc-group"><a class="toc-sub" href="#${esc(g.subId)}">${esc(labelForSub(g.subId, g.subTitle))}</a>` +
                g.cards.map(c => `<a class="toc-name" href="#${esc(c.id)}">${esc(c.title)}</a>`).join('') +
                `</div>`
            )
            .join('')
        : sec.groups
            .flatMap(g => g.cards)
            .map(c => `<a class="toc-name" href="#${esc(c.id)}">${esc(c.title)}</a>`)
            .join('');

      const hasCards = nestHtml.length > 0;
      const togBtn = hasCards
        ? `<button type="button" class="toc-tog" aria-expanded="false" aria-label="${esc(sec.title)}">${chevronSvg}</button>`
        : '';
      return `<div class="toc-cat"><div class="toc-row"><a class="${idx === 0 ? 'on' : ''}" href="#${esc(sec.id)}">${esc(sec.title)}</a>${togBtn}</div>${hasCards ? `<div class="toc-nest">${nestHtml}</div>` : ''}</div>`;
    })
    .join('');

  const mainSections = sections
    .map(sec => {
      const groupsHtml = sec.groups
        .filter(g => g.cards.length > 0)
        .map(g => {
          const subHead = g.subId || g.subTitle ? `<h3 class="index-sub" id="${esc(g.subId)}">${esc(labelForSub(g.subId, g.subTitle))}</h3>` : '';
          const cardsHtml = g.cards
            .map(c => {
              const epAttr = c.epithet ? ` data-epithet="${esc(c.epithet)}"` : '';
              const imgHtml = c.img ? `<img src="${esc(c.img)}" alt="" loading="lazy" decoding="async">` : '';
              return `<a class="index-card" id="${esc(c.id)}" href="/articles/${esc(c.slug)}/"${epAttr}><span>${esc(c.title)}</span>${imgHtml}</a>`;
            })
            .join('');
          return `${subHead}<div class="index-cards">${cardsHtml}</div>`;
        })
        .join('');
      return `<section class="index-cat" id="${esc(sec.id)}"><h2>${esc(sec.title)}</h2>${groupsHtml}</section>`;
    })
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Index - Elorae</title>
<link rel="stylesheet" href="/styles.css">
<link rel="stylesheet" href="/html.css">
<script src="/img.js"></script>
<script src="/cats-rail-boot.js"></script>
<script src="/rail-toggle.js"></script>
<style>${ADMIN_EDITOR_CSS}</style>
<link rel="icon" href="/favicon.svg">
</head>
<body class="index-page${user?.role === 'admin' ? ' login-devin' : ''}">
${masthead('index', user)}
<nav id="section-bar"><button type="button" class="sec-toggle" data-sec-for="index-toc" aria-controls="index-toc-panel" aria-expanded="false">Categories</button></nav>
<aside class="toc index-toc" id="index-toc"><nav class="index-toc-panel" id="index-toc-panel" aria-label="Categories"><div class="index-toc-head"><h3>Categories</h3></div>${tocCats}</nav></aside>
<main class="with-toc index-flow">${mainSections}</main>
<canvas id="friend-glow"></canvas>
<script src="/search.js"></script>
<script src="/glow.js"></script>
<script src="/rail-sections.js"></script>
<script src="/card-lore.js" defer></script>
<script src="/peek.js" defer></script>
</body>
</html>`;
}

export function renderArticlePage(user: SessionUser | null, article: ArticleRow): string {
  const hasArt = Boolean(article.hero_media_key);
  const heroImg = hasArt
    ? `<img src="/media/${encodeURIComponent(article.hero_media_key)}" alt="${esc(article.hero_alt || article.title)}">`
    : '';

  const editorModal =
    user?.role === 'admin'
      ? renderRichEditorOverlay({
          mode: 'article',
          id: article.slug,
          title: article.title,
          subLabel: article.epithet,
          subPlaceholder: 'Epithet',
          visibility: article.visibility,
          art: article.hero_media_key ? [{ src: `/media/${encodeURIComponent(article.hero_media_key)}`, caption: article.hero_alt || '' }] : [],
          fields: [{ label: 'Article Body', html: article.body_html, large: true }]
        })
      : '';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(article.title)} - Elorae</title>
<link rel="stylesheet" href="/styles.css">
<link rel="stylesheet" href="/html.css">
<link rel="stylesheet" href="/article-rise.css">
<link rel="stylesheet" href="/codex-layout.css">
<script src="/img.js"></script>
<script src="/article-rise.js"></script>
<script src="/rail-toggle.js"></script>
<style>${ADMIN_EDITOR_CSS}</style>
<link rel="icon" href="/favicon.svg">
</head>
<body class="article art-codex${user?.role === 'admin' ? ' login-devin' : ''}">
${masthead('index', user, true)}
<a class="art-back" href="/index/ancients/#${esc(article.category)}">Index</a>
<section class="art-hero${hasArt ? '' : ' no-art'}">${heroImg}<div class="art-title"><h1>${esc(article.title)}</h1><p class="art-epithet">${esc(article.epithet)}</p></div></section>
<main class="art-body">${article.body_html}</main>
${editorModal}
<div class="v2-toast" id="v2-toast"></div>
<canvas id="friend-glow"></canvas>
<script src="/search.js"></script>
<script src="/glow.js"></script>
<script src="/peek.js" defer></script>
<script src="/art-fit.js" defer></script>
<script src="/title-travel.js" defer></script>
<script src="/codex-layout.js" defer></script>
<script src="/autolink.js" defer></script>
</body>
</html>`;
}

export function renderStaticLikePage(user: SessionUser | null, page: PageRow): string {
  const nav = page.kind === 'codex' ? 'codex' : page.kind === 'atlas' ? 'atlas' : '';
  let meta: {
    bodyClass?: string;
    mainClass?: string;
    sectionBarHtml?: string;
    tocHtml?: string;
    scripts?: string[];
  } = {};
  try {
    meta = JSON.parse(page.meta_json || '{}');
  } catch {}

  const bodyClass = meta.bodyClass || (page.kind === 'codex' ? 'journal-page lore-page book journal-rise rise-page' : 'journal-page journal-rise rise-page');
  const mainClass = meta.mainClass || (meta.tocHtml ? 'with-toc read' : 'read');
  const scripts = (meta.scripts || ['search.js', 'glow.js', 'peek.js', 'autolink.js', 'journal-rise.js']).filter(
    s => !['img.js', 'rail-toggle.js', 'skip-link.js', 'back-scroll.js'].includes(s)
  );
  const scriptTags = scripts.map(s => `<script src="/${esc(s)}"></script>`).join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(page.title)} - Elorae</title>
<link rel="stylesheet" href="/styles.css">
<link rel="stylesheet" href="/html.css">
<link rel="stylesheet" href="/journal-rise.css">
${page.kind === 'codex' ? '<link rel="stylesheet" href="/codex.css">' : ''}
${page.kind === 'atlas' ? '<link rel="stylesheet" href="/atlas-overview.css">' : ''}
<script src="/img.js"></script>
<script src="/rail-toggle.js"></script>
<style>${ADMIN_EDITOR_CSS}</style>
<link rel="icon" href="/favicon.svg">
</head>
<body class="${esc(bodyClass)}">
${masthead(nav, user)}
${meta.sectionBarHtml || ''}
${meta.tocHtml || ''}
<main class="${esc(mainClass)}">${page.body_html}</main>
<canvas id="friend-glow"></canvas>
${scriptTags}
</body>
</html>`;
}

export function renderSearchPage(
  user: SessionUser | null,
  q: string,
  results: Array<{ entity_type: string; slug: string; title: string; snippet: string }>
): string {
  const items = results
    .map(r => {
      const href =
        r.entity_type === 'article'
          ? `/articles/${r.slug}/`
          : r.entity_type === 'journal'
            ? `/journal/${r.slug.replace(/^main:/, '').replace(/^([^:]+):/, '$1/')}/`
            : `/${r.slug}/`;
      return `<a href="${esc(href)}" style="display:block;padding:18px 0;border-bottom:1px solid rgba(255,255,255,.1)">
        <div style="font:500 10px/1 system-ui,sans-serif;letter-spacing:.2em;text-transform:uppercase;color:#9a9389;margin-bottom:6px">${esc(r.entity_type)}</div>
        <div style="font-size:20px;color:#fff">${esc(r.title)}</div>
        <div style="font-size:14px;color:#9a9389;margin-top:6px">${r.snippet}</div>
      </a>`;
    })
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${q ? esc(`Search: ${q}`) : 'Search'} - Elorae</title>
<link rel="stylesheet" href="/styles.css">
<link rel="stylesheet" href="/html.css">
<style>${ADMIN_EDITOR_CSS}</style>
<link rel="icon" href="/favicon.svg">
</head>
<body class="search-page">
${masthead('search', user)}
<main class="read" style="max-width:740px;margin:48px auto;padding:0 24px">
  <form method="get" action="/search/" style="display:flex;gap:12px;margin-bottom:32px">
    <input name="q" value="${esc(q)}" placeholder="Search Elorae lore, chapters, characters..." style="flex:1;background:#111;border:1px solid rgba(255,255,255,.16);color:#fff;padding:12px 16px;font-size:16px">
    <button type="submit" class="v2-auth-btn" style="border:1px solid rgba(255,255,255,.22)">Search</button>
  </form>
  ${q ? `<div style="font:500 11px/1 system-ui,sans-serif;letter-spacing:.2em;text-transform:uppercase;color:#9a9389;margin-bottom:16px">${results.length} result${results.length === 1 ? '' : 's'}</div>${items || '<p style="color:#9a9389">No matches found.</p>'}` : '<p style="color:#9a9389">Search across all visible articles, journal chapters, Codex, and Atlas.</p>'}
</main>
<canvas id="friend-glow"></canvas>
<script src="/search.js"></script>
<script src="/glow.js"></script>
</body>
</html>`;
}
