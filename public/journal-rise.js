/* Journal "Rise" (jr1, Dec 8 2026; jr9: hero kicker "III - XLIX"; jr10: the only journal view, edited in place). See journal-rise.css for the look.
   - Chapters are the main.read > h1/h2 headings reading "Act <roman>, Chapter <roman>"; each runs
     to the next one. Slug = the heading's id, else "<act>-<chapter>" (iii-xlix), so /journal/#iii-xlix
     and the per-chapter pages (/journal/iii-xlvii/ -> /journal/#iii-xlvii) open that chapter.
   - Session art = the chapter's first picture (a figure with an img, or a paragraph holding only an
     img with its .ee-caption line after it). Later pictures become full-screen windows.
     A chapter with no picture opens on a dark backdrop with its title.
   - One chapter is shown at a time by a generated <style id="jr-dyn"> (nth-child ranges). The
     journal text itself is never touched: no classes, ids, wrappers or moved nodes. All built UI
     lives outside main.read and carries data-ee-ui.
   - jr10 (D, Dec 8 2026): journals have no classic view any more. Edit mode stays in Rise: the text is edited where
     it is read (chapter heading, paragraphs), the background caption is edited in place, and the chapter's
     backgrounds (the pictures in its text, in order) are managed from the art button next to the chapter pill:
     preview, add from the Gallery, reorder, remove, and the cycle interval (a class jr-cycle-N on the chapter
     heading; none = 10s, 0 = off).
   - jr11 (D, Dec 8 2026): Codex and Atlas region pages (rise-page) are edited in their Rise view too (no classic edit page
     any more): the whole page stays one entry, its pictures are the backgrounds (art button beside the Codex section pill;
     on Atlas, where there is no pill, the art button sits alone in its place), the cycle class goes on the page's first
     picture, and a Codex section heading being edited shows in the pill as you type.
   - jr12 (D, Dec 9 2026): the Atlas Overview (body.atlas-overview, atlas/index.html) is a Rise page too. Its interactive map
     (figure > img.atlas-map, with atlas-hotspots.js) is the opening background AND stays in the text column: a picture marked
     keep (artOf) is a background but is not taken out of the flow, and the art panel will not remove it. */
