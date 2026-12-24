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
.site-copy{position:fixed;right:18px;bottom:10px;z-index:20;pointer-events:none;margin:0;padding:0;border:0;font:400 9.5px/1.4 "Helvetica Neue",Helvetica,Arial,sans-serif;letter-spacing:.18em;text-transform:uppercase;color:rgba(162,154,141,.38);text-shadow:0 1px 6px rgba(0,0,0,.75)}
@media (max-width:800px){.v2-auth-slot > button,.v2-auth-slot > form{display:none!important}.v2-auth-slot{right:12px}.site-copy{position:static;display:block;margin:24px auto 28px;text-align:center;font-size:9px;color:rgba(162,154,141,.42);text-shadow:none}}
`;
const SITE_COPY_HTML = '<footer class="site-copy" data-ee-ui="1">&copy; 2026 Ward</footer>';
const CRITICAL_HEAD_STYLE = '<style>@view-transition{navigation:auto}html,body{background:#070707;color:#f3eee6;color-scheme:dark}</style>';

function renderRichEditorOverlay(opts: {
  mode: 'journal' | 'article';
  id: string;
  title: string;
  subLabel: string;
  subPlaceholder: string;
  visibility: string;
  chronicleVisibility?: string;
  coverMediaKey?: string;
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

  return `<link rel="stylesheet" href="/v2-editor.css?v=6">
<div class="ve-overlay" id="ve-overlay" data-mode="${opts.mode}" data-id="${esc(opts.id)}" data-art="${esc(JSON.stringify(opts.art))}" data-cover="${esc(opts.coverMediaKey || '')}" data-ee-ui>
  <div class="ve-topbar">
    ${toolbar}
    <div class="ve-actions">
      <button type="button" class="ve-btn" id="ve-open-lex">Lexicon</button>
      <button type="button" class="ve-btn" id="ve-open-gal">Gallery</button>
      <select class="ve-vis" id="ve-vis" aria-label="Visibility">
        <option value="public"${opts.visibility === 'public' ? ' selected' : ''}>Public</option>
        <option value="private"${opts.visibility !== 'public' ? ' selected' : ''}>Private</option>
      </select>
      ${opts.mode === 'journal' ? `<select class="ve-vis" id="ve-chron-vis" aria-label="Chronicle Visibility">
        <option value="public"${opts.chronicleVisibility !== 'private' ? ' selected' : ''}>Chronicle: Public</option>
        <option value="private"${opts.chronicleVisibility === 'private' ? ' selected' : ''}>Chronicle: Private</option>
      </select>` : ''}
      <button type="button" class="ve-btn" id="ve-close">Close</button>
      <button type="button" class="ve-btn ve-btn-save" id="ve-save">Save</button>
    </div>
  </div>
  <div class="ve-shell">
    <div class="ve-meta-row">
      <input class="ve-kicker-in" id="ve-sub" value="${esc(opts.subLabel)}" placeholder="${esc(opts.subPlaceholder)}">
    </div>
    <input class="ve-title-in" id="ve-title" value="${esc(opts.title)}" placeholder="Title">
    <div class="ve-sec-label">${opts.mode === 'journal' ? 'Background Art & Captions' : 'Hero Slideshow Art & Captions'}</div>
    <div class="ve-art-box">
      <div class="ve-art-strip" id="ve-art-strip"></div>
      <div class="ve-art-controls">
        <input class="ve-art-cap" id="ve-art-cap" placeholder="Caption for selected artwork...">
        <button type="button" class="ve-tb-btn" id="ve-art-left" title="Move left" aria-label="Move left">&#8592;</button>
        <button type="button" class="ve-tb-btn" id="ve-art-right" title="Move right" aria-label="Move right">&#8594;</button>
        <button type="button" class="ve-tb-btn" id="ve-art-del" title="Remove artwork" aria-label="Remove artwork">&times;</button>
      </div>
    </div>
    ${opts.mode === 'journal' ? `<div class="ve-sec-label">Book Cover Art (Covers View Only)</div>
    <div class="ve-art-box" style="display:flex;align-items:center;gap:14px">
      <div id="ve-cov-prev" style="width:52px;height:78px;border-radius:3px 6px 6px 3px;overflow:hidden;border:1px solid rgba(205,180,138,.28);background:#090909;display:grid;place-items:center;color:#6e6961;font-size:10px;flex:none">${opts.coverMediaKey ? `<img src="/media/${encodeURIComponent(opts.coverMediaKey)}" style="width:100%;height:100%;object-fit:cover" alt="">` : '2:3'}</div>
      <div style="flex:1;min-width:0">
        <div id="ve-cov-name" style="font:400 12.5px/1.4 'Helvetica Neue',sans-serif;color:#c9c2b6;margin-bottom:8px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${opts.coverMediaKey ? esc(opts.coverMediaKey) : 'Using chapter art / blank (no custom cover set)'}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="ve-btn ve-btn-save" id="ve-cov-pick">Pick / Upload Cover</button>
          <button type="button" class="ve-btn" id="ve-cov-clear">Clear</button>
        </div>
      </div>
    </div>` : ''}
    ${sections}
  </div>
