/**
 * Elorae v2 Minimal Rich-Text Editor
 * Distraction-free WYSIWYG editing with direct Cloudflare D1 saves + revision snapshots.
 */
(() => {
  'use strict';

  const openBtn = document.getElementById('v2-open-edit');
  const overlay = document.getElementById('ve-overlay');
  if (!openBtn || !overlay) return;

  const mode = overlay.dataset.mode; // 'journal' | 'article'
  const entityId = overlay.dataset.id || '';
  const saveBtn = document.getElementById('ve-save');
  const closeBtn = document.getElementById('ve-close');
  const rawBtn = document.getElementById('ve-toggle-raw');
  const toast = document.getElementById('ve-toast');
  const titleIn = document.getElementById('ve-title');
  const subIn = document.getElementById('ve-sub');
  const visSel = document.getElementById('ve-vis');

  const surfaces = [...overlay.querySelectorAll('.ve-surface')];
  const raws = [...overlay.querySelectorAll('.ve-raw')];
  let activeSurface = surfaces[0] || null;
  let dirty = false;
  let rawMode = false;

  // Background Art Picker, Reorder, Captioner & Gallery Upload
  let artList = [];
  try { artList = JSON.parse(overlay.dataset.art || '[]'); } catch {}
  let artIdx = artList.length ? 0 : -1;
  const artStrip = document.getElementById('ve-art-strip');
  const artCap = document.getElementById('ve-art-cap');
  const artLeft = document.getElementById('ve-art-left');
  const artRight = document.getElementById('ve-art-right');
  const artDel = document.getElementById('ve-art-del');
  const galModal = document.getElementById('ve-gal-modal');
  const galGrid = document.getElementById('ve-gal-grid');
  const galSearch = document.getElementById('ve-gal-search');
  const galUpload = document.getElementById('ve-gal-upload');
  const galClose = document.getElementById('ve-gal-close');
  let galleryItems = null;

  function renderArtStrip() {
    if (!artStrip) return;
    if (artIdx >= artList.length) artIdx = artList.length - 1;
    if (artIdx < 0 && artList.length) artIdx = 0;
    artStrip.innerHTML =
      artList
        .map(
          (a, i) =>
            `<button type="button" class="ve-art-th${i === artIdx ? ' on' : ''}" data-i="${i}" title="${(a.caption || a.src).replace(/"/g, '&quot;')}"><img src="${a.src}" alt=""><span class="ve-art-num">${i + 1}</span></button>`
        )
        .join('') +
      `<button type="button" class="ve-art-th ve-art-add" id="ve-art-add-btn" title="Add from Gallery" aria-label="Add from Gallery">+</button>`;

    artStrip.querySelectorAll('[data-i]').forEach(btn => {
      btn.addEventListener('click', () => {
        artIdx = Number(btn.dataset.i);
        renderArtStrip();
      });
    });
    document.getElementById('ve-art-add-btn')?.addEventListener('click', openGallery);

    const cur = artIdx >= 0 ? artList[artIdx] : null;
    if (artCap) {
      artCap.value = cur?.caption || '';
      artCap.disabled = !cur;
    }
    if (artLeft) artLeft.disabled = !(artIdx > 0);
    if (artRight) artRight.disabled = !(artIdx >= 0 && artIdx < artList.length - 1);
    if (artDel) artDel.disabled = !cur;
  }

  artCap?.addEventListener('input', () => {
    if (artIdx >= 0 && artList[artIdx]) {
      artList[artIdx].caption = artCap.value;
      dirty = true;
    }
  });
  artLeft?.addEventListener('click', () => {
    if (artIdx > 0) {
      [artList[artIdx - 1], artList[artIdx]] = [artList[artIdx], artList[artIdx - 1]];
      artIdx--;
      dirty = true;
      renderArtStrip();
    }
  });
  artRight?.addEventListener('click', () => {
    if (artIdx >= 0 && artIdx < artList.length - 1) {
      [artList[artIdx + 1], artList[artIdx]] = [artList[artIdx], artList[artIdx + 1]];
      artIdx++;
      dirty = true;
      renderArtStrip();
    }
  });
  artDel?.addEventListener('click', () => {
    if (artIdx >= 0) {
      artList.splice(artIdx, 1);
      dirty = true;
      renderArtStrip();
    }
  });

  function renderGallery(filter = '') {
    if (!galGrid || !galleryItems) return;
    const q = filter.trim().toLowerCase();
    const list = q
      ? galleryItems.filter(it => it.filename.toLowerCase().includes(q) || (it.caption || '').toLowerCase().includes(q))
      : galleryItems;
    galGrid.innerHTML = list
      .slice(0, 120)
      .map(
        it =>
          `<button type="button" class="ve-gal-item" data-src="${it.src}" data-cap="${(it.caption || '').replace(/"/g, '&quot;')}"><img src="${it.src}" loading="lazy" alt=""><div class="ve-gal-name">${it.filename.replace(/</g, '&lt;')}</div></button>`
      )
      .join('');
    galGrid.querySelectorAll('.ve-gal-item').forEach(btn => {
      btn.addEventListener('click', () => {
        const picked = { src: btn.dataset.src, caption: btn.dataset.cap || '' };
        if (mode === 'article') {
          artList = [picked];
          artIdx = 0;
        } else {
          artList.push(picked);
          artIdx = artList.length - 1;
        }
        dirty = true;
        renderArtStrip();
        galModal?.classList.remove('open');
      });
    });
  }

  async function openGallery() {
    galModal?.classList.add('open');
    if (!galleryItems) {
      if (galGrid) galGrid.innerHTML = '<div style="color:#8f8a82;padding:12px">Loading gallery...</div>';
      try {
        const res = await fetch('/api/admin/media');
        const data = await res.json();
        galleryItems = data.items || [];
      } catch {
        galleryItems = [];
      }
    }
    renderGallery(galSearch?.value || '');
    setTimeout(() => galSearch?.focus(), 30);
  }

  galSearch?.addEventListener('input', () => renderGallery(galSearch.value));
  galClose?.addEventListener('click', () => galModal?.classList.remove('open'));

  // Compress any uploaded PNG/JPG to crisp WebP right in the browser before uploading to D1
  async function toWebpBlob(file) {
    if (file.type === 'image/webp' && file.size < 1_600_000) return file;
    const bmp = await createImageBitmap(file);
    const maxW = 1920;
    const scale = bmp.width > maxW ? maxW / bmp.width : 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
    return new Promise(resolve => canvas.toBlob(b => resolve(b || file), 'image/webp', 0.88));
  }

  galUpload?.addEventListener('change', async () => {
    const file = galUpload.files?.[0];
    if (!file) return;
    showToast('Compressing & uploading...');
    try {
      const webp = await toWebpBlob(file);
      const fd = new FormData();
      const outName = file.name.replace(/\.[^.]+$/, '') + '.webp';
      fd.append('file', webp, outName);
      fd.append('filename', outName);
      const res = await fetch('/api/admin/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Upload failed');
      if (galleryItems) galleryItems.unshift(data.item);
      if (mode === 'article') {
        artList = [{ src: data.item.src, caption: '' }];
        artIdx = 0;
      } else {
        artList.push({ src: data.item.src, caption: '' });
        artIdx = artList.length - 1;
      }
      dirty = true;
      renderArtStrip();
      renderGallery(galSearch?.value || '');
      galModal?.classList.remove('open');
      showToast('Uploaded to Gallery');
    } catch (err) {
      showToast(err.message || 'Upload failed', 2800);
    } finally {
      galUpload.value = '';
    }
  });

  renderArtStrip();

  const showToast = (msg, ms = 1800) => {
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('on');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.remove('on'), ms);
  };

  for (const s of surfaces) {
    s.addEventListener('focus', () => { activeSurface = s; updateToolbarState(); });
    s.addEventListener('keyup', updateToolbarState);
    s.addEventListener('mouseup', updateToolbarState);
    s.addEventListener('input', () => { dirty = true; });
  }
  for (const r of raws) {
    r.addEventListener('input', () => { dirty = true; });
  }
  titleIn?.addEventListener('input', () => { dirty = true; });
  subIn?.addEventListener('input', () => { dirty = true; });
  visSel?.addEventListener('change', () => { dirty = true; });

  function getBlockNode() {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return null;
    let node = sel.anchorNode;
    while (node && node !== activeSurface) {
      if (node.nodeType === 1 && ['P', 'DIV', 'H2', 'H3', 'BLOCKQUOTE', 'LI'].includes(node.tagName)) {
        return node;
      }
      node = node.parentNode;
    }
    return null;
  }

  function updateToolbarState() {
    if (rawMode) return;
    const cmds = ['bold', 'italic', 'underline', 'insertUnorderedList', 'insertOrderedList'];
    for (const cmd of cmds) {
      const btn = overlay.querySelector(`[data-cmd="${cmd}"]`);
      if (btn) btn.classList.toggle('active', document.queryCommandState(cmd));
    }
    const blk = getBlockNode();
    const dlgBtn = overlay.querySelector('[data-action="dlg"]');
    if (dlgBtn) dlgBtn.classList.toggle('active', Boolean(blk?.classList?.contains('dlg')));
    const h2Btn = overlay.querySelector('[data-action="h2"]');
    if (h2Btn) h2Btn.classList.toggle('active', blk?.tagName === 'H2');
    const h3Btn = overlay.querySelector('[data-action="h3"]');
    if (h3Btn) h3Btn.classList.toggle('active', blk?.tagName === 'H3');
    const bqBtn = overlay.querySelector('[data-action="quote"]');
    if (bqBtn) bqBtn.classList.toggle('active', blk?.tagName === 'BLOCKQUOTE');
  }

  // Toolbar commands
  overlay.querySelectorAll('[data-cmd]').forEach(btn => {
    btn.addEventListener('mousedown', e => e.preventDefault());
    btn.addEventListener('click', () => {
      if (rawMode || !activeSurface) return;
      activeSurface.focus();
      document.execCommand(btn.dataset.cmd, false);
      dirty = true;
      updateToolbarState();
    });
  });

  overlay.querySelectorAll('[data-action]').forEach(btn => {
    btn.addEventListener('mousedown', e => e.preventDefault());
    btn.addEventListener('click', () => {
      if (rawMode || !activeSurface) return;
      activeSurface.focus();
      const act = btn.dataset.action;
      const blk = getBlockNode();
      if (act === 'h2' || act === 'h3') {
        const tag = act.toUpperCase();
        document.execCommand('formatBlock', false, blk?.tagName === tag ? 'P' : tag);
      } else if (act === 'quote') {
        document.execCommand('formatBlock', false, blk?.tagName === 'BLOCKQUOTE' ? 'P' : 'BLOCKQUOTE');
      } else if (act === 'dlg') {
        if (!blk || blk.tagName !== 'P') {
          document.execCommand('formatBlock', false, 'P');
        }
        const p = getBlockNode();
        if (p) p.classList.toggle('dlg');
      } else if (act === 'link') {
        const url = window.prompt('Link URL (e.g. /articles/vaerek/ or https://...)');
        if (url) document.execCommand('createLink', false, url.trim());
      } else if (act === 'clear') {
        document.execCommand('removeFormat', false);
        const p = getBlockNode();
        if (p?.classList?.contains('dlg')) p.classList.remove('dlg');
      }
      dirty = true;
      updateToolbarState();
    });
  });

  // Toggle optional raw HTML source view
  rawBtn?.addEventListener('click', () => {
    rawMode = !rawMode;
    if (rawMode) {
      surfaces.forEach((s, i) => { if (raws[i]) raws[i].value = s.innerHTML.trim(); });
    } else {
      raws.forEach((r, i) => { if (surfaces[i]) surfaces[i].innerHTML = r.value; });
    }
    overlay.classList.toggle('raw-mode', rawMode);
    rawBtn.classList.toggle('active', rawMode);
  });

  function readField(idx) {
    if (rawMode && raws[idx]) return raws[idx].value.trim();
    return surfaces[idx] ? surfaces[idx].innerHTML.trim() : '';
  }

  async function save() {
    if (!saveBtn) return;
    saveBtn.disabled = true;
    try {
      const endpoint = mode === 'journal' ? '/api/admin/journal' : '/api/admin/article';
      const payload =
        mode === 'journal'
          ? {
              id: entityId,
              title: titleIn?.value.trim() || '',
              act: subIn?.value.trim() || '',
              visibility: visSel?.value || 'public',
              summary_html: readField(0),
              chronicle_html: readField(1),
              hero_art: artList
            }
          : {
              slug: entityId,
              title: titleIn?.value.trim() || '',
              epithet: subIn?.value.trim() || '',
              visibility: visSel?.value || 'public',
              hero_media_key: artList[0]?.src ? decodeURIComponent(artList[0].src.replace(/^\/media\//, '')) : '',
              hero_alt: artList[0]?.caption || titleIn?.value.trim() || '',
              body_html: readField(0)
            };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error('Save failed');
      dirty = false;
      showToast('Saved live');
      setTimeout(() => location.reload(), 450);
    } catch {
      showToast('Save failed', 2600);
      saveBtn.disabled = false;
    }
  }

  function open() {
    overlay.classList.add('open');
    document.body.style.overflow = 'hidden';
    activeSurface = surfaces[0] || null;
    setTimeout(() => activeSurface?.focus(), 40);
  }

  function close() {
    if (dirty && !window.confirm('Discard unsaved edits?')) return;
    overlay.classList.remove('open');
    document.body.style.overflow = '';
    dirty = false;
  }

  openBtn.addEventListener('click', open);
  closeBtn?.addEventListener('click', close);
  saveBtn?.addEventListener('click', save);

  document.addEventListener('keydown', e => {
    if (!overlay.classList.contains('open')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      save();
    } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      overlay.querySelector('[data-action="dlg"]')?.click();
    } else if (e.key === 'Escape') {
      close();
    }
  });
})();
