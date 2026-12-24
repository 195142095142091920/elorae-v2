/* quote-jump.js: When arriving at a journal chapter from an Index article quote (?q=...),
   locate the exact passage in the chapter, switch out of Summary mode if needed,
   scroll directly to it, and highlight it with a warm gold accent. */
(function () {
  'use strict';
  var params = new URLSearchParams(window.location.search);
  var rawQ = params.get('q');
  if (!rawQ) return;

  function norm(s) {
    return String(s || '')
      .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
      .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/[^a-zA-Z0-9\s'-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function run() {
    var read = document.querySelector('main.read');
    if (!read) return;

    var needleFull = norm(rawQ);
    if (needleFull.length < 8) return;

    // Build descending candidate needles (full -> 80 chars -> 45 chars -> first 6 words)
    var words = needleFull.split(' ').filter(Boolean);
    var needles = [needleFull];
    if (needleFull.length > 80) needles.push(needleFull.slice(0, 80).trim());
    if (needleFull.length > 48) needles.push(needleFull.slice(0, 48).trim());
    if (words.length >= 6) needles.push(words.slice(0, 6).join(' '));
    if (words.length >= 6) needles.push(words.slice(-6).join(' '));

    var paras = Array.prototype.slice.call(read.querySelectorAll('p, blockquote'));
    var hit = null;

    // Prefer full-chronicle paragraphs (not inside summary box) first
    var ordered = paras.filter(function (p) { return !p.closest('.jr-sum, .jr-sum-box, [data-jr-mode="summary"]'); })
      .concat(paras.filter(function (p) { return !!p.closest('.jr-sum, .jr-sum-box, [data-jr-mode="summary"]'); }));

    for (var n = 0; n < needles.length && !hit; n++) {
      var nd = needles[n];
      if (!nd || nd.length < 10) continue;
      for (var i = 0; i < ordered.length; i++) {
        var txt = norm(ordered[i].textContent);
        if (txt.indexOf(nd) !== -1) {
          hit = ordered[i];
          break;
        }
      }
    }

    if (!hit) return;

    // If the user is currently in Summary mode and hit is in Full chronicle, switch to Full mode
    if (document.documentElement.classList.contains('jr-summary-on') && !hit.closest('.jr-sum, .jr-sum-box')) {
      var fullBtn = document.querySelector('[data-mode="full"], .jr-mode-btn[data-val="full"]');
      if (fullBtn) fullBtn.click();
      document.documentElement.classList.remove('jr-summary-on');
    }

    // Highlight the exact passage within the paragraph if contiguous, plus tasteful paragraph accent
    hit.classList.add('jr-quote-hit');

    // Scroll cleanly into the center of the viewport after layout settles
    setTimeout(function () {
      hit.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 180);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { setTimeout(run, 120); });
  } else {
    setTimeout(run, 120);
  }
})();
