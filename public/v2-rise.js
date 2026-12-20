/**
 * Elorae v2 Native Rise Engine (~3 KB)
 * Zero-waterfall, server-rendered Rise hero, slideshow, scroll veil, and hover prefetch.
 */
(() => {
  'use strict';

  const root = document.documentElement;
  const stage = document.querySelector('.jr-stage');
  const hero = document.querySelector('.jr-hero');
  const nav = document.querySelector('.jr-nav');
  const cap = document.querySelector('.jr-cap');
  const capUI = document.querySelector('.jr-capctl');
  const cue = document.querySelector('.jr-cue');
  const main = document.querySelector('main.read');
  if (!stage || !hero || !main) return;

  // 1. Measure masthead height once and on resize
  const mast = document.querySelector('.mast');
  const syncMast = () => {
    const b = mast ? Math.max(0, Math.round(mast.getBoundingClientRect().bottom)) : 0;
    root.style.setProperty('--jr-mast', `${b}px`);
  };
  syncMast();
  window.addEventListener('resize', syncMast, { passive: true });

  const veil = stage.querySelector('.jr-veil');
  const topfade = document.querySelector('.jr-topfade');

  // 1b. Apply v1 jb-s (Summary) and jb-c (Full Chronicle / standalone entry) dark frame boxes cleanly
  const isVisibleBlock = el => {
    if (el.tagName === 'FIGURE') return false;
    if (el.tagName === 'H6' && el.previousElementSibling?.tagName === 'FIGURE') return false;
    if (el.tagName === 'HR' && (el.nextElementSibling?.tagName === 'FIGURE' || el.previousElementSibling?.tagName === 'H6')) return false;
    return true;
  };
  const kids = [...main.children].filter(isVisibleBlock);
  const markBox = (els, cls) => {
    els.forEach((el, i) => {
      el.classList.add(cls);
      if (i === 0) el.classList.add('jb-top');
      if (i === els.length - 1) el.classList.add('jb-bot');
      if (i > 0 && i < els.length - 1) el.classList.add('jb-mid');
    });
  };
  let mode = '';
  const sumEls = [];
  const chronEls = [];
  for (const el of kids) {
    if (el.tagName === 'H3') {
      const txt = el.textContent?.trim().toLowerCase() || '';
      if (txt === 'summary') { mode = 's'; sumEls.push(el); continue; }
      if (txt === 'full chronicle') { mode = 'c'; chronEls.push(el); continue; }
    }
    if (mode === 's') sumEls.push(el);
    else if (mode === 'c') chronEls.push(el);
  }
  if (sumEls.length) markBox(sumEls, 'jb-s');
  if (chronEls.length) markBox(chronEls, 'jb-c');
  if (!sumEls.length && !chronEls.length) {
    const bodyEls = kids.filter(el => el.tagName !== 'H2');
    if (bodyEls.length) markBox(bodyEls, 'jb-c');
  }

  // 2. Scroll-driven veil & hero fade (single rAF tick, zero layout thrash)
  let ticking = false;
  const updateScroll = () => {
    ticking = false;
    const vh = window.innerHeight || 900;
    const y = window.scrollY || 0;
    const t = Math.max(0, Math.min(1, y / (vh * 0.72)));
    if (veil) veil.style.opacity = (t * 0.85).toFixed(3);
    if (topfade) topfade.style.opacity = Math.min(1, t * 1.4).toFixed(3);
    hero.style.opacity = (1 - Math.min(1, t * 1.35)).toFixed(3);
    if (cap) cap.style.opacity = '0.92';
    if (capUI) capUI.style.opacity = (1 - Math.min(1, t * 1.4)).toFixed(3);
  };
  window.addEventListener(
    'scroll',
    () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(updateScroll);
      }
    },
    { passive: true }
  );
  updateScroll();

  // 3. Scroll-to-read cue
  cue?.addEventListener('click', () => {
    main.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  // 4. Dropdown pill auto-width (single probe, static arrows) & click-outside close
  const dd = nav?.querySelector('.jr-dd');
  if (nav && dd) {
    const labels = [...dd.querySelectorAll('.jr-list a:not(.jr-pj)')].map(a => a.textContent?.trim() || '');
    if (labels.length) {
      const probe = document.createElement('div');
      probe.className = 'jr-probe';
      for (const t of labels) {
        const s = document.createElement('span');
        s.textContent = t;
        probe.appendChild(s);
      }
      nav.appendChild(probe);
      let maxW = 0;
      for (const el of probe.children) maxW = Math.max(maxW, el.getBoundingClientRect().width);
      probe.remove();
      if (maxW) nav.style.setProperty('--jr-slw', `${Math.ceil(maxW)}px`);
    }
    document.addEventListener('click', e => {
      if (dd.open && !dd.contains(e.target)) dd.open = false;
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && dd.open) dd.open = false;
    });
  }

  // 5. Hover prefetch for prev/next chapter arrows (instant navigation)
  const prefetched = new Set();
  const prefetch = url => {
    if (!url || prefetched.has(url)) return;
    prefetched.add(url);
    const link = document.createElement('link');
    link.rel = 'prefetch';
    link.href = url;
    document.head.appendChild(link);
  };
  for (const a of document.querySelectorAll('.jr-arrow[href], .jr-foot a[href]')) {
    a.addEventListener('pointerenter', () => prefetch(a.getAttribute('href')), { passive: true });
  }

  // 6. Multi-slide hero art cycling + caption hover/tap switcher (matches v1 jr7)
  let slides = [];
  try {
    slides = JSON.parse(stage.dataset.slides || '[]');
  } catch {}

  if (cap) {
    root.classList.add('jr-capfx-t');
    let hideT = 0;
    const setCapFx = on => {
      clearTimeout(hideT);
      if (on) {
        root.classList.add('jr-capfx');
        if (capUI && slides.length > 1) {
          root.style.setProperty('--jr-caph', `${Math.round(cap.getBoundingClientRect().height || 20)}px`);
          capUI.classList.add('on');
        }
      } else {
        hideT = setTimeout(() => {
          root.classList.remove('jr-capfx');
          capUI?.classList.remove('on');
        }, 160);
      }
    };
    cap.classList.add('jr-cap-live');
    cap.addEventListener('pointerenter', () => setCapFx(true));
    cap.addEventListener('pointerleave', () => setCapFx(false));
    cap.addEventListener('click', () => setCapFx(!root.classList.contains('jr-capfx')));
    capUI?.addEventListener('pointerenter', () => setCapFx(true));
    capUI?.addEventListener('pointerleave', () => setCapFx(false));
  }

  if (slides.length > 1) {
    const imgs = [...stage.querySelectorAll('img.jr-art')];
    const dots = capUI?.querySelector('.jr-cdots');
    const cPrev = capUI?.querySelector('[data-dir="-1"]');
    const cNext = capUI?.querySelector('[data-dir="1"]');
    let cur = 0;
    let front = 0;
    let timer = 0;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const renderDots = () => {
      if (!dots) return;
      dots.innerHTML = slides
        .map((_, i) => `<button type="button" class="jr-cd${i === cur ? ' on' : ''}" aria-label="Slide ${i + 1}"></button>`)
        .join('');
      dots.querySelectorAll('button').forEach((btn, i) => btn.addEventListener('click', () => go(i)));
    };

    const go = idx => {
      cur = (idx + slides.length) % slides.length;
      const next = 1 - front;
      const img = imgs[next];
      const item = slides[cur];
      if (img && item) {
        img.src = item.src;
        img.decode?.().catch(() => {}).finally(() => {
          img.classList.add('on');
          imgs[front]?.classList.remove('on');
          front = next;
        });
      }
      if (cap) cap.textContent = item?.caption || '';
      renderDots();
      if (!reduced) {
        clearTimeout(timer);
        timer = setTimeout(() => go(cur + 1), 10000);
      }
    };

    renderDots();
    cPrev?.addEventListener('click', () => go(cur - 1));
    cNext?.addEventListener('click', () => go(cur + 1));
    if (!reduced) timer = setTimeout(() => go(1), 10000);
  }
})();