</div>
<div class="ve-gal-modal" id="ve-gal-modal" data-ee-ui>
  <div class="ve-gal-box">
    <div class="ve-gal-head">
      <input class="ve-gal-search" id="ve-gal-search" type="search" placeholder="Search Gallery art by filename, caption, or tag...">
      <span class="ve-gal-count" id="ve-gal-count"></span>
      <label class="ve-btn ve-btn-save" style="display:inline-flex;align-items:center;cursor:pointer">
        Upload Art
        <input type="file" id="ve-gal-upload" accept="image/*" hidden>
      </label>
      <button type="button" class="ve-btn" id="ve-gal-close">Close</button>
    </div>
    <div class="ve-gal-body">
      <div class="ve-gal-grid" id="ve-gal-grid"></div>
      <aside class="ve-gal-insp" id="ve-gal-insp">
        <div class="ve-gal-empty" id="ve-gal-empty">Select any artwork to preview, edit its caption &amp; tags, or add it to this page&rsquo;s slideshow.</div>
        <div class="ve-gal-detail" id="ve-gal-detail" hidden>
          <a class="ve-gal-preview-link" id="ve-gal-preview-link" target="_blank" rel="noopener" title="Open full size">
            <img class="ve-gal-preview" id="ve-gal-preview" alt="">
          </a>
          <div class="ve-gal-meta" id="ve-gal-meta"></div>
          <label class="ve-gal-lbl">Filename (.webp)
            <div style="display:flex;gap:6px;margin-top:5px">
              <input class="ve-gal-in" id="ve-gal-fname" type="text" style="margin-top:0;flex:1" placeholder="filename.webp">
              <button type="button" class="ve-btn" id="ve-gal-rename" style="height:auto;padding:0 10px">Rename</button>
            </div>
          </label>
          <label class="ve-gal-lbl">Caption
            <input class="ve-gal-in" id="ve-gal-cap" type="text" placeholder="Artwork caption...">
          </label>
          <label class="ve-gal-lbl">Tags (comma-separated)
            <input class="ve-gal-in" id="ve-gal-tags" type="text" placeholder="mano, glaurfeldt, cressana...">
          </label>
          <div class="ve-gal-priv">
            <div class="ve-gal-priv-head">
              <span class="ve-gal-lbl" style="margin:0">Visibility</span>
              <select class="ve-vis" id="ve-gal-vis" aria-label="Artwork Visibility">
                <option value="public">Public (All Users)</option>
                <option value="private">Private (Per-User)</option>
              </select>
            </div>
            <div class="ve-gal-users" id="ve-gal-users" hidden></div>
          </div>
          <div class="ve-gal-used">
            <span class="ve-gal-lbl" style="margin:0 0 6px">Appears In</span>
            <div class="ve-gal-used-list" id="ve-gal-used-list"></div>
          </div>
          <div class="ve-gal-insp-actions">
            <button type="button" class="ve-btn ve-btn-save" id="ve-gal-add-page">+ Add to Page</button>
            <button type="button" class="ve-btn" id="ve-gal-save-meta">Save Info</button>
            <button type="button" class="ve-btn ve-btn-danger" id="ve-gal-del-art">Delete</button>
          </div>
        </div>
      </aside>
    </div>
  </div>
