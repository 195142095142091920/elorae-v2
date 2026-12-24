/**
 * Elorae v2 Frontispiece Audiobook Player
 * Native HTML5 streaming + per-chapter timestamp auto-resume + custom Bookmarks.
 */
(() => {
  'use strict';

  const dock = document.getElementById('jr-aud-dock');
  const inlineSlot = document.getElementById('jr-aud-inline-slot');
  const navSlot = document.getElementById('jr-nav-aud-slot');
  const pillBtn = document.getElementById('jr-aud-pill');
  const pillLbl = document.getElementById('jr-aud-pill-lbl');
  if (!dock) return;

  let isDocked = null;
  let isExpanded = false;

  const fullAnchor = document.getElementById('sec-full') || document.querySelector('main.read');
  function syncPlacement() {
    const wantNav = !inlineSlot || (fullAnchor ? fullAnchor.getBoundingClientRect().top <= window.innerHeight * 0.85 : window.scrollY > window.innerHeight * 1.15);
    if (wantNav === isDocked && dock.parentNode) return;
    isDocked = wantNav;
    if (wantNav && navSlot) {
      dock.classList.add('is-nav');
      if (dock.parentNode !== navSlot) navSlot.appendChild(dock);
    } else if (inlineSlot) {
      dock.classList.remove('is-nav');
      if (dock.parentNode !== inlineSlot) inlineSlot.appendChild(dock);
    }
  }
  window.addEventListener('scroll', syncPlacement, { passive: true });
  window.addEventListener('resize', syncPlacement, { passive: true });

  const slug = dock.dataset.slug || '';
  const src = dock.dataset.src || '';
  if (!src) return;

  const STORAGE_KEY = 'elorae_audio_v1';
  const SPEEDS = [0.85, 1, 1.15, 1.25, 1.5];

  const audio = new Audio();
  audio.preload = 'metadata';
  audio.src = src;

  const playBtn = document.getElementById('jr-aud-play');
  const backBtn = document.getElementById('jr-aud-back');
  const fwdBtn = document.getElementById('jr-aud-fwd');
  const seekEl = document.getElementById('jr-aud-seek');
  const timeEl = document.getElementById('jr-aud-time');
  const spdBtn = document.getElementById('jr-aud-spd');
  const syncBtn = document.getElementById('jr-aud-sync-btn');
  const bmBtn = document.getElementById('jr-aud-bm-btn');
  const bmPop = document.getElementById('jr-aud-bm-pop');
  const bmIn = document.getElementById('jr-aud-bm-in');
  const bmAddBtn = document.getElementById('jr-aud-bm-add');
  const bmList = document.getElementById('jr-aud-bm-list');
  const closeBtn = document.getElementById('jr-aud-close');

  const PLAY_SVG = '<svg viewBox="0 0 12 12" aria-hidden="true"><polygon points="2,1 11,6 2,11"/></svg>';
  const PAUSE_SVG = '<svg viewBox="0 0 12 12" aria-hidden="true"><rect x="2" y="1.5" width="2.8" height="9" rx=".6"/><rect x="7.2" y="1.5" width="2.8" height="9" rx=".6"/></svg>';

  function loadStore() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}; } catch { return {}; }
  }
  function saveStore(st) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(st)); } catch {}
  }
  function getChap() {
    const st = loadStore();
    return st[slug] || { t: 0, speed: 1, bookmarks: [] };
  }
  function updateChap(patch) {
    const st = loadStore();
    st[slug] = { ...getChap(), ...patch };
    saveStore(st);
  }

  function fmt(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const s = Math.floor(sec);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    return h > 0
      ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
      : `${m}:${String(r).padStart(2, '0')}`;
  }

  function updateTriggerLabel() {
    if (!pillLbl) return;
    const c = getChap();
    pillLbl.textContent = !audio.paused ? 'Playing' : (c.t && c.t > 2 ? `Listen · ${fmt(c.t)}` : 'Listen');
  }

  function updateTimeUI() {
    const cur = audio.currentTime || 0;
    const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
    if (timeEl) timeEl.textContent = `${fmt(cur)} / ${fmt(dur)}`;
    if (seekEl && dur > 0 && document.activeElement !== seekEl) {
      seekEl.value = String(Math.round((cur / dur) * 1000));
    }
  }

  function renderBookmarks() {
    if (!bmList) return;
    const bms = getChap().bookmarks || [];
    if (bmBtn) bmBtn.classList.toggle('on', bms.length > 0);
    if (!bms.length) {
      bmList.innerHTML = '<div class="jr-aud-bm-empty">No bookmarks yet. Save the current moment above.</div>';
      return;
    }
    bmList.innerHTML = bms
      .map(
        (b, i) => `<div class="jr-aud-bm-item">
          <button type="button" class="jr-aud-bm-go" data-t="${b.t}">
            <span class="jr-aud-bm-ts">${fmt(b.t)}</span>
            <span class="jr-aud-bm-lbl">${(b.label || 'Bookmark').replace(/</g, '&lt;')}</span>
          </button>
          <button type="button" class="jr-aud-bm-del" data-i="${i}" aria-label="Remove bookmark">&times;</button>
        </div>`
      )
      .join('');
    bmList.querySelectorAll('.jr-aud-bm-go').forEach(btn => {
      btn.addEventListener('click', () => {
        const t = Number(btn.dataset.t || 0);
        audio.currentTime = t;
        updateTimeUI();
        audio.play().catch(() => {});
        if (bmPop) bmPop.hidden = true;
      });
    });
    bmList.querySelectorAll('.jr-aud-bm-del').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.i);
        const bms2 = [...(getChap().bookmarks || [])];
        bms2.splice(idx, 1);
        updateChap({ bookmarks: bms2 });
        renderBookmarks();
      });
    });
  }

  let restored = false;
  audio.addEventListener('loadedmetadata', () => {
    const c = getChap();
    if (!restored && c.t && c.t > 1 && c.t < (audio.duration - 2)) {
      audio.currentTime = c.t;
      restored = true;
    }
    if (c.speed) {
      audio.playbackRate = c.speed;
      if (spdBtn) spdBtn.textContent = `${c.speed}×`;
    }
    updateTimeUI();
  });

  let lastSaved = 0;
  audio.addEventListener('timeupdate', () => {
    updateTimeUI();
    const now = Date.now();
    if (now - lastSaved > 2500) {
      lastSaved = now;
      updateChap({ t: audio.currentTime });
      updateTriggerLabel();
    }
  });

  audio.addEventListener('play', () => {
    if (playBtn) playBtn.innerHTML = PAUSE_SVG;
    updateTriggerLabel();
  });
  audio.addEventListener('pause', () => {
    if (playBtn) playBtn.innerHTML = PLAY_SVG;
    updateChap({ t: audio.currentTime });
    updateTriggerLabel();
  });
  audio.addEventListener('ended', () => {
    if (playBtn) playBtn.innerHTML = PLAY_SVG;
    updateChap({ t: 0 });
    updateTriggerLabel();
  });

  function togglePlay() {
    if (audio.paused) audio.play().catch(() => {});
    else audio.pause();
  }

  function setExpanded(on, autoPlay = false) {
    isExpanded = on;
    dock.classList.toggle('expanded', on);
    pillBtn?.setAttribute('aria-expanded', String(on));
    if (!on && bmPop) bmPop.hidden = true;
    syncPlacement();
    if (on && autoPlay && audio.paused) audio.play().catch(() => {});
  }

  pillBtn?.addEventListener('click', () => setExpanded(true, true));
  playBtn?.addEventListener('click', togglePlay);
  backBtn?.addEventListener('click', () => {
    audio.currentTime = Math.max(0, (audio.currentTime || 0) - 15);
    updateTimeUI();
  });
  fwdBtn?.addEventListener('click', () => {
    const dur = Number.isFinite(audio.duration) ? audio.duration : (audio.currentTime + 15);
    audio.currentTime = Math.min(dur, (audio.currentTime || 0) + 15);
    updateTimeUI();
  });
  seekEl?.addEventListener('input', () => {
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      audio.currentTime = (Number(seekEl.value) / 1000) * audio.duration;
      updateTimeUI();
    }
  });
  spdBtn?.addEventListener('click', () => {
    const cur = audio.playbackRate || 1;
    const next = SPEEDS[(SPEEDS.indexOf(cur) + 1) % SPEEDS.length];
    audio.playbackRate = next;
    spdBtn.textContent = `${next}×`;
    updateChap({ speed: next });
  });
  bmBtn?.addEventListener('click', () => {
    if (!bmPop) return;
    bmPop.hidden = !bmPop.hidden;
    if (!bmPop.hidden) {
      renderBookmarks();
      bmIn?.focus();
    }
  });
  bmAddBtn?.addEventListener('click', () => {
    const t = Math.floor(audio.currentTime || 0);
    const label = (bmIn?.value || '').trim() || `Scene at ${fmt(t)}`;
    const bms = [...(getChap().bookmarks || []), { t, label }].sort((a, b) => a.t - b.t);
    updateChap({ bookmarks: bms });
    if (bmIn) bmIn.value = '';
    renderBookmarks();
  });
  bmIn?.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      bmAddBtn?.click();
    }
  });
  closeBtn?.addEventListener('click', () => {
    audio.pause();
    setExpanded(false, false);
    updateTriggerLabel();
  });

  updateTriggerLabel();
  syncPlacement();
  renderBookmarks();

  // Immersion Reading: opt-in Follow-Along toggle (OFF by default) + 60fps word-by-word gold highlight
  let followEnabled = false;
  let syncSegs = [];
  let allWords = [];
  let activeSegIdx = -1;
  let activeWordIdx = -1;
  let rafId = 0;

  function clearSyncVisual() {
    if (activeSegIdx >= 0 && syncSegs[activeSegIdx]) syncSegs[activeSegIdx].el.classList.remove('active');
    if (activeWordIdx >= 0 && allWords[activeWordIdx]) allWords[activeWordIdx].el.classList.remove('now');
    activeSegIdx = -1;
    activeWordIdx = -1;
  }

  function setFollowEnabled(on) {
    followEnabled = Boolean(on);
    document.body.classList.toggle('jr-follow-on', followEnabled);
    if (syncBtn) {
      syncBtn.classList.toggle('on', followEnabled);
      syncBtn.setAttribute('aria-pressed', String(followEnabled));
      syncBtn.title = followEnabled ? 'Follow-along: ON (click to turn off)' : 'Follow-along: OFF (click to highlight spoken text)';
    }
    if (!followEnabled) {
      clearSyncVisual();
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    } else if (syncSegs.length) {
      updateSyncVisual(true);
      if (!audio.paused && !audio.ended && !rafId) rafId = requestAnimationFrame(syncLoop);
    }
  }

  syncBtn?.addEventListener('click', () => setFollowEnabled(!followEnabled));

  function wrapMatchInMain(item) {
    const root = document.querySelector('main.read');
    if (!root || !item.match) return null;
    const norm = s => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/\s+/g, ' ').trim();
    const needle = norm(item.match);
    const paras = [...root.querySelectorAll('p')];
    const p = paras.find(el => norm(el.textContent || '').includes(needle));
    if (!p) return null;

    // Locate character range inside p across any child elements (including autolink <a> tags)
    const words = Array.isArray(item.words) && item.words.length ? item.words : null;
    if (!words) return p;

    const fullText = p.textContent || '';
    const normFull = norm(fullText);
    let searchFrom = normFull.indexOf(needle);
    if (searchFrom < 0) searchFrom = 0;

    // Collect all text nodes inside p with their offsets
    const textNodes = [];
    const tw = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    let tn;
    let acc = 0;
    while ((tn = tw.nextNode())) {
      textNodes.push({ node: tn, start: acc, end: acc + tn.nodeValue.length });
      acc += tn.nodeValue.length;
    }

    let cursorPos = Math.max(0, fullText.indexOf(item.words[0].w, Math.max(0, searchFrom - 4)));
    for (const wt of words) {
      const wIdx = fullText.indexOf(wt.w, cursorPos);
      if (wIdx < 0) continue;
      const wEnd = wIdx + wt.w.length;
      cursorPos = wEnd;
      // Find the text node containing wIdx..wEnd
      const holder = textNodes.find(x => wIdx >= x.start && wEnd <= x.end);
      if (!holder) continue;
      const localStart = wIdx - holder.start;
      const localEnd = wEnd - holder.start;
      const before = holder.node.nodeValue.slice(0, localStart);
      const mid = holder.node.nodeValue.slice(localStart, localEnd);
      const after = holder.node.nodeValue.slice(localEnd);
      const ws = document.createElement('span');
      ws.className = 'jr-w';
      ws.textContent = mid;
      ws.title = 'Click to jump audio here';
      ws.addEventListener('click', ev => {
        if (!followEnabled) return;
        if (ev.target.closest('a')) return;
        setExpanded(true, false);
        audio.currentTime = wt.s;
        updateTimeUI();
        audio.play().catch(() => {});
        updateSyncVisual(true);
      });
      const frag = document.createDocumentFragment();
      if (before) frag.appendChild(document.createTextNode(before));
      frag.appendChild(ws);
      const afterNode = after ? document.createTextNode(after) : null;
      if (afterNode) frag.appendChild(afterNode);
      holder.node.parentNode.replaceChild(frag, holder.node);
      if (afterNode) {
        holder.node = afterNode;
        holder.start = wEnd;
      } else {
        holder.start = holder.end;
      }
      allWords.push({ s: Number(wt.s), e: Number(wt.e), el: ws, segEl: p });
    }
    return p;
  }

  function updateSyncVisual(allowScroll = false) {
    if (!followEnabled || !syncSegs.length) return;
    const t = audio.currentTime || 0;
    let foundSeg = -1;
    for (let i = 0; i < syncSegs.length; i++) {
      if (t >= syncSegs[i].start && t <= syncSegs[i].end) { foundSeg = i; break; }
    }
    if (foundSeg !== activeSegIdx) {
      if (activeSegIdx >= 0 && syncSegs[activeSegIdx]) syncSegs[activeSegIdx].el.classList.remove('active');
      activeSegIdx = foundSeg;
      if (activeSegIdx >= 0) {
        const el = syncSegs[activeSegIdx].el;
        el.classList.add('active');
        if (allowScroll) {
          const r = el.getBoundingClientRect();
          if (r.top < 140 || r.bottom > window.innerHeight - 100) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }
      }
    }
    if (allWords.length) {
      let foundW = -1;
      for (let i = 0; i < allWords.length; i++) {
        if (t >= allWords[i].s && t <= allWords[i].e) { foundW = i; break; }
      }
      if (foundW !== activeWordIdx) {
        if (activeWordIdx >= 0 && allWords[activeWordIdx]) allWords[activeWordIdx].el.classList.remove('now');
        activeWordIdx = foundW;
        if (activeWordIdx >= 0) allWords[activeWordIdx].el.classList.add('now');
      }
    }
  }

  function syncLoop() {
    if (!followEnabled) { rafId = 0; return; }
    updateSyncVisual(true);
    if (!audio.paused && !audio.ended) {
      rafId = requestAnimationFrame(syncLoop);
    } else {
      rafId = 0;
    }
  }

  audio.addEventListener('play', () => {
    if (followEnabled && !rafId && syncSegs.length) rafId = requestAnimationFrame(syncLoop);
  });
  audio.addEventListener('seeked', () => {
    if (followEnabled) updateSyncVisual(true);
  });
  audio.addEventListener('timeupdate', () => {
    if (followEnabled && audio.paused) updateSyncVisual(false);
  });

  fetch(`${src}.sync.json`)
    .then(r => (r.ok ? r.json() : null))
    .then(arr => {
      if (!Array.isArray(arr)) return;
      for (const item of arr) {
        const el = wrapMatchInMain(item);
        if (el) syncSegs.push({ start: Number(item.start), end: Number(item.end), el });
      }
      if (syncSegs.length && syncBtn) syncBtn.hidden = false;
    })
    .catch(() => {});
})();