(function () {
  "use strict";
  var root = document.documentElement;
  var main = document.querySelector("body.journal-rise main.read");
  function done() { root.classList.add("jr-done"); }
  if (!main) { done(); return; }
  /* journal-rise.css keeps the column's blocks out of layout until the chapter is chosen; show them after 3s if anything below throws */
  setTimeout(done, 3000);
  /* A chapter heading reads "Act III, Chapter XLIX" and may carry a subtitle: after a comma/colon/dash on the same line,
     or on its own line (<br> or a block such as <b>) as in "Act III, XLIX<br><b>Nathalor in Darkness</b>". The word
     "Chapter" is optional. headText() turns <br> and block edges into line breaks so lines never run together. */
  var RE = /^\s*Act\s+([IVXLCDM]+|0)(?:\s*[,.:\u2013\u2014-]\s*|\s+)(?:Chapter\s+)?([IVXLCDM]+)\b(?:\s*[,:\u00b7\u2013\u2014-]\s*|\s+)?(.*?)\s*$/i;
  function headText(n) {
    var c = n.cloneNode(true);
    Array.prototype.forEach.call(c.querySelectorAll("br"), function (b) { b.replaceWith("\n"); });
    Array.prototype.forEach.call(c.querySelectorAll("p,div,li,h1,h2,h3,h4,h5,h6,blockquote"), function (b) { b.insertAdjacentText("beforebegin", "\n"); b.insertAdjacentText("afterend", "\n"); });
    return c.textContent;
  }
  function parseHead(n) {
    var lines = headText(n).split(/\n+/).map(function (x) { return x.replace(/\s+/g, " ").trim(); }).filter(Boolean);
    if (!lines.length) return null;
    var m = RE.exec(lines[0].replace(/^\s*Prologue\b/i, "Act 0")); /* jr14: "Prologue, I" = act 0 (kicker/dropdown say Prologue, slug prologue-i) */
    if (!m) return null;
    var sub = (m[3] || "").trim(), rest = lines.slice(1).join(" \u00b7 ");
    return { act: m[1], num: m[2], sub: sub && rest ? sub + " \u00b7 " + rest : sub || rest };
  }
  var RP = document.body.classList.contains("rise-page"); /* Codex / Atlas article pages: one entry, no chapters (jr3) */
  var GW = document.body.classList.contains("gw-page"); /* private journals (Galand, Vaerek, Telorin, Ghostly Wanderer) */
  /* Codex pages (jr5): the left Contents rail becomes the same control as the Journal's chapter pill, with its arrows
     stepping through the page's sections. secs = the rail's entries that point at a heading in the page. */
  var TD = false, secs = [], secCur = -2, tocJump = "";
  var headAt = new WeakMap(); /* jr11: a Codex section heading's words when edit mode started */
  function hText(h) { return h.textContent.replace(/\s+/g, " ").trim(); }
  function tocName() {
    var h = document.querySelector("aside.toc .toc-list > h3");
    return (h && h.textContent.trim()) || document.title.replace(/\s+-\s+Elorae\s*$/i, "");
  }
  function readToc() {
    secs = []; TD = false;
    var t = RP ? document.querySelector("aside.toc") : null;
    if (!t) return;
    Array.prototype.forEach.call(t.querySelectorAll(".toc-list a[href^='#']"), function (a) {
      var id = a.getAttribute("href").slice(1); try { id = decodeURIComponent(id); } catch (e) {}
      var h = document.getElementById(id);
      if (!h || !main.contains(h)) return;
      var label = a.textContent.replace(/\s+/g, " ").trim();
      /* jr11: in edit mode a section heading that has been typed in shows its new words in the pill */
      if (editing() && headAt.has(h) && headAt.get(h) !== hText(h)) label = hText(h);
      secs.push({ id: id, label: label, el: h, href: "#" + a.getAttribute("href").slice(1) });
    });
    TD = secs.length > 0;
  }
  var RV = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  function roman(s) {
    var n = 0; s = s.toUpperCase(); if (s === "0") return 0;
    for (var i = 0; i < s.length; i++) { var v = RV[s[i]], w = RV[s[i + 1]] || 0; n += v < w ? -v : v; }
    return n;
  }
  function editing() { return root.classList.contains("ee-editing"); }
  /* jr11: no page type leaves the Rise view in edit mode any more (Codex / Atlas used to show their classic page) */
  function off() { return false; }
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function el(tag, cls, html) { var n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; n.setAttribute("data-ee-ui", "1"); return n; }
  var ARROW_L = '<svg viewBox="0 0 12 20" aria-hidden="true"><path d="M10 2 2 10l8 8"/></svg>';
  var ARROW_R = '<svg viewBox="0 0 12 20" aria-hidden="true"><path d="m2 2 8 8-8 8"/></svg>';

  /* ---------- cv1: private chapters (Devin, Dec 19 2026) ----------
     edit/visibility.json "journalChapters" = { "<journal page>": [slugs private to Devin] }. A chapter not listed is public.
     Everyone but Devin never gets a private chapter: not in the dropdown, the arrows, the foot links or the Chapters rail,
     and not by #slug (the newest public chapter opens instead). Until the list is known the column stays unshown (lp1), so a
     private chapter never flashes. Devin sees every chapter, with a lock on the private ones, and a lock / eye button beside
     the chapter pill flips the chapter on screen; the change is committed to edit/visibility.json through edit/core.js. */
  var CV_DEVIN = (function () {
    try { var m = document.cookie.match(/(?:^|;\s*)elorae-(?:login|seal)=([a-z]+)/); if (m) return m[1] === "devin"; } catch (e) {}
    try { return (localStorage.getItem("elorae-login") || localStorage.getItem("elorae-seal") || "") === "devin"; } catch (e) { return false; }
  })();
  function cvPage() {
    var p = decodeURIComponent(location.pathname).replace(/^\//, "");
    if (p === "" || /\/$/.test(p)) p += "index.html";
    else if (!/\.html$/i.test(p)) p += "/index.html";
    return p.replace(/\/index\.html$/, ".html").replace(/\.html$/, "/index.html");
  }
  var CV_LOCK = '<svg class="jr-cv-i" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/></svg>';
  var CV_EYE = '<svg class="jr-cv-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/></svg>';
  var cvKey = cvPage(), cvPriv = null, cvFail = false, cvWait = !CV_DEVIN && !RP;
  if (cvWait) root.classList.add("jr-cv-wait");
  function cvList(man) { var l = man && man.journalChapters && man.journalChapters[cvKey]; return Array.isArray(l) ? l : []; }
  function cvHidden(ch) { return !CV_DEVIN && !!ch && !ch.page && (cvFail || (!!cvPriv && cvPriv.indexOf(ch.slug) >= 0)); }
  function cvIsPriv(ch) { return !!ch && !!cvPriv && cvPriv.indexOf(ch.slug) >= 0; }
  /* the chapter to show for a wanted slug: itself when visible, else the newest visible one */
  function cvPick(slug) {
    var ch = slug && bySlug[slug];
    if (ch && !cvHidden(ch)) return ch;
    for (var i = 0; i < chapters.length; i++) if (!cvHidden(chapters[i])) return chapters[i];
    return null;
  }
  function cvRail() {
    Array.prototype.forEach.call(document.querySelectorAll("aside.toc .toc-list a[href^='#'], #section-bar a[href^='#']"), function (a) {
      var sl = a.getAttribute("href").slice(1);
      a.classList.toggle("jr-cv-hide", !CV_DEVIN && (cvFail || (!!cvPriv && cvPriv.indexOf(sl) >= 0)));
    });
  }
  var chapters = [], bySlug = {}, cur = null;
  function artOf(n) {
    var im, cap = "", capEl = null;
    if (n.tagName === "FIGURE") {
      im = n.querySelector("img"); if (!im) return null;
      var fc = n.querySelector("figcaption"); cap = fc ? fc.textContent.trim() : "";
    } else if (n.tagName === "P") {
      if (n.children.length !== 1 || n.children[0].tagName !== "IMG" || n.textContent.trim()) return null;
      im = n.children[0];
      var nx = n.nextElementSibling;
      if (nx && nx.classList.contains("ee-caption")) { capEl = nx; cap = nx.textContent.trim(); }
    } else return null;
    if (!capEl && n.tagName === "FIGURE" && GW) { var h6 = n.nextElementSibling; if (h6 && h6.tagName === "H6") { capEl = h6; cap = cap || h6.textContent.trim(); } } /* Ghostly Wanderer captions are an h6 after the figure */
    return { el: n, img: im, cap: cap, capEl: capEl, keep: n.tagName === "FIGURE" && im.classList.contains("atlas-map") }; /* jr12: the Overview's interactive map stays in the text */
  }
  /* the Ghostly Wanderer's tabs (section bar links; ghostly-swap.js swaps them in place) */
  function tabs() {
    var bar = document.getElementById("section-bar");
    return bar && bar.classList.contains("gw-tabs") ? Array.prototype.map.call(bar.querySelectorAll("a[href]"), function (a) { return { href: a.getAttribute("href"), label: a.textContent.trim(), on: a.classList.contains("active") }; }) : [];
  }
  function seriesName() {
    if (RP) { var m = /^\/(codex|atlas)\//.exec(location.pathname); return m ? m[1].charAt(0).toUpperCase() + m[1].slice(1) : ""; }
    var bar = document.getElementById("section-bar"); return bar && bar.classList.contains("gw-tabs") ? (bar.getAttribute("aria-label") || "") : ""; }
  function pageTitle() {
    if (RP && document.body.classList.contains("atlas-overview")) return "Overview"; /* jr12: named like its tab in the Atlas row */
    if (RP) return document.title.replace(/\s+-\s+Elorae\s*$/i, "");
    var t = tabs().filter(function (x) { return x.on; })[0];
    if (t) return t.label;
    var st = main.querySelector(":scope > p.ee-al-center strong");
    return (st && st.textContent.trim()) || document.title.replace(/\s+-\s+Elorae\s*$/i, "");
  }
  /* pv1 (D Dec 14 2026: clicking into a line to type froze the page): in edit mode only the chapter on screen stays in
     the column. The blocks before and after it wait in two fragments, so the browser's caret, selection and line moves
     never walk the thousands of hidden blocks of the other chapters. Positions (cur.start, a.idx...) still count the
     whole column. The editor asks for the whole column back before it saves, cancels or leaves edit mode
     (EloraeEditor.setPageHolder); the nodes go back exactly as they were. */
  var parked = null; /* { before, after }: DocumentFragments */
  /* Chapter identities held for the current edit session. Each record is the heading node plus the nodes beside it. */
  var editIds = null;
  function keptHead(n) {
    if (!editIds) return null;
    for (var i = 0; i < editIds.length; i++) {
      var k = editIds[i];
      if (k.used) continue;
      if (k.head === n || (k.after && n.nextSibling === k.after) || (k.before && n.previousSibling === k.before)) {
        k.used = true;
        k.head = n;
        return { act: k.act, num: k.num, sub: k.sub, slug: k.slug };
      }
    }
    return null;
  }
  function idHead(n) {
    var id = String(n.id || "").toLowerCase().replace(/-b$/, "");
    var p = /^(prologue|[ivxlcdm]+)-([ivxlcdm]+)$/.exec(id);
    if (!p) return null;
    var text = headText(n).replace(/\s+/g, " ").trim();
    return { act: p[1] === "prologue" ? "0" : p[1], num: p[2], sub: text, slug: n.id };
  }
  /* Before the editor reads the column to save, a chapter heading whose text no longer names the chapter
     gets that chapter's slug as its id, so the saved page still lists the chapter after edit mode ends. */
  function pinHeads() {
    if (!editIds) return;
    editIds.forEach(function (k) { k.used = false; });
    var kids = blocks();
    for (var i = 0; i < kids.length; i++) {
      var n = kids[i];
      if (!/^H[12]$/.test(n.tagName) || parseHead(n)) continue;
      var m = keptHead(n);
      if (m && !n.id) n.id = m.slug;
    }
  }
  function rememberHeads() {
    editIds = chapters.filter(function (c) { return c.head; }).map(function (c) {
      return { head: c.head, before: c.head.previousSibling, after: c.head.nextSibling, act: c.act, num: c.num, sub: c.sub, slug: c.slug };
    });
  }
  function refreshHeads() {
    if (!editIds) return;
    editIds.forEach(function (k) { k.used = false; });
    chapters.forEach(function (c) {
      if (!c.head) return;
      for (var i = 0; i < editIds.length; i++) {
        var k = editIds[i];
        if (k.slug === c.slug) { k.head = c.head; k.before = c.head.previousSibling; k.after = c.head.nextSibling; k.sub = c.sub; return; }
      }
    });
  }
  function base() { return parked ? parked.before.children.length : 0; }
  function blocks() {
    var s = Array.prototype.slice;
    return parked ? s.call(parked.before.children).concat(s.call(main.children), s.call(parked.after.children)) : main.children;
  }
  function posOf(n) { return base() + Array.prototype.indexOf.call(main.children, n) + 1; }
  function release() {
    if (!parked) return;
    /* a caret left in the column would make the browser walk all the blocks coming back */
    var sel = getSelection(); if (sel.rangeCount && main.contains(sel.anchorNode)) sel.removeAllRanges();
    main.insertBefore(parked.before, main.firstChild);
    main.appendChild(parked.after);
    parked = null;
    mo.takeRecords();
    renderCss();
  }
  function hold() {
    var b = blocks(), first = b[cur.start - 1], last = b[cur.end - 1];
    if (!first || !last || (parked && first.parentNode === main && last.parentNode === main)) return;
    release();
    var r = document.createRange();
    r.setStart(main, 0); r.setEndBefore(first);
    var before = r.extractContents();
    r.setStartAfter(last); r.setEnd(main, main.childNodes.length);
    parked = { before: before, after: r.extractContents() };
    mo.takeRecords();
  }
  var holding = false; /* set on entering edit mode, when the editor can ask for the column back */

  function scan() {
    var kids = blocks(), list = [], c = null, seen = {};
    if (editIds) editIds.forEach(function (k) { k.used = false; });
    for (var i = 0; i < kids.length; i++) {
      var n = kids[i], m = !RP && /^H[12]$/.test(n.tagName) ? parseHead(n) : null;
      /* Edit mode: a chapter heading keeps the identity it had when edit mode began, even if its text is cleared
         or rewritten so it no longer reads "Prologue, IV" / "Act III, L". The browser may replace the heading node,
         so the match is the heading itself or the blocks that sat on either side of it. */
      if (!m && !RP && /^H[12]$/.test(n.tagName)) m = idHead(n);
      if (!m && editIds && /^H[12]$/.test(n.tagName)) m = keptHead(n);
      if (m) {
        var slug = m.slug || n.id || ((m.act === "0" ? "prologue" : m.act) + "-" + m.num).toLowerCase();
        while (seen[slug]) slug += "-b";
        seen[slug] = 1;
        c = { head: n, idx: i + 1, start: i + 1, end: i + 1, slug: slug, act: m.act.toUpperCase(), num: m.num.toUpperCase(), sub: m.sub,
              key: roman(m.act) * 10000 + roman(m.num), arts: [], order: list.length };
        list.push(c);
      } else if (c) {
        c.end = i + 1;
        var a = artOf(n);
        if (a) { a.idx = i + 1; a.capIdx = a.capEl ? i + 2 : 0; c.arts.push(a); }
      }
    }
    if (!list.length && kids.length) {
      /* a page without "Act, Chapter" headings (the Ghostly Wanderer tabs): the whole page is one entry */
      c = { head: null, idx: 0, start: 1, end: kids.length, slug: "page", act: "", num: "", sub: "", key: 0, arts: [], order: 0, page: true };
      for (var j = 0; j < kids.length; j++) { var a2 = artOf(kids[j]); if (a2) { a2.idx = j + 1; a2.capIdx = a2.capEl ? j + 2 : 0; c.arts.push(a2); } }
      list.push(c);
    }
    /* Newest first (the dropdown order), whatever order the page is in. */
    list.sort(function (a, b) { return b.key - a.key || a.order - b.order; });
    chapters = list; bySlug = {};
    list.forEach(function (ch, i) { ch.pos = i; ch.label = ch.page ? pageTitle() : (ch.act === "0" ? "Prologue " : ch.act + ". ") + ch.num + (ch.sub ? " \u00b7 " + ch.sub : ""); bySlug[ch.slug] = ch; });
  }

  /* ---------- the built UI (outside main.read, data-ee-ui) ---------- */
  var dyn = document.createElement("style"); dyn.id = "jr-dyn"; document.head.appendChild(dyn);
  var stage = el("div", "jr-ui jr-stage");
  var arts = [el("img", "jr-art"), el("img", "jr-art")];
  arts.forEach(function (im) { im.alt = ""; im.setAttribute("aria-hidden", "true"); im.decoding = "async"; stage.appendChild(im); });
  var vig = el("div", "jr-vig"), veil = el("div", "jr-veil");
  stage.appendChild(vig); stage.appendChild(veil);
  var topfade = el("div", "jr-ui jr-topfade");
  var nav = el("nav", "jr-ui jr-nav"); nav.setAttribute("aria-label", "Journal chapters");
  var prevA = el("a", "jr-arrow jr-prev", ARROW_L), nextA = el("a", "jr-arrow jr-next", ARROW_R);
  prevA.rel = "prev"; nextA.rel = "next";
  var dd = el("details", "jr-dd"), sum = el("summary", ""), list = el("div", "jr-list");
  sum.setAttribute("aria-label", "Choose chapter");
  dd.appendChild(sum); dd.appendChild(list);
  nav.appendChild(prevA); nav.appendChild(dd); nav.appendChild(nextA);
  var hero = el("header", "jr-ui jr-hero");
  var kicker = el("div", "jr-kicker"), title = el("div", "jr-title"), sub = el("div", "jr-sub"), cue = el("button", "jr-cue", "<span>Scroll to read</span>" + '<svg viewBox="0 0 20 12" aria-hidden="true"><path d="m2 2 8 8 8-8"/></svg>');
  cue.type = "button";
  hero.appendChild(kicker); hero.appendChild(title); hero.appendChild(sub); hero.appendChild(cue);
  var cap = el("div", "jr-ui jr-cap"); cap.setAttribute("aria-hidden", "true");
  /* jr7: the small background control that pops up beside the caption (hover, or a tap on touch): previous / next / pick */
  var capUI = el("div", "jr-ui jr-capctl jr-capoff"); capUI.setAttribute("role", "group"); capUI.setAttribute("aria-label", "Background art");
  var cPrev = el("button", "jr-cb", ARROW_L), cDots = el("span", "jr-cdots"), cNext = el("button", "jr-cb", ARROW_R);
  cPrev.type = "button"; cNext.type = "button";
  cPrev.setAttribute("aria-label", "Previous background"); cNext.setAttribute("aria-label", "Next background");
  capUI.appendChild(cPrev); capUI.appendChild(cDots); capUI.appendChild(cNext);
  var foot = el("nav", "jr-ui jr-foot"); foot.setAttribute("aria-label", "Chapter navigation");
  var body = document.body;
  body.insertBefore(stage, body.firstChild);
  var mast = document.querySelector(".mast");
  /* fixed pieces + the opening, right before the column (aside.toc and #section-bar are hidden while Rise is on) */
  [topfade, nav, hero].forEach(function (n) { main.parentNode.insertBefore(n, main); });
  body.appendChild(cap); body.appendChild(capUI);
  main.parentNode.insertBefore(foot, main.nextSibling);

  /* Codex / Atlas section pill (jr8): a section heading reached from the pill arrows, the dropdown list or a #section
     link lands 24px below the pill's bottom edge instead of behind it. Read by --jr-sec-top in journal-rise.css. */
  var SEC_GAP = 24;
  /* write a custom property only when it changes: one on <html> restyles every block of the page */
  function setVar(n, k, v) { if (n.style.getPropertyValue(k) !== v) n.style.setProperty(k, v); }
  function setSecTop() {
    if (!TD || getComputedStyle(nav).display === "none") { if (root.style.getPropertyValue("--jr-sec-top")) root.style.removeProperty("--jr-sec-top"); return; }
    setVar(root, "--jr-sec-top", Math.round(nav.getBoundingClientRect().bottom + SEC_GAP) + "px");
  }
  function setMast() {
    var b = mast ? Math.max(0, Math.round(mast.getBoundingClientRect().bottom)) : 0;
    if (RP) { /* the Codex / Atlas chrome: nav, the section row, and on phones the Contents row */
      var sb = document.getElementById("section-bar"), tc = document.querySelector("aside.toc");
      [sb, phoneMQ.matches ? tc : null].forEach(function (n) { if (n && getComputedStyle(n).display !== "none") b = Math.max(b, Math.round(n.getBoundingClientRect().bottom)); });
      /* jr11, edit mode: on a phone the Atlas region row wraps past its own box; the art button goes under its last line */
      if (editing() && sb && getComputedStyle(sb).display !== "none") Array.prototype.forEach.call(sb.querySelectorAll("a"), function (x) { var q = x.getBoundingClientRect(); if (q.height) b = Math.max(b, Math.round(q.bottom)); });
      b = Math.min(b, 260);
    }
    setVar(root, "--jr-mast", b + "px");
    setSecTop();
  }

  /* ---------- art layers ---------- */
  var BG = { sizes: "(max-aspect-ratio: 7/3) 234vh, 100vw", min: 640, max: 2560, fallback: 1920 };
  var front = 0, want = null;
  function srcOf(a) {
    var im = a.img, s = im.getAttribute("data-eimg-orig") || im.getAttribute("src") || "";
    /* jr13: a picture just uploaded (blob:) is shown from that copy until the page reloads; asking for its /assets/ path
       before the deploy is live gets a 404 that Cloudflare and the browser keep for hours (broken thumbnails, black background) */
    if (/^blob:/i.test(im.getAttribute("src") || "")) return im.getAttribute("src");
    if (im.getAttribute("data-ee-raw") || im.getAttribute("data-eimg-fell")) return im.currentSrc || im.src;
    return window.eloraeImg ? window.eloraeImg.orig(s) : s;
  }
  /* jr13: the original /assets/ file with a one-off query, so a 404 cached while a deploy was pending can't stick */
  function bust(src) {
    var o = window.eloraeImg ? window.eloraeImg.orig(src || "") : src || "";
    if (!/^\/assets\/[^?#]+$/.test(o) && !/^https?:\/\/(www\.)?elorae\.world\/assets\/[^?#]+$/.test(o)) return "";
    return o + "?r=" + Date.now().toString(36);
  }
  function showArt(a, fast) {
    var src = a ? srcOf(a) : "";
    stage.classList.toggle("jr-fast", !!fast); /* a new chapter's art fades in quickly; the 10s slideshow keeps the slow fade */
    stage.classList.toggle("jr-noart", !src); root.classList.toggle("jr-noart", !src);
    if (src === want) return;
    want = src;
    if (!src) { arts.forEach(function (im) { im.classList.remove("on"); }); return; }
    var next = arts[1 - front];
    if (arts[front].getAttribute("data-jr-src") === src) { arts[front].classList.add("on"); next.classList.remove("on"); return; }
    var shown = false;
    function show() {
      if (shown || want !== src) return;
      shown = true; next.onload = next.onerror = null;
      next.classList.add("on"); arts[front].classList.remove("on"); front = 1 - front;
    }
    next.onload = show;
    next.onerror = function () {
      /* resized or /assets/ copy not live yet: use what the page itself shows, then once past a cached 404 (jr13) */
      var alt = a.img.currentSrc || a.img.src;
      next.removeAttribute("srcset"); next.removeAttribute("sizes");
      if (alt && next.src !== alt && !next.getAttribute("data-jr-alt")) { next.setAttribute("data-jr-alt", "1"); next.src = alt; return; }
      var fresh = bust(src);
      if (fresh && !next.getAttribute("data-jr-bust")) { next.setAttribute("data-jr-bust", "1"); next.src = fresh; return; }
      next.onerror = null; show();
    };
    next.removeAttribute("data-jr-alt"); next.removeAttribute("data-jr-bust");
    next.setAttribute("data-jr-src", src);
    if (window.eloraeImg && /^\/|^https?:\/\/(www\.)?elorae\.world\//.test(src)) window.eloraeImg.set(next, src, BG);
    else { next.removeAttribute("srcset"); next.removeAttribute("sizes"); next.src = src; }
    if (next.complete && next.naturalWidth && next.getAttribute("data-jr-src") === src) show();
  }

  /* ---------- rendering a chapter ---------- */
  var P = "html.jr:not(.jr-classic) body.journal-rise main.read > ";
  function render(keep, ed) {
    if (!cur) { dyn.textContent = ""; return; }
    if (holding) hold();
    renderCss();
    renderHead(keep, ed);
  }
  /* ep1: the one-chapter view's generated CSS (which children show, edge <br>s, empty paragraphs) */
  function renderCss() {
    if (!cur) { dyn.textContent = ""; return; }
    var o = base();
    function nth(i) { return P + ":nth-child(" + (i - o) + ")"; }
    var css = P + ":not(:nth-child(n+" + (cur.start - o) + "):nth-child(-n+" + (cur.end - o) + ")){display:none!important}";
    if (cur.idx) css += nth(cur.idx) + "{text-align:center!important;font-size:calc(22px * var(--fs,1.5094))!important;font-style:normal!important;text-align:center;margin-top:0!important;margin-bottom:26px!important;" +
      "padding:0 0 16px!important;border-top:0!important;border-bottom:1px solid rgba(243,238,230,.18)!important;text-shadow:0 1px 14px rgba(0,0,0,.9)}";
    /* Every picture (and its caption line) leaves the text flow: the art is the background slideshow. */
    var hide = [];
    cur.arts.forEach(function (a) { if (a.keep) return; hide.push(nth(a.idx)); if (a.capIdx) hide.push(nth(a.capIdx)); });
    if (hide.length) css += hide.join(",") + "{display:none!important}";
    /* No blank lines at the edges of a paragraph (a trailing/leading <br> where a picture used to sit), no empty paragraphs.
       Done per paragraph by position, so a <br> in the middle of a paragraph is never touched. */
    var kids = blocks(), edge = [], empty = [], artAt = {};
    cur.arts.forEach(function (a) { if (a.keep) return; artAt[a.idx] = 1; if (a.capIdx) artAt[a.capIdx] = 1; });
    /* a rule that sat next to a picture (or another rule) would leave a stray divider/gap: hide it */
    for (var q = cur.start; q <= cur.end && q <= kids.length; q++) {
      if (kids[q - 1].tagName !== "HR") continue;
      var pv = kids[q - 2], nx2 = kids[q];
      if (artAt[q - 1] || artAt[q + 1] || (pv && pv.tagName === "HR") || (nx2 && nx2.tagName === "HR") || q === cur.start || q === cur.end) edge.push(nth(q));
    }
    for (var k = cur.start; k <= cur.end && k <= kids.length; k++) {
      var pe = kids[k - 1];
      if (!pe || pe.tagName !== "P" || pe.querySelector("img")) continue;
      if (!pe.textContent.trim() && !pe.children.length) { empty.push(nth(k)); continue; }
      var lead = 0, trail = 0, nodes = Array.prototype.filter.call(pe.childNodes, function (c) { return c.nodeType === 1 || (c.nodeType === 3 && c.nodeValue.trim()); });
      while (lead < nodes.length && nodes[lead].nodeName === "BR") lead++;
      while (trail < nodes.length - lead && nodes[nodes.length - 1 - trail].nodeName === "BR") trail++;
      if (lead) edge.push(nth(k) + " > br:nth-child(-n+" + lead + ")");
      if (trail) edge.push(nth(k) + " > br:nth-last-child(-n+" + trail + ")");
    }
    if (edge.length) css += edge.join(",") + "{display:none}";
    if (empty.length) css += empty.join(",") + "{display:none!important}";
    if (dyn.textContent !== css) dyn.textContent = css;
  }
  function renderHead(keep, ed) {
    if (cur.page) { kicker.textContent = RP ? "" : seriesName(); title.textContent = cur.label; sub.textContent = ""; } // jr6: no "Codex" / "Atlas" kicker above the page name
    else if (cur.sub) { kicker.textContent = (cur.act === "0" ? "Prologue" : cur.act) + " - " + cur.num; title.textContent = cur.sub; sub.textContent = ""; } // jr9: act and chapter on one line, "III - XLIX"; the given name is the large title
    else { kicker.textContent = (cur.act === "0" ? "Prologue" : cur.act) + " - " + cur.num; title.textContent = "Chapter " + cur.num; sub.textContent = ""; } // jr9: unnamed chapters keep "Chapter N" as the large title
    var nb = TD ? { prev: null, next: null } : neighbours(), older = nb.prev, newer = nb.next;
    if (TD) syncSec(true);
    else {
      setSum(cur.label); /* jr10: in a span, so a long chapter name ends in "…" on a phone instead of running off screen */
      nav.classList.toggle("jr-solo", !older && !newer && !(cur.page && tabs().length > 1) && chapters.length < 2);
      arrow(prevA, older, "Previous"); arrow(nextA, newer, "Next");
    }
    cvSync();
    foot.innerHTML = "";
    if (older) foot.appendChild(link(older, "jr-earlier", "\u2039\u2002" + older.label, "Previous, " + older.label));
    if (newer) foot.appendChild(link(newer, "jr-later", newer.label + "\u2002\u203a", "Next, " + newer.label));
    Array.prototype.forEach.call(list.querySelectorAll("a[data-jr]"), function (a) {
      var on = a.getAttribute("data-jr") === cur.slug;
      a.classList.toggle("on", on); if (on) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
    });
    startShow(keep);
    /* ep1: a re-read while editing (ed) leaves the scroll-driven bits to the next frame instead of forcing a layout of the
       whole journal on every keystroke */
    if (ed) queue(); else update();
    if (editing()) apRender();
  }
  /* previous = left arrow (the older chapter, or the previous tab); next = right arrow */
  function neighbours() {
    if (cur.page) {
      var t = tabs(), i = -1; t.forEach(function (x, k) { if (x.on) i = k; });
      return { prev: i > 0 ? t[i - 1] : null, next: i >= 0 && i < t.length - 1 ? t[i + 1] : null };
    }
    var o = chapters[cur.pos + 1], n = chapters[cur.pos - 1];
    while (o && cvHidden(o)) o = chapters[o.pos + 1];
    while (n && cvHidden(n)) n = chapters[n.pos - 1];
    return { prev: o ? { href: "#" + o.slug, label: o.label } : null, next: n ? { href: "#" + n.slug, label: n.label } : null };
  }
  function link(ch, cls, text, label) {
    var a = document.createElement("a"); a.className = cls; a.href = ch.href; a.textContent = text; a.setAttribute("aria-label", label); return a;
  }
  function arrow(a, ch, word) {
    if (ch) { a.href = ch.href; a.setAttribute("data-tip", ch.label); a.setAttribute("aria-label", word + ", " + ch.label); a.classList.remove("jr-dis"); a.removeAttribute("aria-disabled"); a.removeAttribute("tabindex"); }
    else { a.removeAttribute("href"); a.removeAttribute("data-tip"); a.setAttribute("aria-label", word); a.classList.add("jr-dis"); a.setAttribute("aria-disabled", "true"); a.tabIndex = -1; }
  }
  /* Codex: which section the reader is in (the last heading above the line under the pill), or -1 before the first one */
  function secIndex() {
    var mastH = parseFloat(getComputedStyle(root).getPropertyValue("--jr-mast")) || 0, line = mastH + 90, idx = -1;
    secs.forEach(function (x, i) { if (x.el.getBoundingClientRect().top <= line) idx = i; });
    if (tocJump && window.innerHeight + (window.scrollY || 0) >= root.scrollHeight - 2) secs.forEach(function (x, i) { if (x.id === tocJump) idx = i; });
    return idx;
  }
  function setSum(t) {
    var sp = sum.firstElementChild;
    if (!sp || sum.childNodes.length !== 1) { sum.textContent = ""; sp = document.createElement("span"); sp.className = "jr-sl"; sum.appendChild(sp); }
    sp.textContent = t;
  }
  function syncSec(force) {
    if (!TD) return;
    var i = secIndex();
    if (i === secCur && !force) return;
    secCur = i;
    setSum(i >= 0 ? secs[i].label : tocName());
    Array.prototype.forEach.call(list.querySelectorAll("a[data-sec]"), function (a, k) {
      var on = k === i; a.classList.toggle("on", on); if (on) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
    });
    var pv = i > 0 ? secs[i - 1] : null, nx = i < secs.length - 1 ? secs[i + 1] : null;
    nav.classList.remove("jr-solo");
    arrow(prevA, pv && { href: pv.href, label: pv.label }, "Previous section"); arrow(nextA, nx && { href: nx.href, label: nx.label }, "Next section");
  }
  function buildTocList() {
    list.innerHTML = "";
    var h = document.createElement("div"); h.className = "jr-act"; h.textContent = tocName(); list.appendChild(h);
    secs.forEach(function (x) { var a = document.createElement("a"); a.href = x.href; a.textContent = x.label; a.setAttribute("data-sec", x.id); list.appendChild(a); });
  }
  function buildList() {
    if (TD) { buildTocList(); return; }
    list.innerHTML = "";
    var act = null;
    if (chapters.length && chapters[0].page) {
      var tl = tabs();
      if (tl.length) { var h0 = document.createElement("div"); h0.className = "jr-act"; h0.textContent = seriesName(); list.appendChild(h0); }
      tl.forEach(function (t) { var a = document.createElement("a"); a.href = t.href; a.textContent = t.label; if (t.on) a.className = "on"; list.appendChild(a); });
    }
    chapters.forEach(function (ch) {
      if (ch.page || cvHidden(ch)) return;
      if (ch.act !== act) { act = ch.act; var h = document.createElement("div"); h.className = "jr-act"; h.textContent = act === "0" ? "Prologue" : "Act " + act; list.appendChild(h); }
      var a = document.createElement("a"); a.href = "#" + ch.slug; a.setAttribute("data-jr", ch.slug);
      /* dd1: "III. XXX · The Title" as number / separator / title spans (same textContent), so a long title wraps under itself */
      var si = ch.label.indexOf(" \u00b7 ");
      if (si > 0) {
        var sn = document.createElement("span"), ss = document.createElement("span"), st = document.createElement("span");
        sn.className = "jr-n"; sn.textContent = ch.label.slice(0, si); ss.className = "jr-s"; ss.textContent = " \u00b7 "; st.className = "jr-t"; st.textContent = ch.label.slice(si + 3);
        a.appendChild(sn); a.appendChild(ss); a.appendChild(st);
      } else a.textContent = ch.label;
      if (CV_DEVIN && cvIsPriv(ch)) { a.classList.add("jr-cv-priv"); a.insertAdjacentHTML("beforeend", CV_LOCK); a.title = "Private"; }
      list.appendChild(a);
    });
    var more = document.createElement("div"); more.className = "jr-more"; more.textContent = GW ? "Journals" : "Private journals"; more.hidden = !GW;
    var home = null;
    if (GW) { home = document.createElement("a"); home.className = "jr-home"; home.href = "/journal/"; home.textContent = "The Journal"; }
    /* dd1: in a chapter journal the private journals sit at the TOP of the list (under the pill), not after 85 chapters:
       no long scroll to reach them. A list of page tabs (Ghostly Wanderer) keeps them at the end. */
    var ptop = !(chapters.length && chapters[0].page);
    list.classList.toggle("jr-ptop", ptop);
    if (ptop) { list.insertBefore(more, list.firstChild); if (home) list.insertBefore(home, more.nextSibling); }
    else { list.appendChild(more); if (home) list.appendChild(home); }
  }
  /* Private journals the viewer may see: copies of the rail's links (same private/data-owner
     gating; vis-gate.js may reveal more after load, so refreshed on every open). */
  /* dw1: the pill is as wide as the longest name in its list, so the arrows beside it stay put. All names are measured
     together in one probe (one layout) whenever the list is built in view mode; edit-mode re-reads keep the width. */
  function fitPill() {
    var names = Array.prototype.map.call(list.querySelectorAll("a:not(.jr-home)"), function (a) { return a.textContent; });
    if (TD) names.push(tocName());
    var probe = el("div", "jr-probe"), w = 0;
    names.forEach(function (t) { var n = document.createElement("span"); n.textContent = t; probe.appendChild(n); });
    nav.appendChild(probe);
    Array.prototype.forEach.call(probe.children, function (n) { w = Math.max(w, n.getBoundingClientRect().width); });
    probe.remove();
    if (w) nav.style.setProperty("--jr-slw", Math.ceil(w) + "px");
  }
  function refreshMore() {
    var more = list.querySelector(".jr-more"); if (!more) return;
    Array.prototype.forEach.call(list.querySelectorAll("a.jr-pj"), function (a) { a.remove(); });
    var any = GW, ptop = list.classList.contains("jr-ptop"), ref = more, hm = list.querySelector("a.jr-home");
    if (ptop && hm) ref = hm;
    Array.prototype.forEach.call(document.querySelectorAll('aside.toc .toc-list a[href]:not([href^="#"]):not([data-jc]):not([data-gwt])'), function (src) {
      var a = src.cloneNode(true);
      a.removeAttribute("style"); a.classList.add("jr-pj");
      if (ptop) { list.insertBefore(a, ref.nextSibling); ref = a; } else list.appendChild(a);
      if (getComputedStyle(a).display !== "none") any = true;
    });
    more.hidden = !any;
    /* dd1: a rule above the first act header when the private block is shown ahead of it */
    var fa = list.querySelector(".jr-act"); Array.prototype.forEach.call(list.querySelectorAll(".jr-act.jr-afterp"), function (x) { x.classList.remove("jr-afterp"); });
    if (ptop && any && fa) fa.classList.add("jr-afterp");
  }

  /* ---------- background slideshow ---------- */
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)"), phoneMQ = window.matchMedia("(max-width: 800px)");
  var slides = [], slide = 0, timer = 0, INTERVAL = 10000;
  function setSlide(i, fast) {
    slide = i;
    markDots();
    showArt(slides[i] || null, fast);
    var nx = slides[(i + 1) % slides.length];
    if (nx && slides.length > 1) { var im = new Image(); im.src = srcOf(nx); } /* warm the next picture */
    queue();
  }
  var warm = [];
  /* load the first art of the next and previous chapter ahead of a click (same sizes the layer asks for) */
  function warmNeighbours() {
    warm = [];
    [chapters[cur.pos - 1], chapters[cur.pos + 1]].forEach(function (ch) {
      var a = ch && ch.arts[0]; if (!a) return;
      var src = srcOf(a), im = new Image();
      if (window.eloraeImg && /^\//.test(src)) window.eloraeImg.set(im, src, BG); else im.src = src;
      warm.push(im);
    });
  }
  var showKey = "";
  function startShow(keep) {
    var seen = {};
    var next = (cur ? cur.arts : []).filter(function (a) { var k = srcOf(a); if (!k || seen[k]) return false; seen[k] = 1; return true; });
    var key = (cur ? cur.slug : "") + "|" + cycleOf(cur) + "|" + next.map(srcOf).join("\n");
    if (keep != null) {
      /* jr10, edit mode: a re-read after typing or an art change keeps the background on screen (and the cycle running) */
      if (key === showKey) { slides = next; if (slide >= slides.length) slide = 0; buildDots(); markDots(); return; }
      var ki = next.map(srcOf).indexOf(keep);
      if (ki >= 0) { showKey = key; slides = next; held = -1; buildDots(); setSlide(ki, true); arm(); return; }
    }
    showKey = key;
    clearInterval(timer); timer = 0;
    slides = next;
    slide = 0; held = -1;
    buildDots();
    setSlide(0, true);
    warmNeighbours();
    arm();
  }
  /* the 10s cycle; it waits while the caption control is open and starts a fresh 10s after a step or when the control closes */
  function arm() {
    clearInterval(timer); timer = 0;
    if (slides.length > 1 && cycleOf(cur) > 0) timer = setInterval(function () {
      if (document.hidden || off() || reduced.matches || capOpen || apOpen || capEl) return;
      setSlide((slide + 1) % slides.length);
    }, cycleOf(cur));
  }
  /* ---------- caption control (jr7) ---------- */
  var capOpen = false, capTouch = false, capLeaveT = 0, held = -1, heldY = 0;
  function buildDots() {
    cDots.textContent = "";
    var n = slides.length;
    if (n < 2) return;
    if (n > 12) { var ct = el("span", "jr-ccount"); ct.setAttribute("aria-live", "polite"); cDots.appendChild(ct); return; }
    slides.forEach(function (a, i) {
      var b = el("button", "jr-cd"); b.type = "button";
      b.setAttribute("aria-label", "Show background " + (i + 1) + " of " + n + (a.cap ? ": " + a.cap : "")); b.title = a.cap || "";
      b.addEventListener("click", function () { pick(i); });
      cDots.appendChild(b);
    });
  }
  function markDots() {
    var ds = cDots.children;
    if (slides.length > 12 && ds[0]) { ds[0].textContent = (slide + 1) + " / " + slides.length; return; }
    for (var i = 0; i < ds.length; i++) { var on = i === slide; ds[i].classList.toggle("on", on); if (on) ds[i].setAttribute("aria-current", "true"); else ds[i].removeAttribute("aria-current"); }
  }
  function pick(i) {
    if (slides.length < 2) return;
    i = (i + slides.length) % slides.length;
    if (reduced.matches) { held = i; heldY = window.scrollY || 0; }
    setSlide(i, true); arm();
  }
  function setCapOpen(on, touch) {
    clearTimeout(capLeaveT);
    if (on && (capUI.classList.contains("jr-capoff") || editing())) return;
    var was = capOpen;
    capOpen = !!on; capTouch = !!(on && touch);
    root.classList.toggle("jr-capfx", capOpen); capUI.classList.toggle("on", capOpen);
    if (capOpen) { root.classList.add("jr-capfx-t"); capUI.style.setProperty("--jr-caph", cap.offsetHeight + "px"); }
    else if (was) arm();
  }
  function capLeave() {
    clearTimeout(capLeaveT);
    capLeaveT = setTimeout(function () { if (!capTouch && !capUI.querySelector(":focus-visible")) setCapOpen(false); }, 280);
  }
  cPrev.addEventListener("click", function () { pick(slide - 1); });
  cNext.addEventListener("click", function () { pick(slide + 1); });
  [cap, capUI].forEach(function (n) {
    n.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") setCapOpen(true, false); });
    n.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") capLeave(); });
  });
  cap.addEventListener("pointerdown", function (e) { if (e.pointerType !== "mouse") setCapOpen(!capOpen, true); }); /* touch / pen: a tap opens or closes it */
  capUI.addEventListener("focusin", function () { setCapOpen(true, false); });
  capUI.addEventListener("focusout", function (e) { if (!e.relatedTarget || !capUI.contains(e.relatedTarget)) capLeave(); });
  document.addEventListener("pointerdown", function (e) { if (capOpen && !cap.contains(e.target) && !capUI.contains(e.target)) setCapOpen(false); }, true);
  window.addEventListener("scroll", function () { if (capOpen && capTouch) setCapOpen(false); }, { passive: true });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && capOpen) { setCapOpen(false); var f = capUI.contains(document.activeElement) ? document.activeElement : null; if (f) f.blur(); } });
  if (reduced.addEventListener) reduced.addEventListener("change", queue);

  /* ---------- scrolling ---------- */
  var raf = 0;
  function update() {
    raf = 0;
    if (!cur || off() || !root.classList.contains("jr")) return;
    lastY = window.scrollY || 0;
    var y = window.scrollY || 0, h = window.innerHeight || 1, max = root.scrollHeight - h;
    var heroT = clamp(y / (h * 0.34));
    setVar(hero, "--jr-hero", (1 - heroT).toFixed(3)); /* on .jr-hero, its only user */
    veil.style.opacity = (clamp(y / (h * 0.75)) * 0.72).toFixed(3);
    if (reduced.matches && slides.length > 1) {
      /* reduced motion: no timed cycling; the picture follows how far you have read */
      if (held >= 0 && Math.abs(y - heldY) > 40) held = -1; /* a step you picked stays until you scroll on */
      var k = held >= 0 ? held : Math.min(slides.length - 1, Math.floor((max > 0 ? clamp(y / max) : 0) * slides.length));
      if (k !== slide) setSlide(k);
    }
    topfade.style.opacity = clamp((y - h * 0.35) / (h * 0.3)).toFixed(2);
    if (TD) syncSec();
    /* caption (jr7): stays at full strength while reading, on every page and size; hidden when this background has none.
       With 2+ backgrounds it takes the pointer (hover / tap) to open the background control. */
    var c = slides[slide] ? slides[slide].cap : "", ed = editing();
    if (document.activeElement !== cap && cap.textContent !== c && (c || ed)) cap.textContent = c; /* jr10: in edit mode an empty caption shows its placeholder */
    cap.style.opacity = c || (ed && slides.length) ? "0.92" : "0";
    var live = !ed && !!c && slides.length > 1;
    cap.classList.toggle("jr-cap-live", live);
    capUI.classList.toggle("jr-capoff", !live);
    if (!live && capOpen) setCapOpen(false);
    else if (capOpen) capUI.style.setProperty("--jr-caph", cap.offsetHeight + "px");
  }
  function queue() { if (!raf) raf = requestAnimationFrame(update); }

  /* ---------- choosing a chapter ---------- */
  var userMoved = false;
  /* Codex / Atlas pages keep their own #section anchors: land on the section, not the top */
  function hashTarget() {
    if (!RP || !location.hash || location.hash.length < 2) return null;
    var id = location.hash.slice(1); try { id = decodeURIComponent(id); } catch (e) {}
    var t = document.getElementById(id);
    if (t) t.scrollIntoView();
    return t;
  }
  function go(slug, how) {
    var ch = cvPick(slug);
    if (!ch) { cur = null; dyn.textContent = P + "{display:none!important}"; nav.hidden = true; foot.innerHTML = ""; return; }
    nav.hidden = false;
    if (ch.slug !== slug && bySlug[slug]) { try { history.replaceState(null, "", "#" + ch.slug); } catch (e) {} }
    cur = ch;
    if (how === "push") { try { history.pushState(null, "", "#" + ch.slug); } catch (e) { location.hash = ch.slug; } }
    render();
    if (!hashTarget()) window.scrollTo(0, 0);
    dd.open = false;
  }
  function fromHash() {
    var h = (location.hash || "").replace(/^#\/?(journal\/)?/, "");
    try { h = decodeURIComponent(h); } catch (e) {}
    return bySlug[h] ? h : "";
  }
  function start(ed) {
    scan(); readToc();
    root.classList.toggle("jr-tdd", TD); nav.classList.toggle("jr-tdd", TD);
    if (!chapters.length) { root.classList.remove("jr"); dyn.textContent = ""; done(); return false; }
    buildList();
    root.classList.add("jr");
    /* ep1: not on an edit re-read (the mast's own ResizeObserver keeps it current); the pill width is only re-fitted in view mode too */
    if (!ed) { setMast(); fitPill(); }
    return true;
  }

  document.addEventListener("click", function (e) {
    if (off() || !root.classList.contains("jr")) return;
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (a) {
      var s = a.getAttribute("href").slice(1);
      if (bySlug[s] && !e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); go(s, cur && cur.slug === s ? "none" : "push"); return; }
    }
    if (dd.open && !dd.contains(e.target)) dd.open = false;
  });
  dd.addEventListener("toggle", function () { if (dd.open) { refreshMore(); var on = list.querySelector("a.on"); list.scrollTop = on ? Math.max(0, on.offsetTop - list.clientHeight / 2 + on.offsetHeight / 2) : 0; } });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && dd.open) { dd.open = false; sum.focus(); } });
  cue.addEventListener("click", function () {
    var top = main.getBoundingClientRect().top + window.scrollY - (parseFloat(getComputedStyle(root).getPropertyValue("--jr-mast")) || 0) - 70;
    window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  });
  function onNav() {
    if (RP) return;
    if (off() || !root.classList.contains("jr")) return;
    var s = fromHash();
    if (s && cur && s === cur.slug) return;
    go(s || (chapters[0] && chapters[0].slug), "none");
    requestAnimationFrame(function () { window.scrollTo(0, 0); });
  }
  window.addEventListener("popstate", onNav);
  window.addEventListener("hashchange", onNav);
  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", function () { setMast(); queue(); });
  ["wheel", "touchstart", "keydown"].forEach(function (t) { window.addEventListener(t, function () { userMoved = true; }, { passive: true, once: true }); });
  /* Codex: a pick from the list or an arrow is the section to show even where the page ends before it can reach the line */
  ["wheel", "touchstart", "mousedown", "keydown"].forEach(function (t) { window.addEventListener(t, function () { tocJump = ""; }, { passive: true }); });
  document.addEventListener("click", function (e) {
    if (!TD) return;
    var a = e.target.closest && e.target.closest(".jr-nav a[href^='#']");
    if (!a) return;
    tocJump = a.getAttribute("href").slice(1); dd.open = false; queue();
  }, true);
  if (location.hash.length > 1) { try { tocJump = decodeURIComponent(location.hash.slice(1)); } catch (e) { tocJump = location.hash.slice(1); } }

  /* Content changed (editor save, page swap): re-read the chapters, keep the one being read. */
  var rescanT = 0;
  function rescan() {
    clearTimeout(rescanT);
    rescanT = setTimeout(function () {
      if (off()) return;
      if (editing()) { edRescan(); return; }
      var keep = cur && cur.slug;
      if (!start()) return;
      cur = cvPick(keep) || cvPick("");
      render();
    }, 60);
  }
  /* View mode: a change to the column's own children re-reads it (60ms later). Edit mode (journals): every change is
     re-read at once (the mutation callback runs before the next paint), so the one-chapter view, the hero title and the
     backgrounds follow each keystroke, new paragraph and art change without a flash. */
  /* ep1 (D Dec 13 2026: the editor froze on the long two-piece journal, 14,000 blocks): a change inside an ordinary
     paragraph only needs the generated CSS (edge <br>s / empty paragraphs); headings, pictures, captions and added or
     removed blocks need the full re-read. Both run once per frame (before it is painted), not once per mutation. */
  var edRaf = 0, edFull = false;
  function topOf(n) { while (n && n.parentNode !== main) n = n.parentNode; return n; }
  function structural(r) {
    if (r.target === main) return true;
    var t = topOf(r.target);
    if (!t || t.nodeType !== 1) return true;
    if (/^(H[1-6]|FIGURE)$/.test(t.tagName) || t.classList.contains("ee-caption") || t.querySelector("img")) return true;
    if (r.type === "childList") for (var k = 0; k < r.addedNodes.length; k++) { var a = r.addedNodes[k]; if (a.nodeType === 1 && (a.tagName === "IMG" || a.querySelector("img"))) return true; }
    return false;
  }
  function edFlush() {
    edRaf = 0;
    if (off() || !editing()) { edFull = false; return; }
    var full = edFull; edFull = false;
    if (full) edRescan(); else renderCss();
  }
  var mo = new MutationObserver(function (recs) {
    if (off()) return;
    if (editing()) {
      if (!edFull) for (var r = 0; r < recs.length; r++) if (structural(recs[r])) { edFull = true; break; }
      if (!edRaf) edRaf = requestAnimationFrame(edFlush);
      return;
    }
    for (var i = 0; i < recs.length; i++) if (recs[i].type === "childList" && recs[i].target === main) { rescan(); return; }
  });
  mo.observe(main, { childList: true, subtree: true, characterData: true });
  window.addEventListener("elorae-content-swapped", rescan);

  /* ---------- jr10: editing in the Rise view (journals) ---------- */
  var DEF_CYCLE = 10, CYCLES = [0, 5, 8, 10, 15, 20, 30, 60];
  /* the chapter's cycle in ms: class jr-cycle-N on its heading (or, for a page without headings, on one of its pictures); none = 10s; 0 = off */
  function cycleSec(ch) {
    if (!ch) return DEF_CYCLE;
    var hosts = (ch.head ? [ch.head] : []).concat(ch.arts.map(function (a) { return a.el; }));
    for (var i = 0; i < hosts.length; i++) {
      var m = /(?:^|\s)jr-cycle-(\d{1,3})(?:\s|$)/.exec(hosts[i].getAttribute("class") || "");
      if (m) return Math.min(600, Number(m[1]));
    }
    return DEF_CYCLE;
  }
  function cycleOf(ch) { return cycleSec(ch) * 1000; }
  function EE() { return window.EloraeEditor || null; }
  function dirty() { var E = EE(); if (!E) return; if (E.markDirty) E.markDirty(); else if (E.state) E.state.dirty = true; }
  var ICON_ART = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m4.5 17.5 5-5 4 4 2.5-2.5 3.5 3.5"/></svg>';
  var ICON_X = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8"/></svg>';
  var ICON_PLUS = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10"/></svg>';
  /* the art button beside the chapter pill, and its panel (edit mode only; data-ee-ui, outside main.read) */
  var apBtn = el("button", "jr-ed jr-apbtn", ICON_ART + '<span class="jr-apn"></span>');
  apBtn.type = "button"; apBtn.setAttribute("aria-haspopup", "dialog"); apBtn.setAttribute("aria-expanded", "false");
  apBtn.setAttribute("aria-label", "Backgrounds"); apBtn.title = "Backgrounds";
  nav.appendChild(apBtn);
  var ap = el("div", "jr-ui jr-ed jr-ap"); ap.setAttribute("role", "dialog"); ap.setAttribute("aria-label", "Backgrounds");
  ap.innerHTML = '<div class="jr-ap-strip" role="list"></div>' +
    '<input type="text" class="jr-ap-cap" maxlength="400" spellcheck="true" autocomplete="off" aria-label="Caption" placeholder="Caption">' +
    '<div class="jr-ap-row">' +
    '<button type="button" class="jr-ap-b" data-ap="left" aria-label="Move earlier in the cycle" title="Move earlier">' + ARROW_L + '</button>' +
    '<button type="button" class="jr-ap-b" data-ap="right" aria-label="Move later in the cycle" title="Move later">' + ARROW_R + '</button>' +
    '<button type="button" class="jr-ap-b jr-ap-del" data-ap="del" aria-label="Remove from the backgrounds" title="Remove">' + ICON_X + '</button>' +
    '<span class="jr-ap-sp"></span>' +
    '<label class="jr-ap-cyc" title="Cycle"><span>Cycle</span><select aria-label="Cycle interval">' + CYCLES.map(function (n) { return '<option value="' + n + '">' + (n ? n + "s" : "Off") + "</option>"; }).join("") + '</select></label>' +
    '</div>';
  body.appendChild(ap);
  var apStrip = ap.querySelector(".jr-ap-strip"), apSel = ap.querySelector("select"), apCap = ap.querySelector(".jr-ap-cap");
  var apOpen = false, apCur = 0, apDrag = -1;
  function apArts() { return cur ? cur.arts : []; }
  function thumbSrc(a) {
    var s = srcOf(a);
    return window.eloraeImg && /^\//.test(s) && !/^\/cdn-cgi\//.test(s) ? window.eloraeImg(s, 240) : s;
  }
  function apSync() {
    /* the selected thumbnail follows the background on screen */
    var on = slides[slide] ? srcOf(slides[slide]) : "", list = apArts();
    for (var i = 0; i < list.length; i++) if (srcOf(list[i]) === on) { apCur = i; break; }
    if (apCur >= list.length) apCur = Math.max(0, list.length - 1);
    Array.prototype.forEach.call(apStrip.querySelectorAll(".jr-ap-th"), function (b, k) { var o = k === apCur; b.classList.toggle("on", o); b.setAttribute("aria-current", o ? "true" : "false"); });
    var n = list.length;
    ap.querySelector('[data-ap="left"]').disabled = !n || apCur === 0;
    ap.querySelector('[data-ap="right"]').disabled = !n || apCur >= n - 1;
    ap.querySelector('[data-ap="del"]').disabled = !n || !!(list[apCur] && list[apCur].keep); /* jr12: the Overview's map is the page's content, not just a background */
    apCap.disabled = !n;
    if (document.activeElement !== apCap) apCap.value = list[apCur] ? list[apCur].cap || "" : "";
  }
  function apRender() {
    if (!editing() || off()) return;
    var list = apArts(), n = list.length;
    apBtn.querySelector(".jr-apn").textContent = n ? String(n) : "";
    apBtn.setAttribute("aria-label", "Backgrounds (" + n + ")");
    var sig = list.map(function (a) { return srcOf(a); }).join("\u0002") + "|" + (cur && cur.slug);
    if (apStrip.getAttribute("data-sig") !== sig) {
      apStrip.setAttribute("data-sig", sig);
      apStrip.textContent = "";
      list.forEach(function (a, i) {
        var b = el("button", "jr-ap-th"); b.type = "button"; b.draggable = true; b.setAttribute("role", "listitem"); b.setAttribute("data-i", String(i));
        b.setAttribute("aria-label", "Background " + (i + 1) + " of " + n + (a.cap ? ": " + a.cap : "")); b.title = a.cap || "";
        var im = document.createElement("img"); im.alt = ""; im.draggable = false; im.decoding = "async";
        var tries = [a.img.currentSrc || a.img.src, bust(srcOf(a))];
        im.onerror = function () { var t; while (tries.length && (!(t = tries.shift()) || t === im.src)); if (t && t !== im.src) im.src = t; else im.onerror = null; };
        im.src = thumbSrc(a);
        var num = document.createElement("span"); num.className = "jr-ap-num"; num.textContent = String(i + 1);
        b.appendChild(im); b.appendChild(num);
        apStrip.appendChild(b);
      });
      var add = el("button", "jr-ap-th jr-ap-add", ICON_PLUS); add.type = "button"; add.setAttribute("data-ap", "add");
      add.setAttribute("aria-label", "Add a background from the Gallery"); add.title = "Add from the Gallery";
      apStrip.appendChild(add);
    }
    Array.prototype.forEach.call(apStrip.querySelectorAll(".jr-ap-th[data-i]"), function (b, i) {
      var c = list[i] ? list[i].cap : ""; b.title = c; b.setAttribute("aria-label", "Background " + (i + 1) + " of " + n + (c ? ": " + c : ""));
    });
    var host = cur && (cur.head || (cur.arts[0] && cur.arts[0].el));
    apSel.value = String(cycleSec(cur)); if (apSel.value === "") { var o = document.createElement("option"); o.value = String(cycleSec(cur)); o.textContent = cycleSec(cur) + "s"; apSel.appendChild(o); apSel.value = o.value; }
    apSel.disabled = !host;
    apSync();
    placeAp();
  }
  function placeAp() {
    if (!apOpen) return;
    var r = nav.getBoundingClientRect();
    ap.style.top = Math.round(r.bottom + 10) + "px";
  }
  function setAp(on) {
    apOpen = !!on && editing() && !off();
    ap.classList.toggle("on", apOpen); apBtn.setAttribute("aria-expanded", apOpen ? "true" : "false");
    if (apOpen) { dd.open = false; apRender(); } else arm();
  }
  apBtn.addEventListener("click", function () { setAp(!apOpen); });
  document.addEventListener("pointerdown", function (e) {
    if (!apOpen || ap.contains(e.target) || apBtn.contains(e.target) || (e.target.closest && e.target.closest("#ee-panel"))) return;
    setAp(false);
  }, true);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && apOpen) { setAp(false); apBtn.focus(); } });
  dd.addEventListener("toggle", function () { if (dd.open && apOpen) setAp(false); });
  /* a picture with what belongs to it: the caption line after a bare picture paragraph, or the Ghostly Wanderer's h6 */
  function unitOf(a) { return a.capEl ? [a.el, a.capEl] : [a.el]; }
  function showAt(i) {
    var a = apArts()[i]; if (!a) return;
    var k = slides.map(srcOf).indexOf(srcOf(a));
    if (k >= 0) { held = -1; setSlide(k, true); arm(); }
    apCur = i; apSync();
  }
  /* reorder: the pictures trade places (each slot in the text keeps its spot), so the cycle order is the new order */
  function apMove(from, to) {
    var list = apArts().slice(), n = list.length;
    if (from === to || from < 0 || to < 0 || from >= n || to >= n) return;
    var keepSrc = srcOf(list[from]);
    var marks = list.map(function (a) { var c = document.createComment("jr"); a.el.parentNode.insertBefore(c, a.el); return c; });
    var order = list.slice(); var moved = order.splice(from, 1)[0]; order.splice(to, 0, moved);
    order.forEach(function (a) { unitOf(a).forEach(function (n) { n.remove(); }); });
    order.forEach(function (a, k) { var at = marks[k]; unitOf(a).forEach(function (n) { at.parentNode.insertBefore(n, at); }); });
    marks.forEach(function (c) { c.remove(); });
    dirty(); edRescan();
    showAt(apArts().map(srcOf).indexOf(keepSrc));
  }
  function apRemove(i) {
    var a = apArts()[i]; if (!a) return;
    var cyc = cycleSec(cur);
    unitOf(a).forEach(function (n) { n.remove(); });
    dirty(); edRescan();
    if (cur && cycleSec(cur) !== cyc && (cur.head || cur.arts.length)) setCycle(cyc); /* jr11: the cycle setting stays when the picture holding it goes */
    showAt(Math.min(i, apArts().length - 1));
  }
  /* a new background goes in after the selected one (the first one in a chapter without any: right under its heading) */
  function apInsert(imgHtml) {
    var list = apArts(), a = list[apCur];
    var fig = document.createElement("figure"); fig.innerHTML = imgHtml;
    if (a) { var u = unitOf(a), last = u[u.length - 1]; last.parentNode.insertBefore(fig, last.nextSibling); }
    else if (cur && cur.head) cur.head.parentNode.insertBefore(fig, cur.head.nextSibling);
    else {
      /* jr11, a Codex / Atlas page without pictures: under the section heading being read (or the page's first heading) */
      var hd = TD && secs[secCur] ? secs[secCur].el : main.firstElementChild && /^H[1-6]$/.test(main.firstElementChild.tagName) ? main.firstElementChild : null;
      if (hd && hd.parentNode === main) main.insertBefore(fig, hd.nextSibling); else main.insertBefore(fig, main.firstChild);
    }
    dirty(); edRescan();
    var im = fig.querySelector("img"), at = -1;
    apArts().forEach(function (x, k) { if (x.el === fig) at = k; });
    if (at >= 0) showAt(at);
    return im;
  }
  function escAttr(v) { return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;"); }
  function apAdd() {
    var E = EE(); if (!E || !E.openArtPicker) return;
    var person = (E.state && E.state.profile && E.state.profile.person) || "devin";
    E.openArtPicker({
      label: "Add", icon: "plus", person: person, upload: !!(E.canUploadArt && E.canUploadArt()),
      onPick: function (entry) {
        var src = E.gallerySrc ? E.gallerySrc(entry) : "/" + entry.path;
        apInsert('<img src="' + escAttr(src) + '" alt="' + escAttr(entry.title || "") + '" loading="lazy">'); /* in-text copy is hidden behind the background layer */
        setAp(true);
      },
      onFile: function (file, meta) {
        if (!E.addPending || !E.pendingImgHtml) return Promise.resolve(false);
        var nm = (meta && meta.title) || String(file.name || "Art").replace(/\.[^.\/]+$/, "");
        return E.addPending(file, { title: nm, alt: nm, tags: (meta && meta.tags && meta.tags.length) ? meta.tags : ["journal"], everyone: !meta || meta.everyone !== false })
          .then(function (pd) { apInsert(E.pendingImgHtml(pd).replace(/^<img /, '<img loading="lazy" ')); setAp(true); return true; });
      }
    });
  }
  function setCycle(sec) {
    if (!cur) return;
    var hosts = (cur.head ? [cur.head] : []).concat(cur.arts.map(function (a) { return a.el; }));
    hosts.forEach(function (h) {
      var c = (h.getAttribute("class") || "").split(/\s+/).filter(function (x) { return x && !/^jr-cycle-\d+$/.test(x); });
      if (c.length) h.setAttribute("class", c.join(" ")); else h.removeAttribute("class");
    });
    var host = hosts[0];
    if (host && sec !== DEF_CYCLE) host.classList.add("jr-cycle-" + sec);
    dirty(); edRescan(); arm();
  }
  ap.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("button"); if (!b || !ap.contains(b)) return;
    var act = b.getAttribute("data-ap");
    if (act === "add") apAdd();
    else if (act === "left") apMove(apCur, apCur - 1);
    else if (act === "right") apMove(apCur, apCur + 1);
    else if (act === "del") apRemove(apCur);
    else if (b.classList.contains("jr-ap-th")) showAt(Number(b.getAttribute("data-i")));
  });
  apSel.addEventListener("change", function () { setCycle(Number(apSel.value)); });
  apStrip.addEventListener("dragstart", function (e) {
    var b = e.target.closest && e.target.closest(".jr-ap-th:not(.jr-ap-add)"); if (!b) return;
    apDrag = Number(b.getAttribute("data-i")); b.classList.add("jr-drag");
    try { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", "jr-art"); } catch (x) {}
  });
  apStrip.addEventListener("dragover", function (e) {
    if (apDrag < 0) return;
    var b = e.target.closest && e.target.closest(".jr-ap-th:not(.jr-ap-add)"); if (!b) return;
    e.preventDefault();
    Array.prototype.forEach.call(apStrip.querySelectorAll(".jr-drop"), function (x) { if (x !== b) x.classList.remove("jr-drop"); });
    b.classList.add("jr-drop");
  });
  apStrip.addEventListener("drop", function (e) {
    if (apDrag < 0) return;
    var b = e.target.closest && e.target.closest(".jr-ap-th:not(.jr-ap-add)"); e.preventDefault();
    var from = apDrag; apDrag = -1;
    if (b) apMove(from, Number(b.getAttribute("data-i")));
  });
  apStrip.addEventListener("dragend", function () { apDrag = -1; Array.prototype.forEach.call(apStrip.querySelectorAll(".jr-drag, .jr-drop"), function (x) { x.classList.remove("jr-drag", "jr-drop"); }); });

  /* the background caption, edited in place: it writes the picture's own caption (figcaption, the caption line after a
     bare picture paragraph, or the Ghostly Wanderer's h6); an emptied caption is removed when you leave it */
  function capHost(a, make) {
    if (!a) return null;
    if (a.el.tagName === "FIGURE") {
      var fc = a.el.querySelector("figcaption");
      if (fc) return fc;
      if (a.capEl) return a.capEl;
      if (!make) return null;
      fc = document.createElement("figcaption"); a.el.appendChild(fc); return fc;
    }
    if (a.capEl) return a.capEl;
    if (!make) return null;
    var p = document.createElement("p"); p.className = "ee-caption"; a.el.parentNode.insertBefore(p, a.el.nextSibling); return p;
  }
  /* jr13: a caption being typed belongs to the picture it started on (found again by its element after a re-read);
     before, the 10s cycle could step on mid-word and the rest of the typing landed in the next picture's caption */
  var capEl = null;
  function capArt() {
    if (!capEl) return null;
    var list = apArts();
    for (var i = 0; i < list.length; i++) if (list[i].el === capEl) return list[i];
    return null;
  }
  function capBegin(a) { capEl = a ? a.el : null; }
  function capWrite(t) {
    var a = capArt(); if (!a) return;
    t = t.replace(/[\r\n]+/g, " ");
    var h = capHost(a, !!t.trim());
    if (h && h.textContent !== t) { h.textContent = t; dirty(); }
    if (slides[slide] && slides[slide].el === a.el && document.activeElement !== cap) { cap.textContent = t; queue(); }
  }
  function capEnd() {
    var a = capArt(), h = capHost(a, false);
    capEl = null;
    if (h && !h.textContent.trim()) { h.remove(); dirty(); }
    queue(); arm();
  }
  cap.addEventListener("focus", function () { if (editing() && !off()) capBegin(slides[slide]); });
  cap.addEventListener("input", function () {
    if (!editing() || off()) return;
    if (!capEl) capBegin(slides[slide]);
    capWrite(cap.textContent);
  });
  cap.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); cap.blur(); } });
  cap.addEventListener("paste", function (e) {
    if (!editing()) return;
    e.preventDefault();
    var t = ((e.clipboardData || window.clipboardData).getData("text/plain") || "").replace(/\s+/g, " ").trim();
    document.execCommand("insertText", false, t);
  });
  cap.addEventListener("blur", function () {
    if (!editing() || off()) { capEl = null; return; }
    capEnd();
  });
  /* the caption field in the backgrounds panel: the selected picture's caption, shown live behind the panel */
  apCap.addEventListener("focus", function () {
    if (!editing() || off()) return;
    var a = apArts()[apCur]; if (!a) return;
    var k = slides.map(srcOf).indexOf(srcOf(a));
    if (k >= 0 && k !== slide) { held = -1; setSlide(k, true); }
    capBegin(a);
  });
  apCap.addEventListener("input", function () { if (editing() && !off()) { if (!capEl) capBegin(apArts()[apCur]); capWrite(apCap.value); } });
  apCap.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); apCap.blur(); } else if (e.key === "Escape") { e.stopPropagation(); apCap.blur(); } });
  apCap.addEventListener("blur", function () { if (editing() && !off()) { capEnd(); apSync(); } else capEl = null; });
  /* re-read in edit mode: stay on the chapter being edited (by its heading), or move to a chapter just made by typing a heading */
  var edBusy = false;
  function edRescan() {
    if (edBusy || !cur) return;
    edBusy = true;
    try {
      var prevHead = cur.head, prevSlug = cur.slug, keep = slides[slide] ? srcOf(slides[slide]) : "";
      var heads = chapters.map(function (c) { return c.head; });
      if (!start(true)) return;
      var ch = null;
      var sel = window.getSelection && window.getSelection(), an = sel && sel.rangeCount ? sel.anchorNode : null;
      if (an && main.contains(an)) {
        var top = an; while (top && top.parentNode !== main) top = top.parentNode;
        var ix = top ? posOf(top) : 0;
        var inCh = null; chapters.forEach(function (c) { if (ix && ix >= c.start && ix <= c.end && (c.idx || c.start) <= ix) inCh = c; });
        if (inCh && inCh.head && heads.indexOf(inCh.head) < 0) ch = inCh; /* a heading typed just now */
      }
      if (!ch && prevHead) chapters.forEach(function (c) { if (c.head === prevHead) ch = c; });
      cur = ch || bySlug[prevSlug] || chapters[0];
      refreshHeads();
      render(keep, true);
    } finally { edBusy = false; }
  }
  var dockT = 0;
  function dockSync() {
    var top = window.innerHeight;
    ["ee-bar", "ee-stylebar"].forEach(function (id) {
      var e = document.getElementById(id); if (!e || e.hidden) return;
      var r = e.getBoundingClientRect();
      if (r.height > 0 && r.bottom >= window.innerHeight - 40 && getComputedStyle(e).position === "fixed") top = Math.min(top, r.top);
    });
    root.style.setProperty("--jr-edock", Math.max(0, Math.round(window.innerHeight - top)) + "px");
  }
  var lastY = 0;
  function enterEdit() {
    dd.open = false; setCapOpen(false);
    /* the editor focuses the column (and may put the caret in an empty line of another chapter): stay where you were
       reading, and never leave the caret in a chapter that is not on screen */
    if (Math.abs((window.scrollY || 0) - lastY) > 2) window.scrollTo(0, lastY);
    try {
      var sl = getSelection(), an = sl && sl.rangeCount ? sl.anchorNode : null;
      if (an && main.contains(an) && cur) {
        var top = an; while (top && top.parentNode !== main) top = top.parentNode;
        var ix = top ? posOf(top) : 0;
        if (!ix || ix < (cur.idx || cur.start) || ix > cur.end || getComputedStyle(top).display === "none") sl.removeAllRanges();
      }
    } catch (x) {}
    cap.setAttribute("contenteditable", "plaintext-only");
    if (cap.contentEditable !== "plaintext-only") cap.setAttribute("contenteditable", "true");
    cap.setAttribute("spellcheck", "true"); cap.setAttribute("aria-label", "Background caption"); cap.removeAttribute("aria-hidden");
    clearInterval(dockT); dockT = setInterval(dockSync, 400); dockSync();
    headAt = new WeakMap(); secs.forEach(function (x) { headAt.set(x.el, hText(x.el)); });
    var E = EE();
    holding = !!(E && E.setPageHolder);
    if (holding) E.setPageHolder(function (on) { if (!on) { release(); pinHeads(); } else if (cur) hold(); });
    rememberHeads();
    setMast();
    edRescan(); apRender(); queue();
  }
  function exitEdit() {
    holding = false; release();
    editIds = null;
    setAp(false);
    cap.removeAttribute("contenteditable"); cap.removeAttribute("spellcheck"); cap.removeAttribute("aria-label"); cap.setAttribute("aria-hidden", "true");
    clearInterval(dockT); dockT = 0; root.style.removeProperty("--jr-edock");
    headAt = new WeakMap();
    setMast();
  }

  /* Edit mode: every Rise page stays in Rise (jr10 journals, jr11 Codex / Atlas). */
  var wasEditing = editing();
  root.classList.toggle("jr-classic", off());
  new MutationObserver(function () {
    var now = editing();
    if (now === wasEditing) return;
    wasEditing = now;
    root.classList.toggle("jr-classic", off());
    if (now) { enterEdit(); return; }
    exitEdit();
    var keepJ = cur && cur.slug, keepH = cur && cur.head;
    if (!start()) return;
    var chJ = null; if (keepH) chapters.forEach(function (c) { if (c.head === keepH) chJ = c; });
    cur = (chJ && !cvHidden(chJ)) ? chJ : (cvPick(keepJ) || cvPick(""));
    render();
    queue();
  }).observe(root, { attributes: true, attributeFilter: ["class"] });

  setMast();
  if (window.ResizeObserver && mast) new ResizeObserver(function () { setMast(); queue(); }).observe(mast);
  function cvBoot() {
    if (start()) {
    var first = fromHash();
    go(first || chapters[0].slug, "none");
    cvRail(); cvSync();
    /* the browser jumps to #iii-xlvii on load; a chapter link opens on its art */
    var reset = function () { if (RP) { setMast(); queue(); return; } if (!userMoved && fromHash() && !editing()) window.scrollTo(0, 0); setMast(); queue(); };
    document.addEventListener("DOMContentLoaded", reset);
    window.addEventListener("load", function () { reset(); setTimeout(reset, 60); });
    done();
    }
  }
  function cvApply(man) { cvPriv = cvList(man); cvRail(); if (cur && cvHidden(cur)) go(cur.slug, "none"); else if (cur) { buildList(); render(); } cvSync(); }
  var cvLoaded = fetch("/edit/visibility.json", { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  if (cvWait) {
    /* list unknown: on a failed read every chapter stays hidden for non-Devin readers rather than showing a private one */
    cvLoaded.then(function (m) { cvPriv = cvList(m); }, function () { cvFail = true; }).then(function () { cvWait = false; root.classList.remove("jr-cv-wait"); cvBoot(); });
  } else {
    cvBoot();
    cvLoaded.then(function (m) { cvApply(m); }).catch(function () {});
  }

  /* Devin's toggle: one icon button beside the chapter pill (lock = private, eye = public). */
  var cvBtn = null, cvBusy = false;
  function cvSync() {
    if (!cvBtn) return;
    var ok = CV_DEVIN && !RP && cur && !cur.page && cvPriv !== null;
    cvBtn.hidden = !ok;
    if (!ok) return;
    var p = cvIsPriv(cur);
    cvBtn.innerHTML = p ? CV_LOCK : CV_EYE;
    cvBtn.classList.toggle("jr-cv-on", p);
    cvBtn.setAttribute("aria-pressed", p ? "true" : "false");
    cvBtn.setAttribute("aria-label", p ? "Private: make public" : "Public: make private");
    cvBtn.title = p ? "Private" : "Public";
  }
  function cvSay(msg, bad) {
    if (window.EloraeToast && !bad) { window.EloraeToast(msg); return; }
    var t = document.getElementById("jr-cv-msg");
    if (!t) { t = el("div", "jr-ui jr-cv-msg"); t.id = "jr-cv-msg"; t.setAttribute("role", "status"); t.setAttribute("data-ee-ui", "1"); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add("on");
    clearTimeout(cvSay.t); cvSay.t = setTimeout(function () { t.classList.remove("on"); }, 3000);
  }
  function cvSave(slug, makePriv, label) {
    var E = window.EloraeEdit;
    if (!E || !E.session || !E.session.get()) { cvSay("Connect GitHub to change chapter visibility", true); return Promise.resolve(); }
    var path = "edit/visibility.json";
    return E.retrySave(function () {
      return E.headSha("main").then(function (sha) {
        return E.getFile(path, sha).then(function (f) {
          var man = JSON.parse(f.text), all = man.journalChapters && typeof man.journalChapters === "object" ? man.journalChapters : {};
          var l = cvList(man).filter(function (x) { return x !== slug; });
          if (makePriv) l.push(slug);
          if (l.length) all[cvKey] = l; else delete all[cvKey];
          if (Object.keys(all).length) man.journalChapters = all; else delete man.journalChapters;
          var text = JSON.stringify(man, null, 2) + "\n";
          if (text === f.text) return { man: man, same: true };
          return E.commitFiles([{ path: path, text: text }], "Visibility: " + label + " \u2192 " + (makePriv ? "Devin only" : "everyone") + " via journal [edit-mode]", "main", sha)
            .then(function () { return { man: man }; });
        });
      });
    }).then(function (r) {
      cvPriv = cvList(r.man);
      buildList(); render(); cvSync();
      cvSay(label + (makePriv ? " is private" : " is public"));
    });
  }
  if (CV_DEVIN && !RP) {
    cvBtn = el("button", "jr-cv-btn"); cvBtn.type = "button"; cvBtn.hidden = true; cvBtn.setAttribute("data-ee-ui", "1");
    nav.appendChild(cvBtn);
    cvBtn.addEventListener("click", function () {
      if (cvBusy || !cur || cur.page) return;
      cvBusy = true; cvBtn.disabled = true;
      var ch = cur;
      cvSave(ch.slug, !cvIsPriv(ch), ch.label).catch(function (e) { cvSay((e && e.message) || "Could not save", true); })
        .then(function () { cvBusy = false; cvBtn.disabled = false; });
    });
    cvSync();
  }
})();

/* bx1 (D, Dec 13 2026: "Both boxed and matching"): on every two-piece journal entry the Summary and the Full
   Chronicle are each shown in a box. journal-rise.js marks the blocks of each range with runtime classes
   (jb-s / jb-c = Summary / Full Chronicle box, jb-top / jb-mid / jb-bot = piece of the box) and journal-rise.css
   draws the box piece by piece behind them. The classes are runtime only: they are taken off right before the
   editor starts (every edit entry goes through EloraeEditor.tryEnterEdit / startEdit), so the editor maps the
   page to its source without them and saves never contain them; they go back on when edit mode ends.
   The ranges are recomputed only when blocks are added, removed or moved in main.read (view mode), never on
   plain typing. Look of each box: the "jb1" block at the end of journal-rise.css. */
(function () {
  var main = document.querySelector("body.journal-rise main.read");
  if (!main || !main.querySelector("h3")) return;
  var root = document.documentElement;
  var CLS = ["jb-s", "jb-c", "jb-top", "jb-mid", "jb-bot"];
  function txt(n) { return (n.textContent || "").replace(/\s+/g, " ").trim(); }
  function editing() { return root.classList.contains("ee-editing"); }
  function clear() {
    Array.prototype.forEach.call(main.querySelectorAll(".jb-s, .jb-c"), function (n) { n.classList.remove.apply(n.classList, CLS); if (!n.getAttribute("class")) n.removeAttribute("class"); });
  }
  function build() {
    if (editing()) return;
    var kids = main.children, marks = [];
    function range(a, b, k) {
      while (b > a && kids[b].tagName !== "P" && !(kids[b].tagName === "H3" && !kids[b].classList.contains("ee-caption"))) b--;
      for (var i = a; i <= b; i++) marks.push([kids[i], k + (a === b ? " jb-top jb-bot" : i === a ? " jb-top" : i === b ? " jb-bot" : " jb-mid")]);
    }
    for (var i = 0; i < kids.length; i++) {
      if (kids[i].tagName !== "H3" || txt(kids[i]) !== "Summary") continue;
      var f = i + 1;
      while (f < kids.length && !/^H[12]$/.test(kids[f].tagName) && !(kids[f].tagName === "H3" && txt(kids[f]) === "Full Chronicle")) f++;
      if (f >= kids.length || kids[f].tagName !== "H3") continue;
      var e = f + 1;
      while (e < kids.length && !/^H[12]$/.test(kids[e].tagName)) e++;
      range(i, f - 1, "jb-s"); range(f, e - 1, "jb-c");
      i = e - 1;
    }
    /* only touch blocks whose marks changed */
    var want = new Map();
    marks.forEach(function (m) { want.set(m[0], m[1].split(" ")); });
    Array.prototype.forEach.call(main.querySelectorAll(".jb-s, .jb-c"), function (n) {
      if (!want.has(n)) { n.classList.remove.apply(n.classList, CLS); if (!n.getAttribute("class")) n.removeAttribute("class"); }
    });
    want.forEach(function (cs, n) {
      CLS.forEach(function (c) { var on = cs.indexOf(c) >= 0; if (n.classList.contains(c) !== on) n.classList.toggle(c, on); });
    });
  }
  /* take the marks off before the editor reads the page */
  function wrap(E) {
    if (!E || E.__jbWrapped) return;
    E.__jbWrapped = 1;
    ["tryEnterEdit", "startEdit"].forEach(function (fn) {
      var orig = E[fn];
      if (typeof orig !== "function") return;
      E[fn] = function () { try { if (!editing()) clear(); } catch (e) {} return orig.apply(this, arguments); };
    });
  }
  if (window.EloraeEditor) wrap(window.EloraeEditor);
  else {
    var held;
    try {
      Object.defineProperty(window, "EloraeEditor", { configurable: true, enumerable: true,
        get: function () { return held; },
        set: function (v) { held = v; try { wrap(v); } catch (e) {} } });
    } catch (e) { document.addEventListener("DOMContentLoaded", function () { wrap(window.EloraeEditor); }); }
  }
  build();
  var t = 0;
  function soon() { clearTimeout(t); t = setTimeout(build, 80); }
  new MutationObserver(function () { if (!editing()) soon(); }).observe(main, { childList: true });
  var wasEd = editing();
  new MutationObserver(function () {
    var now = editing();
    if (wasEd && !now) soon();
    if (!wasEd && now) clear(); /* safety net */
    wasEd = now;
  }).observe(root, { attributes: true, attributeFilter: ["class"] });
  window.addEventListener("elorae-content-swapped", soon);
})();