</div>
<div class="ve-gal-modal" id="ve-lex-modal" data-ee-ui>
  <div class="ve-gal-box ve-lex-box">
    <div class="ve-gal-head">
      <input class="ve-gal-search" id="ve-lex-search" type="search" placeholder="Search Master Lexicon by name, pronunciation, IPA, or note...">
      <span class="ve-gal-count" id="ve-lex-count"></span>
      <button type="button" class="ve-btn ve-btn-save" id="ve-lex-new">+ New</button>
      <a class="ve-btn" id="ve-lex-export" href="/api/admin/lexicon/export" download="elorae-pronunciation-lexicon.json" style="display:inline-flex;align-items:center;text-decoration:none">Export JSON</a>
      <button type="button" class="ve-btn" id="ve-lex-close">Close</button>
    </div>
    <div class="ve-lex-filters" id="ve-lex-filters">
      <button type="button" class="ve-lex-pill on" data-f="all">All</button>
      <button type="button" class="ve-lex-pill" data-f="locked">Locked</button>
      <button type="button" class="ve-lex-pill" data-f="review">Flagged</button>
      <button type="button" class="ve-lex-pill" data-f="renames">Renames</button>
      <button type="button" class="ve-lex-pill" data-f="remove">Removals</button>
    </div>
    <div class="ve-gal-body ve-lex-body">
      <div class="ve-lex-list" id="ve-lex-list"></div>
      <aside class="ve-gal-insp" id="ve-lex-insp">
        <div class="ve-gal-empty" id="ve-lex-empty">Select any entry to edit its canon spelling, pronunciation, IPA, or flag—or click <strong>+ New</strong> to add a new canon term.</div>
        <div class="ve-gal-detail" id="ve-lex-detail" hidden>
          <div class="ve-lex-head-row">
            <span class="ve-gal-meta" id="ve-lex-meta" style="margin:0"></span>
            <a class="ve-gal-used-link" id="ve-lex-art-link" target="_blank" rel="noopener" hidden>Open Article &rarr;</a>
          </div>
          <label class="ve-gal-lbl">Canon Name (renaming syncs sitewide + 301 redirect)
            <input class="ve-gal-in" id="ve-lex-title" type="text" placeholder="Canon title...">
          </label>
          <label class="ve-gal-lbl">TTS Phonetic Respelling
            <input class="ve-gal-in" id="ve-lex-phon" type="text" placeholder="e.g. SUR-shuh">
          </label>
          <label class="ve-gal-lbl">Standard IPA (auto-updates from TTS phonetic on Save &amp; Sync)
            <input class="ve-gal-in" id="ve-lex-ipa" type="text" placeholder="Auto-generated if blank or phonetic changes">
          </label>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <label class="ve-gal-lbl">Status
              <select class="ve-gal-in" id="ve-lex-status">
                <option value="locked">Locked</option>
                <option value="review">Flagged</option>
                <option value="remove">Remove</option>
              </select>
            </label>
            <label class="ve-gal-lbl">Category
              <input class="ve-gal-in" id="ve-lex-cat" type="text" placeholder="locations, heroes...">
            </label>
          </div>
          <label class="ve-gal-lbl">Notes / Spelling Directives
            <textarea class="ve-gal-in" id="ve-lex-note" rows="3" placeholder="Optional notes or canon spelling tweaks..."></textarea>
          </label>
          <label class="ve-lex-chk"><input type="checkbox" id="ve-lex-sync" checked> Sync changes sitewide (Dossier, articles, journals, pages &amp; 301 redirect)</label>
          <div class="ve-gal-insp-actions">
            <button type="button" class="ve-btn ve-btn-save" id="ve-lex-save">Save &amp; Sync</button>
            <button type="button" class="ve-btn ve-btn-danger" id="ve-lex-del">Delete Entry</button>
          </div>
          <div class="ve-lex-bar" id="ve-lex-bar" aria-hidden="true"><span></span></div>
          <div class="ve-lex-status" id="ve-lex-msg" aria-live="polite"></div>
        </div>
      </aside>
    </div>
  </div>
