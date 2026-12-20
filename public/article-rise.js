/* article-rise.js (ar1): scroll values for the article Rise view (see article-rise.css). Sets two custom properties on <html>:
   --ar-hero (1 -> 0 over the first third of a screen: the title and switcher fade out) and --ar-veil (0 -> .72 over three quarters
   of a screen: the art darkens behind the rising text), and html.ar-past once the hero has faded. No DOM is touched in view mode.
   ar2 (D, Dec 8 2026): the Rise view is also the edit view. In edit mode the scroll values keep running (the text is edited where
   it is read, over the darkening art) and an art button (the journals' control) sits at the top of the page; it opens the hero's
   art: thumbnails in cycle order (click = show it in the hero, drag or the arrows = reorder, x = remove, + = add from the Gallery,
   star = the opening art, which is also the Index card art), the selected picture's caption, and the cycle interval (class
   jr-cycle-N on the hero; none = 10s, 0 = off). It drives the editor's hero art set (EloraeEditor.heroArts), so the save writes
   the site's own switcher markup as before. Everything built here is data-ee-ui and outside main.art-body. */
(function () {
  "use strict";
  var r = document.documentElement, raf = 0;
  if (!/^\/articles\//.test(location.pathname)) return;
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function run() {
    raf = 0;
    var y = window.scrollY || window.pageYOffset || 0, h = window.innerHeight || 1, k = clamp(y / (h * 0.34));
    r.style.setProperty("--ar-hero", (1 - k).toFixed(3));
    r.style.setProperty("--ar-veil", (clamp(y / (h * 0.75)) * 0.72).toFixed(3));
    r.classList.toggle("ar-past", k >= 1);
    if (apOn) place();
  }
  function queue() { if (!raf) raf = requestAnimationFrame(run); }
  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", queue);
  window.addEventListener("load", queue);
  document.addEventListener("DOMContentLoaded", queue);

  /* ---------- ar2: the art button and panel (edit mode) ---------- */
  var apOn = false, bar = null, btn = null, ap = null, strip = null, sel = null, capl = null, apCur = 0, drag = -1;
  var CYCLES = [0, 5, 8, 10, 15, 20, 30, 60];
  var ARROW_L = '<svg viewBox="0 0 12 20" aria-hidden="true"><path d="M10 2 2 10l8 8"/></svg>';
  var ARROW_R = '<svg viewBox="0 0 12 20" aria-hidden="true"><path d="m2 2 8 8-8 8"/></svg>';
  var ICON_ART = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m4.5 17.5 5-5 4 4 2.5-2.5 3.5 3.5"/></svg>';
  var ICON_X = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8"/></svg>';
  var ICON_PLUS = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10"/></svg>';
  function editing() { return r.classList.contains("ee-editing"); }
  function H() { var E = window.EloraeEditor; return E && E.heroArts && E.heroArts.ready() ? E.heroArts : null; }
  function mk(tag, cls, html) { var n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; n.setAttribute("data-ee-ui", "1"); return n; }
  function build() {
    if (bar) return;
    bar = mk("div", "ar-ednav");
    btn = mk("button", "jr-apbtn", ICON_ART + '<span class="jr-apn"></span>');
    btn.type = "button"; btn.setAttribute("aria-haspopup", "dialog"); btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-label", "Art"); btn.title = "Art";
    bar.appendChild(btn);
    ap = mk("div", "jr-ap ar-ap"); ap.setAttribute("role", "dialog"); ap.setAttribute("aria-label", "Art");
    ap.innerHTML = '<div class="jr-ap-strip" role="list"></div>' +
      '<div class="ar-ap-capl" role="textbox" aria-label="Caption of the selected art" spellcheck="true"></div>' +
      '<div class="jr-ap-row">' +
      '<button type="button" class="jr-ap-b" data-ap="left" aria-label="Move earlier in the cycle" title="Move earlier">' + ARROW_L + '</button>' +
      '<button type="button" class="jr-ap-b" data-ap="right" aria-label="Move later in the cycle" title="Move later">' + ARROW_R + '</button>' +
      '<button type="button" class="jr-ap-b ar-ap-star" data-ap="main" aria-label="Open the page on this art (also the Index card art)" title="Opening art">\u2606</button>' +
      '<button type="button" class="jr-ap-b jr-ap-del" data-ap="del" aria-label="Remove from the art" title="Remove">' + ICON_X + '</button>' +
      '<span class="jr-ap-sp"></span>' +
      '<label class="jr-ap-cyc" title="Cycle"><span>Cycle</span><select aria-label="Cycle interval">' + CYCLES.map(function (n) { return '<option value="' + n + '">' + (n ? n + "s" : "Off") + "</option>"; }).join("") + '</select></label>' +
      '</div>';
    strip = ap.querySelector(".jr-ap-strip"); sel = ap.querySelector("select"); capl = ap.querySelector(".ar-ap-capl");
    capl.setAttribute("contenteditable", "plaintext-only");
    if (capl.contentEditable !== "plaintext-only") capl.setAttribute("contenteditable", "true");
    document.body.appendChild(bar); document.body.appendChild(ap);
    btn.addEventListener("click", function () { setAp(!apOn); });
    ap.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("button"); if (!b || !ap.contains(b)) return;
      var h = H(); if (!h) return;
      var act = b.getAttribute("data-ap"), n = h.list().length;
      if (act === "add") h.add();
      else if (act === "left" && apCur > 0) { h.move(apCur, apCur - 1); apCur--; h.show(apCur); }
      else if (act === "right" && apCur < n - 1) { h.move(apCur, apCur + 1); apCur++; h.show(apCur); }
      else if (act === "main") h.setMain(apCur);
      else if (act === "del") { h.remove(apCur); apCur = Math.min(apCur, h.list().length - 1); h.show(apCur); }
      else if (b.classList.contains("jr-ap-th")) { apCur = Number(b.getAttribute("data-i")); h.show(apCur); }
      render();
    });
    sel.addEventListener("change", function () { var h = H(); if (h) h.setCycle(Number(sel.value)); });
    capl.addEventListener("input", function () { var h = H(); if (h) h.setAlt(apCur, capl.textContent.replace(/[\r\n]+/g, " ")); });
    capl.addEventListener("keydown", function (e) { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); capl.blur(); } });
    capl.addEventListener("paste", function (e) {
      e.preventDefault();
      var t = ((e.clipboardData || window.clipboardData).getData("text/plain") || "").replace(/\s+/g, " ").trim();
      document.execCommand("insertText", false, t);
    });
    capl.addEventListener("blur", function () { render(true); });
    strip.addEventListener("dragstart", function (e) {
      var b = e.target.closest && e.target.closest(".jr-ap-th:not(.jr-ap-add)"); if (!b) return;
      drag = Number(b.getAttribute("data-i")); b.classList.add("jr-drag");
      try { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", "ar-art"); } catch (x) {}
    });
    strip.addEventListener("dragover", function (e) {
      if (drag < 0) return;
      var b = e.target.closest && e.target.closest(".jr-ap-th:not(.jr-ap-add)"); if (!b) return;
      e.preventDefault();
      Array.prototype.forEach.call(strip.querySelectorAll(".jr-drop"), function (x) { if (x !== b) x.classList.remove("jr-drop"); });
      b.classList.add("jr-drop");
    });
    strip.addEventListener("drop", function (e) {
      if (drag < 0) return;
      var b = e.target.closest && e.target.closest(".jr-ap-th:not(.jr-ap-add)"); e.preventDefault();
      var from = drag, h = H(); drag = -1;
      if (!b || !h) return;
      var to = Number(b.getAttribute("data-i"));
      if (to !== from) { h.move(from, to); apCur = to; h.show(apCur); render(); }
    });
    strip.addEventListener("dragend", function () { drag = -1; Array.prototype.forEach.call(strip.querySelectorAll(".jr-drag, .jr-drop"), function (x) { x.classList.remove("jr-drag", "jr-drop"); }); });
    document.addEventListener("pointerdown", function (e) {
      if (!apOn || ap.contains(e.target) || btn.contains(e.target) || (e.target.closest && e.target.closest("#ee-panel"))) return;
      setAp(false);
    }, true);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && apOn) { setAp(false); btn.focus(); } });
  }
  function thumb(a) {
    var s = a.url || a.src || "";
    if (!a.pending && window.eloraeImg && /^\/?assets\//.test(String(s).replace(/^\//, ""))) return window.eloraeImg("/" + String(s).replace(/^\//, ""), 240);
    return s;
  }
  function render(force) {
    var h = H(); if (!bar) return;
    var on = !!h && editing();
    bar.classList.toggle("on", on);
    if (!on) { setAp(false); return; }
    var list = h.list(), n = list.length, main = h.main();
    if (apCur >= n) apCur = Math.max(0, n - 1);
    var shown = h.shown(); if (shown >= 0 && shown < n && document.activeElement !== capl) apCur = shown;
    btn.querySelector(".jr-apn").textContent = n ? String(n) : "";
    btn.setAttribute("aria-label", "Art (" + n + ")");
    var sig = list.map(function (a) { return (a.url || a.src) + "\u0001" + a.alt; }).join("\u0002") + "|" + main;
    if (force || strip.getAttribute("data-sig") !== sig) {
      strip.setAttribute("data-sig", sig);
      strip.textContent = "";
      list.forEach(function (a, i) {
        var b = mk("button", "jr-ap-th"); b.type = "button"; b.draggable = true; b.setAttribute("role", "listitem"); b.setAttribute("data-i", String(i));
        b.setAttribute("aria-label", "Art " + (i + 1) + " of " + n + (i === main ? ", opening art" : "") + (a.alt ? ": " + a.alt : "")); b.title = a.alt || "";
        var im = document.createElement("img"); im.alt = ""; im.draggable = false; im.decoding = "async";
        im.onerror = function () { im.onerror = null; im.src = a.url || a.src; };
        im.src = thumb(a);
        var num = document.createElement("span"); num.className = "jr-ap-num"; num.textContent = i === main ? "\u2605" : String(i + 1);
        b.appendChild(im); b.appendChild(num);
        strip.appendChild(b);
      });
      var add = mk("button", "jr-ap-th jr-ap-add", ICON_PLUS); add.type = "button"; add.setAttribute("data-ap", "add");
      add.setAttribute("aria-label", "Add art from the Gallery"); add.title = "Add from the Gallery";
      strip.appendChild(add);
    }
    Array.prototype.forEach.call(strip.querySelectorAll(".jr-ap-th[data-i]"), function (b, k) { var o = k === apCur; b.classList.toggle("on", o); b.setAttribute("aria-current", o ? "true" : "false"); });
    ap.querySelector('[data-ap="left"]').disabled = !n || apCur === 0;
    ap.querySelector('[data-ap="right"]').disabled = !n || apCur >= n - 1;
    ap.querySelector('[data-ap="del"]').disabled = n < 2; /* an article keeps at least one art (as before) */
    var star = ap.querySelector('[data-ap="main"]'), isMain = apCur === main;
    star.textContent = isMain ? "\u2605" : "\u2606"; star.classList.toggle("on", isMain); star.setAttribute("aria-pressed", isMain ? "true" : "false");
    star.disabled = !n;
    if (document.activeElement !== capl) capl.textContent = list[apCur] ? list[apCur].alt : "";
    var c = String(h.cycle());
    if (!sel.querySelector('option[value="' + c + '"]')) { var o = document.createElement("option"); o.value = c; o.textContent = c + "s"; sel.appendChild(o); }
    sel.value = c; sel.disabled = n < 2;
    place();
  }
  function place() {
    if (!bar) return;
    /* under the mast, and under the phone's Categories row when it is on screen */
    var mb = 0;
    Array.prototype.forEach.call(document.querySelectorAll(".mast, #section-bar"), function (n) {
      var q = n.getBoundingClientRect(); if (q.height && q.top < 200 && q.bottom > 0 && getComputedStyle(n).display !== "none") mb = Math.max(mb, Math.round(q.bottom));
    });
    mb = Math.min(mb, 260);
    var main = document.querySelector("main.art-body"), mr = main ? main.getBoundingClientRect() : null;
    var cx = mr && mr.width ? Math.round(mr.left + mr.width / 2) : Math.round(window.innerWidth / 2);
    bar.style.top = (mb + 16) + "px"; bar.style.left = cx + "px";
    if (apOn) { var b = btn.getBoundingClientRect(); ap.style.top = Math.round(b.bottom + 10) + "px"; ap.style.left = Math.max(8 + ap.offsetWidth / 2, Math.min(window.innerWidth - 8 - ap.offsetWidth / 2, cx)) + "px"; }
  }
  function setAp(on) {
    if (!ap) return;
    apOn = !!on && editing() && !!H();
    ap.classList.toggle("on", apOn); btn.setAttribute("aria-expanded", apOn ? "true" : "false");
    if (apOn) render(true);
  }
  window.addEventListener("ee-arts-change", function () { render(); });
  var was = editing();
  function sync() {
    var now = editing();
    queue();
    if (now === was && !(now && !bar)) return;
    was = now;
    if (now) {
      /* the editor sets up its art set right as edit mode starts */
      var tries = 0;
      (function wait() { if (H()) { build(); render(true); return; } if (++tries < 40 && editing()) setTimeout(wait, 50); })();
    } else if (bar) { setAp(false); bar.classList.remove("on"); }
  }
  new MutationObserver(sync).observe(r, { attributes: true, attributeFilter: ["class"] });
  run();
})();
