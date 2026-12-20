/* Article hero art carousel: arrows cycle the hero art; hovering reveals thumbnails. art11: interval from class jr-cycle-N.
   art9: any number of arts (the thumbnail row wraps when long), re-runnable
   (window.EloraeArtSwap.init() after the hero is rebuilt in place, e.g. by edit mode), and
   paused while the page is being edited. */
(function () {
  var cur = 0, btns = [], hero = null, bound = false;
  /* art10: the hero art cycles on its own every 10s with a soft crossfade (one art = nothing to cycle). Any manual
     pick (thumbnail, arrow, key, swipe) restarts the 10s; hovering the switcher, a hidden tab, edit mode, the
     "whole picture" fit view and reduced motion all pause it. */
  var AUTO_MS = 10000, XFADE_MS = 1100, autoT = 0, xf = 0, hovering = false;
  var reduceMQ = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  function editing() { return document.documentElement.classList.contains("ee-editing"); }
  function dropFade() { xf++; Array.prototype.forEach.call(document.querySelectorAll(".art-hero > img.art-xfade"), function (n) { n.remove(); }); }
  function show(i, keepFade) {
    if (!btns.length || !hero) return;
    if (!keepFade) dropFade();
    schedule();
    cur = (i + btns.length) % btns.length;
    var b = btns[cur];
    hero.src = b.getAttribute("data-src");
    hero.alt = b.getAttribute("data-alt") || hero.alt;
    hero.style.objectPosition = b.getAttribute("data-pos") || "";
    btns.forEach(function (o, n) { o.classList.toggle("on", n === cur); o.setAttribute("aria-pressed", n === cur ? "true" : "false"); });
  }
  /* art11 (D, Dec 8 2026): the interval is set in edit mode (the art panel's Cycle) as class jr-cycle-N on the hero:
     N seconds, 0 = off; none = 10s */
  function interval() {
    var box = document.querySelector("section.art-hero"), m = box && /(?:^|\s)jr-cycle-(\d{1,3})(?:\s|$)/.exec(box.className || "");
    return m ? Math.min(600, Number(m[1])) * 1000 : AUTO_MS;
  }
  function schedule() {
    clearTimeout(autoT); autoT = 0;
    if (btns.length < 2) return;
    var ms = interval();
    if (ms > 0) autoT = setTimeout(tick, ms);
  }
  function tick() {
    autoT = 0;
    var box = hero && hero.parentNode;
    if (!box || btns.length < 2) return;
    if (document.hidden || editing() || hovering || box.classList.contains("art-fit-full") || document.documentElement.classList.contains("ee-editing")) { schedule(); return; }
    var n = (cur + 1) % btns.length, src = btns[n].getAttribute("data-src");
    if (reduceMQ.matches) { show(n); return; }
    var token = ++xf, ov = new Image();
    ov.className = "art-xfade"; ov.alt = ""; ov.setAttribute("aria-hidden", "true"); ov.setAttribute("data-ee-ui", "1"); ov.decoding = "async";
    ov.style.objectPosition = btns[n].getAttribute("data-pos") || "";
    ov.style.cssText += ";opacity:0;pointer-events:none;transition:opacity " + XFADE_MS + "ms ease"; /* inline: no stylesheet change needed; .art-hero img already fills the hero */
    ov.onload = function () {
      if (token !== xf || !hero || !hero.isConnected || editing()) { ov.remove(); return; }
      hero.parentNode.insertBefore(ov, hero.nextSibling);
      void ov.offsetWidth; ov.style.opacity = "1"; ov.classList.add("on");
      setTimeout(function () {
        if (token !== xf) return;
        if (editing()) { dropFade(); return; }
        var fin = function () { if (token === xf) { ov.remove(); } };
        hero.addEventListener("load", fin, { once: true }); setTimeout(fin, 250);
        show(n, true); /* the new art under the fading layer; the layer is removed once the hero has it */
      }, XFADE_MS);
    };
    ov.onerror = function () { if (token === xf) show(n); };
    ov.src = src;
  }
  function init() {
    hero = document.querySelector(".art-hero > img");
    btns = Array.prototype.slice.call(document.querySelectorAll(".art-swap-thumbs button"));
    if (!hero || !btns.length) { btns = []; return; }
    cur = Math.max(0, btns.findIndex(function (b) { return b.classList.contains("on"); }));
    btns.forEach(function (b, n) {
      if (b.__eaSwap) return;
      b.__eaSwap = true;
      b.addEventListener("click", function () { if (!editing()) show(btns.indexOf(b)); });
    });
    var thumbs = document.querySelector(".art-swap-thumbs");
    if (thumbs && btns.length > 6) { thumbs.style.flexWrap = "wrap"; thumbs.style.justifyContent = "flex-end"; thumbs.style.maxWidth = "min(560px, calc(100vw - 56px))"; }
    var prev = document.querySelector(".art-swap .art-prev");
    var next = document.querySelector(".art-swap .art-next");
    if (prev && !prev.__eaSwap) { prev.__eaSwap = true; prev.addEventListener("click", function () { if (!editing()) show(cur - 1); }); }
    if (next && !next.__eaSwap) { next.__eaSwap = true; next.addEventListener("click", function () { if (!editing()) show(cur + 1); }); }
    bindTouch();
    var sw = document.querySelector(".art-swap");
    if (sw && !sw.__eaAuto) { sw.__eaAuto = true; sw.addEventListener("mouseenter", function () { hovering = true; }); sw.addEventListener("mouseleave", function () { hovering = false; schedule(); }); }
    schedule();
    if (bound) return;
    bound = true;
    document.addEventListener("visibilitychange", function () { if (!document.hidden) schedule(); });
    /* Keyboard: ←/→ cycle hero arts (skip when typing in a field, or while editing). */
    document.addEventListener("keydown", function (e) {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      if (!btns.length || editing() || e.altKey || e.ctrlKey || e.metaKey) return;
      var t = e.target;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      e.preventDefault();
      show(e.key === "ArrowLeft" ? cur - 1 : cur + 1);
    });
  }
  function bindTouch() {
    /* Phone swipe on the hero art (horizontal, not chrome). */
    var heroBox = document.querySelector(".art-hero");
    if (!heroBox || heroBox.__eaSwap) return;
    heroBox.__eaSwap = true;
    var start = null;
    var MIN = 48;
    function phone() {
      return window.innerWidth <= 800 || window.matchMedia("(pointer: coarse)").matches;
    }
    function inChrome(el) {
      return !!(el && el.closest && el.closest(".art-swap, .art-index, .topbar, .mast, button, a, input"));
    }
    if (heroBox) {
      heroBox.addEventListener("touchstart", function (e) {
        if (!btns.length || editing() || !phone() || e.touches.length !== 1) { start = null; return; }
        if (inChrome(e.target)) { start = null; return; }
        var t = e.touches[0];
        start = { x: t.clientX, y: t.clientY, t: Date.now() };
      }, { passive: true });
      heroBox.addEventListener("touchmove", function (e) {
        if (!start || e.touches.length !== 1) return;
        var t = e.touches[0];
        var dx = t.clientX - start.x;
        var dy = t.clientY - start.y;
        if (Math.abs(dx) > 24 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          if (e.cancelable) e.preventDefault();
        }
      }, { passive: false });
      heroBox.addEventListener("touchend", function (e) {
        if (!start) return;
        var t = e.changedTouches[0];
        var dx = t.clientX - start.x;
        var dy = t.clientY - start.y;
        var dt = Date.now() - start.t;
        start = null;
        if (!phone()) return;
        if (dt > 700) return;
        if (Math.abs(dx) < MIN) return;
        if (Math.abs(dx) < Math.abs(dy) * 1.25) return;
        show(dx < 0 ? cur + 1 : cur - 1);
      }, { passive: true });
    }
  }
  window.EloraeArtSwap = { init: init, show: function (i) { show(i); }, count: function () { return btns.length; } };
  init();
})();