</div>
<div class="ve-toast" id="ve-toast"></div>
<script src="/v2-editor.js?v=8" defer></script>`;
}

function masthead(
  active: 'atlas' | 'codex' | 'index' | 'journal' | 'search' | '',
  user: SessionUser | null,
  editTrigger = false,
  readerControls = false
): string {
  const isAdmin = user?.role === 'admin';
  const aaHtml = readerControls
    ? `<span class="jr-aa-wrap" data-ee-ui><button class="v2-auth-btn jr-aa" id="jr-aa-btn" type="button" aria-label="Reading settings" aria-expanded="false" aria-controls="jr-aa-pop">Aa</button><div class="jr-aa-pop" id="jr-aa-pop" hidden><div class="jr-aa-row"><span class="jr-aa-lbl">Size</span><div class="jr-aa-seg" role="group" aria-label="Font size"><button type="button" data-rf="sm">S</button><button type="button" data-rf="md">M</button><button type="button" data-rf="lg">L</button></div></div><div class="jr-aa-row"><span class="jr-aa-lbl">Surface</span><div class="jr-aa-seg" role="group" aria-label="Reading surface"><button type="button" data-rt="obsidian">Obsidian</button><button type="button" data-rt="dusk">Dusk</button><button type="button" data-rt="parchment">Paper</button></div></div><div class="jr-aa-row"><span class="jr-aa-lbl">Cover</span><div class="jr-aa-seg" role="group" aria-label="Chapter cover style"><button type="button" data-rc="front">Front</button><button type="button" data-rc="plate">Plate</button><button type="button" data-rc="off">Off</button></div></div></div></span>`
    : '';
  const authHtml =
    user && user.role !== 'guest'
      ? `<span class="v2-auth-slot">${aaHtml}${isAdmin && editTrigger ? '<button type="button" class="v2-auth-btn" id="v2-open-edit">Edit</button>' : ''}<form method="post" action="/api/auth/logout" style="margin:0"><button type="submit" class="v2-auth-btn">Log out</button></form></span>`
      : `<span class="v2-auth-slot">${aaHtml}<a class="v2-auth-btn" href="/login/">Enter</a></span>`;

  return `<div class="mast"><header class="topbar"><span class="mark"></span><form action="/search/"><input id="seek" name="q" type="search" placeholder="Search" aria-label="Search"></form><nav class="filters"><a class="${active === 'atlas' ? 'active' : ''}" href="/atlas/">Atlas</a><a class="${active === 'codex' ? 'active' : ''}" href="/codex/lore/">Codex</a><a class="${active === 'index' ? 'active' : ''}" href="/index/ancients/">Index</a><a class="${active === 'journal' ? 'active' : ''}" href="/journal/">Journal</a><a class="" href="https://play.elorae.world/" target="_blank" rel="noreferrer noopener">Play</a></nav>${authHtml}</header></div>`;
}

export function renderLoginPage(errorMsg = ''): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Elorae</title>
${CRITICAL_HEAD_STYLE}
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

  const isChronPrivate = opts.chapter.chronicle_visibility === 'private';
  const showChronicle = opts.user?.role === 'admin' || !isChronPrivate;
  const chronWords = showChronicle
    ? (opts.chapter.chronicle_html || '').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length
    : 0;
  const readMins = chronWords > 150 ? Math.max(1, Math.round(chronWords / 240)) : 0;

  const editorModal =
    opts.user?.role === 'admin'
      ? renderRichEditorOverlay({
          mode: 'journal',
          id: opts.chapter.id,
          title: opts.chapter.title,
          subLabel: opts.chapter.act,
          subPlaceholder: 'Act / Chapter (e.g. Act III, LI)',
          visibility: opts.chapter.visibility,
          chronicleVisibility: opts.chapter.chronicle_visibility || 'public',
          coverMediaKey: opts.chapter.cover_media_key || '',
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
${CRITICAL_HEAD_STYLE}
${preloadHeroTag}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,400..500;1,6..72,400..500&display=swap">
<script>(function(){try{var r=document.documentElement,f=localStorage.getItem('elorae-rf'),t=localStorage.getItem('elorae-rt'),c=localStorage.getItem('elorae-rc');if(f)r.setAttribute('data-rf',f);if(t)r.setAttribute('data-rt',t);if(c)r.setAttribute('data-rc',c);if(location.hash==='#covers')r.classList.add('jr-covers-boot');}catch(e){}})();</script>
<link rel="stylesheet" href="/styles.css">
<link rel="stylesheet" href="/html.css">
<link rel="stylesheet" href="/journal-rise.css?v=25">
${opts.chapter.audio_media_key ? '<link rel="stylesheet" href="/audio-player.css?v=17">' : ''}
<style>.topbar .rail-toggle,aside.toc,#section-bar,html.jr:not(.jr-classic) body.journal-rise main.read > figure,html.jr:not(.jr-classic) body.journal-rise main.read > figure + h6,html.jr:not(.jr-classic) body.journal-rise main.read > figure + h6 + hr,html.jr:not(.jr-classic) body.journal-rise main.read > hr:has(+ figure){display:none!important}body.journal-page main.read > p + p,body.journal-page main.read > figure + p,body.journal-page main.read > hr + p,body.journal-page main.read > h6 + p{margin-top:1.25em}body.journal-page main.read p.dlg{text-indent:1.7em;margin-top:.4em!important;margin-bottom:0!important}body.journal-page main.read p:not(.dlg)+p.dlg,body.journal-page main.read p.dlg+p:not(.dlg){margin-top:1.25em!important}.jr-arrow{opacity:.92;pointer-events:auto;cursor:pointer}.jr-arrow:hover{opacity:1;color:#fff}.jr-arrow.jr-dis{opacity:.25;pointer-events:none;cursor:default}.jr-quote-hit{position:relative;background:rgba(205,180,138,.13);border-left:2px solid rgba(205,180,138,.72);padding:10px 16px!important;margin-left:-18px;border-radius:0 4px 4px 0;color:#fbf6ec;box-shadow:0 0 28px rgba(205,180,138,.12);transition:background 1.2s ease,box-shadow 1.2s ease}${ADMIN_EDITOR_CSS}</style>
<link rel="icon" href="/favicon.svg">
</head>
<body class="journal-page journal-flow journal-rise${opts.user?.role === 'admin' ? ' login-devin' : ''}">
<div class="jr-prog" aria-hidden="true"><span></span></div>
<div class="jr-stage" aria-hidden="true" data-slides="${esc(JSON.stringify(slides))}">
  ${firstSlide ? `<img class="jr-art on" src="${esc(firstSlide.src)}" alt="" fetchpriority="high" decoding="async">` : '<img class="jr-art" alt="" decoding="async">'}
  <img class="jr-art" alt="" decoding="async">
  <div class="jr-vig"></div>
  <div class="jr-veil"></div>
</div>
${masthead('journal', opts.user, true, true)}
<div class="jr-ui jr-topfade"></div>
<nav class="jr-ui jr-nav" aria-label="Journal chapters">
  ${prevArrowHtml}
  <details class="jr-dd">
    <summary aria-label="Choose chapter"><span class="jr-sl">${esc(curFmt.label)}</span></summary>
    <div class="jr-list">${listHtml}</div>
  </details>
  ${nextArrowHtml}
  <button class="jr-covers-btn" id="jr-covers-btn" type="button" data-jkey="${esc(opts.chapter.journal_key)}" data-cur="${esc(opts.chapter.slug)}" title="Chapter Covers" aria-label="Browse chapter covers" aria-expanded="false" aria-controls="jr-covers-modal"><svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="1.5" width="5" height="5" rx="1"/><rect x="9.5" y="1.5" width="5" height="5" rx="1"/><rect x="1.5" y="9.5" width="5" height="5" rx="1"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/></svg></button>
  ${opts.chapter.audio_media_key ? '<span class="jr-nav-aud-slot" id="jr-nav-aud-slot" data-ee-ui></span>' : ''}
</nav>
<div class="jr-covers-modal" id="jr-covers-modal" hidden data-ee-ui>
  <div class="jr-covers-sheet" role="dialog" aria-modal="true" aria-label="Chapter Covers">
    <div class="jr-covers-head">
      <div class="jr-covers-tabs" id="jr-covers-tabs"></div>
      <div class="jr-covers-right">
        <button type="button" class="jr-covers-tab" id="jr-covers-sort" title="Toggle chapter order">Newest &darr;</button>
        <div class="jr-covers-views" id="jr-covers-views" role="group" aria-label="Cover layout">
          <button type="button" class="jr-covers-tab on" data-view="grid">Grid</button>
          <button type="button" class="jr-covers-tab" data-view="shelf">Shelf</button>
        </div>
        <button type="button" class="jr-covers-close" id="jr-covers-close" aria-label="Close chapter covers">&times;</button>
      </div>
    </div>
    <div class="jr-covers-grid" id="jr-covers-grid"></div>
  </div>
</div>
<header class="jr-ui jr-hero${opts.chapter.cover_media_key ? ' has-cover' : ''}">
  ${opts.chapter.cover_media_key ? `<div class="jr-front-art" data-ee-ui><img src="/media/${encodeURIComponent(opts.chapter.cover_media_key)}" alt="${esc(cleanTitle)}"></div>` : ''}
  <div class="jr-hero-copy">
  <div class="jr-kicker">${esc(kicker)}</div>
  <div class="jr-title">${esc(cleanTitle)}</div>
  <div class="jr-sub">${readMins ? `${readMins} min read` : ''}</div>
  ${opts.chapter.summary_html && showChronicle && opts.chapter.chronicle_html
    ? `<div class="jr-cue-row" role="group" aria-label="Jump to section"><button class="jr-cue-btn" type="button" data-jump="sec-summary">Summary</button><button class="jr-cue-btn" type="button" data-jump="sec-full">Full</button></div>`
    : `<button class="jr-cue" type="button"><span>Scroll to read</span><svg viewBox="0 0 20 12" aria-hidden="true"><path d="m2 2 8 8 8-8"/></svg></button>`}
  ${opts.chapter.audio_media_key ? '<div class="jr-aud-inline-slot" id="jr-aud-inline-slot" data-ee-ui></div>' : ''}
  </div>
</header>
<main class="with-toc read${opts.chapter.cover_media_key ? ' has-cover' : ''}">
<h2 class="jr-std-h2">${heading}</h2>
${opts.chapter.cover_media_key ? `<div class="jr-cover-plate" data-ee-ui><img src="/media/${encodeURIComponent(opts.chapter.cover_media_key)}" alt="${esc(cleanTitle)}"></div>` : ''}
${opts.chapter.summary_html ? `<h3 id="sec-summary">Summary</h3>\n${opts.chapter.summary_html}` : ''}
${showChronicle ? `${opts.chapter.summary_html ? `<h3 id="sec-full">Full Chronicle${isChronPrivate ? ' <span style="font-size:.58em;letter-spacing:.12em;text-transform:uppercase;opacity:.55;vertical-align:middle;margin-left:.5em;font-weight:500">Private</span>' : ''}</h3>\n` : ''}${opts.chapter.chronicle_html}` : ''}
</main>
${SITE_COPY_HTML}
${opts.chapter.audio_media_key ? `<div class="jr-aud-dock" id="jr-aud-dock" data-slug="${esc(opts.chapter.slug)}" data-src="/audio/${encodeURIComponent(opts.chapter.audio_media_key)}" data-ee-ui>
  <button type="button" class="jr-aud-pill" id="jr-aud-pill" aria-expanded="false" aria-label="Listen to chapter"><svg viewBox="0 0 12 12" aria-hidden="true"><polygon points="2,1 11,6 2,11"/></svg><span id="jr-aud-pill-lbl">Listen</span></button>
  <div class="jr-aud-bm-pop" id="jr-aud-bm-pop" hidden>
    <div class="jr-aud-bm-head"><span>Bookmarks</span></div>
    <div class="jr-aud-bm-add">
      <input class="jr-aud-bm-in" id="jr-aud-bm-in" type="text" placeholder="Optional note (Enter to save)...">
      <button type="button" class="jr-aud-ic on" id="jr-aud-bm-add">+ Save</button>
    </div>
    <div class="jr-aud-bm-list" id="jr-aud-bm-list"></div>
  </div>
  <div class="jr-aud-row" id="jr-aud-row">
    <button type="button" class="jr-aud-play" id="jr-aud-play" aria-label="Play or pause"><svg viewBox="0 0 12 12" aria-hidden="true"><polygon points="2,1 11,6 2,11"/></svg></button>
    <button type="button" class="jr-aud-ic jr-aud-skip" id="jr-aud-back" title="Back 15s">-15s</button>
    <button type="button" class="jr-aud-ic jr-aud-skip" id="jr-aud-fwd" title="Forward 15s">+15s</button>
    <div class="jr-aud-mid">
      <div class="jr-aud-meta"><span class="jr-aud-title">${esc(cleanTitle)}</span><span class="jr-aud-time" id="jr-aud-time">0:00 / 0:00</span></div>
      <input type="range" class="jr-aud-seek" id="jr-aud-seek" min="0" max="1000" value="0" aria-label="Seek audiobook">
    </div>
    <button type="button" class="jr-aud-ic" id="jr-aud-spd" title="Playback speed">1&times;</button>
    <button type="button" class="jr-aud-ic" id="jr-aud-sync-btn" title="Follow-along text highlight" aria-label="Toggle follow-along text highlight" aria-pressed="false" hidden><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 4h11M2.5 8h7.5M2.5 12h9.5"/><circle cx="12.5" cy="8" r="1.4" fill="currentColor" stroke="none"/></svg></button>
    <button type="button" class="jr-aud-ic" id="jr-aud-bm-btn" title="Bookmarks" aria-label="Bookmarks"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5h8v11.5l-4-2.8-4 2.8z"/></svg></button>
    <button type="button" class="jr-aud-ic" id="jr-aud-close" title="Collapse player" aria-label="Collapse player">&times;</button>
  </div>
