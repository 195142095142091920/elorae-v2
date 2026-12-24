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
      if (txt.startsWith('full chronicle')) { mode = 'c'; chronEls.push(el); continue; }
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

  let capHover = false;
  const syncCapUI = () => {
    if (!capUI) return;
    const atTop = (window.scrollY || 0) < 60;
    capUI.classList.toggle('on', atTop || capHover);
  };

  const progBar = document.querySelector('.jr-prog > span');
  const posKey = `elorae-pos:${location.pathname}`;
  let lastY = window.scrollY || 0;
  let saveT = 0;

  // 2. Scroll-driven veil, hero fade, 1.5px reading progress, auto-dim nav, & saved position
  let ticking = false;
  const updateScroll = () => {
    ticking = false;
    const vh = window.innerHeight || 900;
    const y = window.scrollY || 0;
    const maxY = Math.max(1, document.documentElement.scrollHeight - vh);
    const ratio = Math.max(0, Math.min(1, y / maxY));
    const t = Math.max(0, Math.min(1, y / (vh * 0.72)));
    root.style.setProperty('--jr-t', t.toFixed(3));
    const hasFront = hero.classList.contains('has-cover') && !['plate', 'off'].includes(root.getAttribute('data-rc') || '');
    if (hasFront) {
      // Hysteresis threshold triggers a silky choreographed cinema morph instead of choppy pixel-scrubbing
      if (y > 32) root.classList.add('jr-morphed');
      else if (y < 14) root.classList.remove('jr-morphed');
      // Sweet-spot hold plateau: Frontispiece stays at full opacity until 64% vh, then fades smoothly into prose
      const fade = Math.max(0, Math.min(1, (y - vh * 0.64) / (vh * 0.36)));
      hero.style.opacity = (1 - fade).toFixed(3);
      if (veil) veil.style.opacity = Math.max(y > 32 ? 0.52 : 0, t * 0.85).toFixed(3);
    } else {
      root.classList.remove('jr-morphed');
      hero.style.opacity = (1 - Math.min(1, t * 1.35)).toFixed(3);
      if (veil) veil.style.opacity = (t * 0.85).toFixed(3);
    }
    if (topfade) topfade.style.opacity = Math.min(1, t * 1.4).toFixed(3);
    const isMobile = window.innerWidth <= 800;
    if (cap) {
      const hasCap = Boolean(cap.textContent?.trim());
      if (isMobile) {
        const capOp = hasCap ? Math.max(0, 1 - t * 2.2) : 0;
        cap.style.opacity = capOp > 0.02 ? (capOp * 0.92).toFixed(3) : '0';
        cap.style.pointerEvents = capOp > 0.15 ? 'auto' : 'none';
      } else {
        cap.style.opacity = hasCap ? '0.92' : '0';
        cap.style.pointerEvents = hasCap ? 'auto' : 'none';
      }
    }
    if (progBar) progBar.style.transform = `scaleX(${ratio.toFixed(4)})`;

    // Auto-dim top chrome while reading downward past the hero
    const dy = y - lastY;
    if (y < vh * 0.55) {
      root.classList.remove('jr-dim');
    } else if (dy > 8) {
      root.classList.add('jr-dim');
    } else if (dy < -12) {
      root.classList.remove('jr-dim');
    }
    lastY = y;

    // Save reading progress per chapter (debounced)
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      try {
        if (ratio > 0.08 && ratio < 0.94) localStorage.setItem(posKey, ratio.toFixed(4));
        else if (ratio >= 0.94) localStorage.removeItem(posKey);
      } catch {}
    }, 350);

    syncCapUI();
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

  // 3. Scroll-to-read cue, minimal Summary / Full jump buttons, & Resume pill
  cue?.addEventListener('click', () => {
    main.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  hero.querySelectorAll('.jr-cue-btn[data-jump]').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.getAttribute('data-jump') || '');
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      else main.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
  try {
    const savedRatio = parseFloat(localStorage.getItem(posKey) || '0');
    const cueRow = hero.querySelector('.jr-cue-row');
    if (savedRatio > 0.08 && savedRatio < 0.94 && cueRow) {
      const rBtn = document.createElement('button');
      rBtn.type = 'button';
      rBtn.className = 'jr-cue-btn jr-resume';
      rBtn.textContent = 'Resume';
      rBtn.addEventListener('click', () => {
        const vh = window.innerHeight || 900;
        const maxY = Math.max(1, document.documentElement.scrollHeight - vh);
        window.scrollTo({ top: Math.round(savedRatio * maxY), behavior: 'smooth' });
      });
      cueRow.appendChild(rBtn);
    }
  } catch {}

  // 3b. Minimal Aa reader control (size + surface)
  const aaBtn = document.getElementById('jr-aa-btn');
  const aaPop = document.getElementById('jr-aa-pop');
  if (aaBtn && aaPop) {
    const syncAA = () => {
      const rf = root.getAttribute('data-rf') || 'md';
      const rt = root.getAttribute('data-rt') || 'obsidian';
      const rc = root.getAttribute('data-rc') || 'front';
      aaPop.querySelectorAll('[data-rf]').forEach(b => b.classList.toggle('on', b.getAttribute('data-rf') === rf));
      aaPop.querySelectorAll('[data-rt]').forEach(b => b.classList.toggle('on', b.getAttribute('data-rt') === rt));
      aaPop.querySelectorAll('[data-rc]').forEach(b => b.classList.toggle('on', b.getAttribute('data-rc') === rc));
    };
    const setOpen = open => {
      aaPop.hidden = !open;
      aaBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    syncAA();
    aaBtn.addEventListener('click', e => { e.stopPropagation(); setOpen(aaPop.hidden); });
    aaPop.addEventListener('click', e => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const rf = btn.getAttribute('data-rf');
      const rt = btn.getAttribute('data-rt');
      const rc = btn.getAttribute('data-rc');
      try {
        if (rf) { root.setAttribute('data-rf', rf); localStorage.setItem('elorae-rf', rf); }
        if (rt) { root.setAttribute('data-rt', rt); localStorage.setItem('elorae-rt', rt); }
        if (rc) { root.setAttribute('data-rc', rc); localStorage.setItem('elorae-rc', rc); }
      } catch {}
      syncAA();
    });
    document.addEventListener('click', e => {
      if (!aaPop.hidden && !aaPop.contains(e.target) && e.target !== aaBtn) setOpen(false);
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !aaPop.hidden) setOpen(false);
    });
  }

  // 3c. Minimal Chapter Covers Grid modal (lazy-loaded on click)
  const covBtn = document.getElementById('jr-covers-btn');
  const covModal = document.getElementById('jr-covers-modal');
  const covClose = document.getElementById('jr-covers-close');
  const covTabs = document.getElementById('jr-covers-tabs');
  const covSortBtn = document.getElementById('jr-covers-sort');
  const covViews = document.getElementById('jr-covers-views');
  const covGrid = document.getElementById('jr-covers-grid');
  if (covBtn && covModal && covGrid) {
    let covItems = null;
    let covGroup = 'All';
    let covView = 'grid';
    let covSort = 'newest';
    try {
      covView = localStorage.getItem('elorae-cov-view') || 'grid';
      covSort = localStorage.getItem('elorae-cov-sort') || 'newest';
    } catch {}
    const syncSortBtn = () => {
      if (!covSortBtn) return;
      covSortBtn.innerHTML = covSort === 'oldest' ? 'Oldest &uarr;' : 'Newest &darr;';
    };
    syncSortBtn();
    covSortBtn?.addEventListener('click', () => {
      covSort = covSort === 'newest' ? 'oldest' : 'newest';
      try { localStorage.setItem('elorae-cov-sort', covSort); } catch {}
      syncSortBtn();
      renderCovers();
    });
    const applyCovView = v => {
      covView = v === 'shelf' ? 'shelf' : 'grid';
      covModal.classList.toggle('is-shelf', covView === 'shelf');
      covViews?.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === covView));
      try { localStorage.setItem('elorae-cov-view', covView); } catch {}
    };
    applyCovView(covView);
    covViews?.querySelectorAll('[data-view]').forEach(b => {
      b.addEventListener('click', () => applyCovView(b.dataset.view));
    });
    window.addEventListener('wheel', e => {
      if (covView !== 'shelf' || covModal.hidden) return;
      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (!delta) return;
      e.preventDefault();
      covGrid.scrollLeft += delta * 1.6;
    }, { passive: false });

    // Smooth click-and-drag horizontal shelf scrolling (block native link/image ghost-drag)
    covGrid.addEventListener('dragstart', e => { if (covView === 'shelf') e.preventDefault(); });
    let dragOn = false, dragId = null, dragX = 0, dragStart = 0, dragged = false;
    covGrid.addEventListener('pointerdown', e => {
      if (covView !== 'shelf' || e.pointerType !== 'mouse' || e.button) return;
      dragOn = true; dragged = false; dragId = e.pointerId; dragX = e.clientX; dragStart = covGrid.scrollLeft;
    });
    window.addEventListener('pointermove', e => {
      if (!dragOn) return;
      const dx = e.clientX - dragX;
      if (!dragged && Math.abs(dx) > 6) {
        dragged = true;
        covGrid.classList.add('is-drag');
        try { covGrid.setPointerCapture(dragId); } catch {}
      }
      if (dragged) {
        e.preventDefault();
        covGrid.scrollLeft = dragStart - dx;
      }
    });
    const endDrag = () => {
      if (!dragOn) return;
      dragOn = false; covGrid.classList.remove('is-drag');
      try { if (dragId != null) covGrid.releasePointerCapture(dragId); } catch {}
      dragId = null;
      if (dragged) setTimeout(() => { dragged = false; }, 40);
    };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    covGrid.addEventListener('click', e => { if (dragged) { e.preventDefault(); e.stopPropagation(); } }, true);
    const curSlug = covBtn.dataset.cur || '';
    const jkey = covBtn.dataset.jkey || 'main';
    const escH = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    const renderCovers = () => {
      if (!covItems) return;
      let list = covGroup === 'All' ? [...covItems] : covItems.filter(c => c.group === covGroup);
      if (covSort === 'oldest') list.reverse();
      covGrid.innerHTML = list
        .map(c => {
          const isCur = c.slug === curSlug;
          if (c.isCustomCover && c.coverSrc) {
            return `<a class="jr-book is-custom${isCur ? ' on' : ''}" href="${escH(c.href)}" title="${escH(c.act ? `${c.act} · ${c.title}` : c.title)}"><img class="jr-book-art" src="${escH(c.coverSrc)}" loading="lazy" alt="${escH(c.title)}"><div class="jr-book-top">${escH(c.act)}</div></a>`;
          }
          return `<a class="jr-book${isCur ? ' on' : ''}" href="${escH(c.href)}">${c.coverSrc ? `<img class="jr-book-art" src="${escH(c.coverSrc)}" loading="lazy" alt="">` : ''}<div class="jr-book-grad"></div><div class="jr-book-top">${escH(c.act)}</div><div class="jr-book-bot"><h3 class="jr-book-title">${escH(c.title)}</h3>${isCur ? '<div class="jr-book-tag">Reading</div>' : ''}</div></a>`;
        })
        .join('');
    };

    const renderTabs = () => {
      if (!covTabs || !covItems) return;
      const order = ['Prologue', 'Act I', 'Act II', 'Act III'];
      const present = order.filter(g => covItems.some(c => c.group === g));
      if (present.length < 2) { covTabs.innerHTML = ''; return; }
      covTabs.innerHTML = ['All', ...present]
        .map(g => `<button type="button" class="jr-covers-tab${g === covGroup ? ' on' : ''}" data-g="${g}">${g === 'All' ? `All (${covItems.length})` : g}</button>`)
        .join('');
      covTabs.querySelectorAll('.jr-covers-tab').forEach(b => {
        b.addEventListener('click', () => {
          covGroup = b.dataset.g;
          covTabs.querySelectorAll('.jr-covers-tab').forEach(x => x.classList.toggle('on', x === b));
          renderCovers();
        });
      });
    };

    const setCoversOpen = async open => {
      covModal.hidden = !open;
      root.classList.remove('jr-covers-boot');
      covBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      document.body.style.overflow = open ? 'hidden' : '';
      try {
        const base = location.pathname + location.search;
        if (open && location.hash !== '#covers') history.replaceState(null, '', base + '#covers');
        else if (!open && location.hash === '#covers') history.replaceState(null, '', base);
      } catch {}
      if (open && !covItems) {
        covGrid.innerHTML = '<div style="color:#9c9486;padding:24px 0">Loading chapter covers...</div>';
        try {
          const res = await fetch(`/api/journal/covers?key=${encodeURIComponent(jkey)}`);
          const data = await res.json();
          covItems = data.items || [];
        } catch {
          covItems = [];
        }
        renderTabs();
        renderCovers();
      }
    };

    covBtn.addEventListener('click', e => { e.stopPropagation(); setCoversOpen(covModal.hidden); });
    covClose?.addEventListener('click', () => setCoversOpen(false));
    covModal.addEventListener('click', e => { if (e.target === covModal) setCoversOpen(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !covModal.hidden) setCoversOpen(false); });
    if (location.hash === '#covers') setCoversOpen(true);
  }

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
    const syncCapHeight = () => {
      const h = cap.textContent?.trim() ? Math.round(cap.getBoundingClientRect().height || 20) : 0;
      root.style.setProperty('--jr-caph', `${h}px`);
    };
    const setCapFx = on => {
      clearTimeout(hideT);
      if (on) {
        capHover = true;
        root.classList.add('jr-capfx');
        syncCapHeight();
        syncCapUI();
      } else {
        hideT = setTimeout(() => {
          capHover = false;
          root.classList.remove('jr-capfx');
          syncCapUI();
        }, 160);
      }
    };
    syncCapHeight();
    cap.classList.add('jr-cap-live');
    cap.addEventListener('pointerenter', () => setCapFx(true));
    cap.addEventListener('pointerleave', () => setCapFx(false));
    cap.addEventListener('click', () => setCapFx(!root.classList.contains('jr-capfx')));
    capUI?.addEventListener('pointerenter', () => setCapFx(true));
    capUI?.addEventListener('pointerleave', () => setCapFx(false));
    window.addEventListener('resize', syncCapHeight, { passive: true });
  }

  if (slides.length > 1) {
    const imgs = [...stage.querySelectorAll('img.jr-art')];
    const dots = capUI?.querySelector('.jr-cdots');
    const cPrev = capUI?.querySelector('[data-dir="-1"]');
    const cNext = capUI?.querySelector('[data-dir="1"]');
    let cur = 0;
    let front = 0;
    let timer = 0;
    let reqId = 0;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const renderDots = () => {
      if (!dots) return;
      dots.innerHTML = slides
        .map((_, i) => `<button type="button" class="jr-cd${i === cur ? ' on' : ''}" aria-label="Slide ${i + 1}"></button>`)
        .join('');
      dots.querySelectorAll('button').forEach((btn, i) => btn.addEventListener('click', e => {
        e.stopPropagation();
        go(i);
      }));
    };

    const go = idx => {
      const nextCur = (idx + slides.length) % slides.length;
      if (nextCur === cur && reqId > 0) return;
      cur = nextCur;
      const myReq = ++reqId;
      const next = 1 - front;
      const img = imgs[next];
      const item = slides[cur];
      const swap = () => {
        if (myReq !== reqId) return;
        img.classList.add('on');
        imgs[front]?.classList.remove('on');
        front = next;
      };
      if (img && item) {
        img.src = item.src;
        if (img.complete && img.naturalWidth > 0) {
          swap();
        } else if (typeof img.decode === 'function') {
          img.decode().then(swap, swap);
        } else {
          img.onload = swap;
          img.onerror = swap;
        }
      }
      if (cap) {
        cap.textContent = item?.caption || '';
        cap.style.opacity = cap.textContent.trim() ? '0.92' : '0';
        const h = cap.textContent.trim() ? Math.round(cap.getBoundingClientRect().height || 20) : 0;
        root.style.setProperty('--jr-caph', `${h}px`);
      }
      renderDots();
      if (!reduced) {
        clearTimeout(timer);
        timer = setTimeout(() => go(cur + 1), 10000);
      }
    };

    renderDots();
    syncCapUI();
    cPrev?.addEventListener('click', e => { e.stopPropagation(); go(cur - 1); });
    cNext?.addEventListener('click', e => { e.stopPropagation(); go(cur + 1); });
    if (!reduced) timer = setTimeout(() => go(1), 10000);
  }
})();