</div>` : ''}
<nav class="jr-ui jr-foot" aria-label="Chapter navigation">${footHtml}</nav>
${slides.length > 0 ? `<div class="jr-ui jr-cap" aria-hidden="true">${esc(firstSlide?.caption || '')}</div>` : ''}
${slides.length > 1 ? `<div class="jr-ui jr-capctl" role="group" aria-label="Background art"><button class="jr-cb" type="button" data-dir="-1" aria-label="Previous background">${arrowL}</button><span class="jr-cdots"></span><button class="jr-cb" type="button" data-dir="1" aria-label="Next background">${arrowR}</button></div>` : ''}
${editorModal}
<div class="v2-toast" id="v2-toast"></div>
<canvas id="friend-glow"></canvas>
<script src="/search.js" defer></script>
<script src="/glow.js" defer></script>
<script src="/v2-rise.js?v=21" defer></script>
<script src="/peek.js" defer></script>
<script src="/autolink.js?v=2" defer></script>
<script src="/quote-jump.js?v=1" defer></script>
${opts.chapter.audio_media_key ? '<script src="/audio-player.js?v=15" defer></script>' : ''}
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
${CRITICAL_HEAD_STYLE}
<link rel="stylesheet" href="/styles.css">
<link rel="stylesheet" href="/html.css">
<script src="/img.js"></script>
<script src="/cats-rail-boot.js"></script>
<script src="/rail-toggle.js?v=2"></script>
<style>${ADMIN_EDITOR_CSS}</style>
<link rel="icon" href="/favicon.svg">
</head>
<body class="index-page${user?.role === 'admin' ? ' login-devin' : ''}">
${masthead('index', user)}
<nav id="section-bar"><button type="button" class="sec-toggle" data-sec-for="index-toc" aria-controls="index-toc-panel" aria-expanded="false">Categories</button></nav>
<aside class="toc index-toc" id="index-toc"><nav class="index-toc-panel" id="index-toc-panel" aria-label="Categories"><div class="index-toc-head"><h3>Categories</h3></div>${tocCats}</nav></aside>
<main class="with-toc index-flow">${mainSections}</main>
${SITE_COPY_HTML}
<canvas id="friend-glow"></canvas>
<script src="/search.js"></script>
<script src="/glow.js"></script>
<script src="/rail-sections.js"></script>
<script src="/card-lore.js" defer></script>
<script src="/peek.js" defer></script>
</body>
</html>`;
}

export function renderArticlePage(user: SessionUser | null, article: ArticleRow, sections: IndexSection[] = []): string {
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

  const artTocCats = sections
    .map(sec => {
      const hasGroups = sec.groups.some(g => g.subTitle || g.subId);
      const nestHtml = hasGroups
        ? sec.groups
            .filter(g => g.cards.length > 0)
            .map(
              g =>
                `<div class="toc-group"><a class="toc-sub" href="/index/ancients/#${esc(g.subId)}">${esc(labelForSub(g.subId, g.subTitle))}</a>` +
                g.cards.map(c => `<a class="toc-name${c.slug === article.slug ? ' on' : ''}" href="/articles/${esc(c.slug)}/">${esc(c.title)}</a>`).join('') +
                `</div>`
            )
            .join('')
        : sec.groups
            .flatMap(g => g.cards)
            .map(c => `<a class="toc-name${c.slug === article.slug ? ' on' : ''}" href="/articles/${esc(c.slug)}/">${esc(c.title)}</a>`)
            .join('');
      const hasCards = nestHtml.length > 0;
      const isCurCat = sec.id === article.category;
      const togBtn = hasCards
        ? `<button type="button" class="toc-tog" aria-expanded="${isCurCat ? 'true' : 'false'}" aria-label="${esc(sec.title)}">${chevronSvg}</button>`
        : '';
      return `<div class="toc-cat${isCurCat ? ' open' : ''}"><div class="toc-row"><a class="${isCurCat ? 'on' : ''}" href="/index/ancients/#${esc(sec.id)}">${esc(sec.title)}</a>${togBtn}</div>${hasCards ? `<div class="toc-nest">${nestHtml}</div>` : ''}</div>`;
    })
    .join('');

  const artIndexAside = sections.length
    ? `<aside class="art-index" id="art-index"><button type="button" class="art-index-cue" aria-controls="art-index-panel" aria-expanded="false" aria-label="Index categories">${chevronSvg}</button><nav class="art-index-panel" id="art-index-panel" aria-label="Index categories"><h3>Categories</h3>${artTocCats}</nav></aside>`
    : '';
  let multiArts: { key: string; alt: string }[] = [];
  if (article.hero_arts_json) {
    try {
      const parsed = JSON.parse(article.hero_arts_json);
      if (Array.isArray(parsed)) multiArts = parsed.filter(a => a && a.key);
    } catch {}
  }
  const hasArt = Boolean(article.hero_media_key || multiArts.length);
  const firstKey = article.hero_media_key || multiArts[0]?.key || '';
  const firstAlt = article.hero_alt || multiArts[0]?.alt || article.title;
  const heroImg = hasArt
    ? `<img src="/media/${encodeURIComponent(firstKey)}" alt="${esc(firstAlt)}" fetchpriority="high" decoding="async">`
    : '';
  const hasSwap = multiArts.length > 1;
  const swapHtml = hasSwap
    ? `<div class="art-swap" role="group" aria-label="Arts"><div class="art-swap-thumbs">${multiArts
        .map((a, i) => {
          const url = `/media/${encodeURIComponent(a.key)}`;
          const alt = a.alt || article.title;
          return `<button type="button" class="${i === 0 ? 'on' : ''}" aria-pressed="${i === 0 ? 'true' : 'false'}" aria-label="${esc(alt)}" data-src="${url}" data-alt="${esc(alt)}"><img src="${url}" alt="" loading="lazy" decoding="async"></button>`;
        })
        .join('')}</div><div class="art-swap-nav"><button type="button" class="art-prev" aria-label="Previous art"><svg viewBox="0 0 8 14" aria-hidden="true"><polyline points="7,1 1,7 7,13" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg></button><button type="button" class="art-next" aria-label="Next art"><svg viewBox="0 0 8 14" aria-hidden="true"><polyline points="1,1 7,7 1,13" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg></button></div></div>`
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
          art: hasSwap
            ? multiArts.map(a => ({ src: `/media/${encodeURIComponent(a.key)}`, caption: a.alt || '' }))
            : firstKey
              ? [{ src: `/media/${encodeURIComponent(firstKey)}`, caption: firstAlt }]
              : [],
          fields: [{ label: 'Article Body', html: article.body_html, large: true }]
        })
      : '';

  return `<!doctype html>
<html lang="en" class="cx-on">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(article.title)} - Elorae</title>
${CRITICAL_HEAD_STYLE}
${hasArt ? `<link rel="preload" as="image" href="/media/${encodeURIComponent(firstKey)}" fetchpriority="high">` : ''}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,400..500;1,6..72,400..500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/styles.css">
<link rel="stylesheet" href="/html.css">
<link rel="stylesheet" href="/article-rise.css?v=2">
<link rel="stylesheet" href="/codex-layout.css?v=7">
<script src="/img.js"></script>
<script src="/cats-rail-boot.js"></script>
<script src="/article-rise.js"></script>
<script src="/rail-toggle.js?v=2"></script>
<style>${ADMIN_EDITOR_CSS}</style>
<link rel="icon" href="/favicon.svg">
</head>
<body class="article art-codex${user?.role === 'admin' ? ' login-devin' : ''}">
${masthead('index', user, true)}
${artIndexAside}
<a class="art-back" href="/index/ancients/#${esc(article.category)}">Index</a>
<section class="art-hero${hasArt ? (hasSwap ? ' has-swap' : '') : ' no-art'}">${heroImg}<div class="art-title"><h1>${esc(article.title)}</h1><p class="art-epithet">${esc(article.epithet)}</p></div>${swapHtml}</section>
<main class="art-body"><header class="art-sheet-head" data-ee-ui="1"><p class="art-sheet-name">${esc(article.title)}</p>${article.epithet ? `<p class="art-sheet-ep">${esc(article.epithet)}</p>` : ''}</header>${article.body_html}</main>
${SITE_COPY_HTML}
${editorModal}
<div class="v2-toast" id="v2-toast"></div>
<canvas id="friend-glow"></canvas>
${hasSwap ? '<script src="/art-swap.js" defer></script>\n' : ''}<script src="/search.js"></script>
<script src="/glow.js"></script>
<script src="/peek.js" defer></script>
<script src="/art-fit.js" defer></script>
<script src="/codex-layout.js?v=4" defer></script>
<script src="/art-index.js" defer></script>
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
<html lang="en"${bodyClass.includes('journal-rise') ? ' class="jr jr-done"' : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(page.title)} - Elorae</title>
${CRITICAL_HEAD_STYLE}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,400..500;1,6..72,400..500&display=swap">
<script>(function(){try{var r=document.documentElement,f=localStorage.getItem('elorae-rf'),t=localStorage.getItem('elorae-rt'),c=localStorage.getItem('elorae-rc');if(f)r.setAttribute('data-rf',f);if(t)r.setAttribute('data-rt',t);if(c)r.setAttribute('data-rc',c);if(location.hash==='#covers')r.classList.add('jr-covers-boot');}catch(e){}})();</script>
<link rel="stylesheet" href="/styles.css">
<link rel="stylesheet" href="/html.css">
<link rel="stylesheet" href="/journal-rise.css?v=25">
${opts.chapter.audio_media_key ? '<link rel="stylesheet" href="/audio-player.css?v=17">' : ''}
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
${SITE_COPY_HTML}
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
${CRITICAL_HEAD_STYLE}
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
${SITE_COPY_HTML}
<canvas id="friend-glow"></canvas>
<script src="/search.js"></script>
<script src="/glow.js"></script>
</body>
</html>`;
}
