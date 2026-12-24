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
  // Dedicated Chapter Book Cover (Covers View Only)
  let coverMediaKey = overlay.dataset.cover || '';
  let galPickTarget = 'slideshow'; // 'slideshow' | 'cover'
  const covPrev = document.getElementById('ve-cov-prev');
  const covName = document.getElementById('ve-cov-name');
  const covPick = document.getElementById('ve-cov-pick');
  const covClear = document.getElementById('ve-cov-clear');
  function renderCoverSlot() {
    if (!covPrev || !covName) return;
    covPrev.innerHTML = coverMediaKey
      ? `<img src="/media/${encodeURIComponent(coverMediaKey)}" style="width:100%;height:100%;object-fit:cover" alt="">`
      : '2:3';
    covName.textContent = coverMediaKey || 'Using chapter art / blank (no custom cover set)';
  }
  covPick?.addEventListener('click', () => {
    galPickTarget = 'cover';
    if (galAddPage) galAddPage.textContent = 'Set as Book Cover';
    openGallery();
  });
  covClear?.addEventListener('click', () => {
    coverMediaKey = '';
    dirty = true;
    renderCoverSlot();
  });

  const openGalBtn = document.getElementById('ve-open-gal');
  const galModal = document.getElementById('ve-gal-modal');
  const galGrid = document.getElementById('ve-gal-grid');
  const galSearch = document.getElementById('ve-gal-search');
  const galCount = document.getElementById('ve-gal-count');
  const galUpload = document.getElementById('ve-gal-upload');
  const galClose = document.getElementById('ve-gal-close');
  const galEmpty = document.getElementById('ve-gal-empty');
  const galDetail = document.getElementById('ve-gal-detail');
  const galPreviewLink = document.getElementById('ve-gal-preview-link');
  const galPreview = document.getElementById('ve-gal-preview');
  const galMeta = document.getElementById('ve-gal-meta');
  const galFname = document.getElementById('ve-gal-fname');
  const galRename = document.getElementById('ve-gal-rename');
  const galCap = document.getElementById('ve-gal-cap');
  const galTags = document.getElementById('ve-gal-tags');
  const galVis = document.getElementById('ve-gal-vis');
  const galUsers = document.getElementById('ve-gal-users');
  const galUsedList = document.getElementById('ve-gal-used-list');
  const galAddPage = document.getElementById('ve-gal-add-page');
  const galSaveMeta = document.getElementById('ve-gal-save-meta');
  const galDelArt = document.getElementById('ve-gal-del-art');
  let galleryItems = null;
  let galleryPlayers = [];
  let selectedGalId = null;
  let selectedAllowed = new Set();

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

  function renderPlayerPills() {
    if (!galUsers) return;
    const isPriv = galVis?.value === 'private';
    galUsers.hidden = !isPriv;
    if (!isPriv) return;
    galUsers.innerHTML = galleryPlayers
      .map(
        u =>
          `<button type="button" class="ve-gal-user-pill${selectedAllowed.has(u) ? ' on' : ''}" data-user="${u}">${u}</button>`
      )
      .join('');
    galUsers.querySelectorAll('.ve-gal-user-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        const u = btn.dataset.user;
        if (selectedAllowed.has(u)) selectedAllowed.delete(u);
        else selectedAllowed.add(u);
        btn.classList.toggle('on', selectedAllowed.has(u));
      });
    });
  }
  galVis?.addEventListener('change', renderPlayerPills);

  function selectGalleryItem(item) {
    selectedGalId = item ? item.id : null;
    if (!item) {
      if (galEmpty) galEmpty.hidden = false;
      if (galDetail) galDetail.hidden = true;
      return;
    }
    if (galEmpty) galEmpty.hidden = true;
    if (galDetail) galDetail.hidden = false;
    if (galPreview) galPreview.src = item.src;
    if (galPreviewLink) galPreviewLink.href = item.src;
    const kb = item.bytes ? ` · ${Math.round(item.bytes / 1024)} KB` : '';
    if (galMeta) galMeta.textContent = `${item.filename}${kb}`;
    if (galFname) galFname.value = item.filename || '';
    if (galCap) galCap.value = item.caption || '';
    if (galTags) galTags.value = Array.isArray(item.tags) ? item.tags.join(', ') : '';
    if (galVis) galVis.value = item.visibility === 'private' ? 'private' : 'public';
    selectedAllowed = new Set(Array.isArray(item.allowed_players) ? item.allowed_players : []);
    renderPlayerPills();
    if (galUsedList) {
      const used = Array.isArray(item.used_in) ? item.used_in : [];
      galUsedList.innerHTML = used.length
        ? used
            .map(
              u =>
                `<a class="ve-gal-used-link" href="${u.href}" target="_blank" rel="noopener">${u.title.replace(/</g, '&lt;')}</a>`
            )
            .join('')
        : '<span>Not used in any article yet.</span>';
    }
    galGrid?.querySelectorAll('.ve-gal-item').forEach(el => {
      el.classList.toggle('on', el.dataset.id === item.id);
    });
  }

  function renderGallery(filter = '') {
    if (!galGrid || !galleryItems) return;
    const q = filter.trim().toLowerCase();
    const list = q
      ? galleryItems.filter(it =>
          it.filename.toLowerCase().includes(q) ||
          (it.caption || '').toLowerCase().includes(q) ||
          (Array.isArray(it.tags) ? it.tags.join(' ').toLowerCase().includes(q) : false) ||
          (Array.isArray(it.used_in) ? it.used_in.some(u => u.title.toLowerCase().includes(q)) : false)
        )
      : galleryItems;
    if (galCount) galCount.textContent = `${list.length} / ${galleryItems.length}`;
    galGrid.innerHTML = list
      .map(it => {
        const usedLen = Array.isArray(it.used_in) ? it.used_in.length : 0;
        const badges =
          (it.visibility === 'private' ? '<span class="ve-gal-badge priv">Private</span>' : '') +
          (usedLen > 0 ? `<span class="ve-gal-badge">${usedLen}</span>` : '');
        return `<button type="button" class="ve-gal-item${it.id === selectedGalId ? ' on' : ''}" data-id="${it.id.replace(/"/g, '&quot;')}"><img src="${it.src}" loading="lazy" alt="">${badges ? `<div class="ve-gal-badges">${badges}</div>` : ''}<div class="ve-gal-name">${it.filename.replace(/</g, '&lt;')}</div></button>`;
      })
      .join('');
    galGrid.querySelectorAll('.ve-gal-item').forEach(btn => {
      btn.addEventListener('click', () => {
        const it = galleryItems.find(x => x.id === btn.dataset.id);
        if (it) selectGalleryItem(it);
      });
      btn.addEventListener('dblclick', () => {
        const it = galleryItems.find(x => x.id === btn.dataset.id);
        if (!it) return;
        artList.push({ src: it.src, caption: it.caption || '' });
        artIdx = artList.length - 1;
        dirty = true;
        renderArtStrip();
        galModal?.classList.remove('open');
        showToast('Added to slideshow');
      });
    });
  }

  galAddPage?.addEventListener('click', () => {
    const it = galleryItems?.find(x => x.id === selectedGalId);
    if (!it) return;
    if (galPickTarget === 'cover') {
      coverMediaKey = it.r2_key || decodeURIComponent(it.src.replace(/^\/media\//, ''));
      dirty = true;
      renderCoverSlot();
      galModal?.classList.remove('open');
      showToast('Book cover set (Covers view only)');
      return;
    }
    artList.push({ src: it.src, caption: galCap?.value.trim() || it.caption || '' });
    artIdx = artList.length - 1;
    dirty = true;
    renderArtStrip();
    showToast('Added to slideshow');
  });

  galRename?.addEventListener('click', async () => {
    const it = galleryItems?.find(x => x.id === selectedGalId);
    if (!it || !galFname) return;
    const nextName = galFname.value.trim();
    if (!nextName || nextName === it.filename) return;
    galRename.disabled = true;
    try {
      const res = await fetch('/api/admin/media/rename', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: it.id, new_filename: nextName })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Rename failed');
      const oldSrc = it.src;
      it.id = data.id;
      it.filename = data.filename;
      it.r2_key = data.r2_key;
      it.src = data.src;
      selectedGalId = it.id;
      artList.forEach(a => { if (a.src === oldSrc) a.src = data.src; });
      renderArtStrip();
      renderGallery(galSearch?.value || '');
      selectGalleryItem(it);
      showToast('Renamed live & queued for PC sync');
    } catch (err) {
      showToast(err.message || 'Rename failed', 2600);
    } finally {
      galRename.disabled = false;
    }
  });

  galSaveMeta?.addEventListener('click', async () => {
    const it = galleryItems?.find(x => x.id === selectedGalId);
    if (!it) return;
    const caption = galCap?.value.trim() || '';
    const tags = (galTags?.value || '').split(',').map(s => s.trim()).filter(Boolean);
    const visibility = galVis?.value === 'private' ? 'private' : 'public';
    const allowed_players = visibility === 'private' ? [...selectedAllowed] : [];
    try {
      const res = await fetch('/api/admin/media/update', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: it.id, caption, tags, visibility, allowed_players })
      });
      if (!res.ok) throw new Error('Update failed');
      it.caption = caption;
      it.tags = tags;
      it.visibility = visibility;
      it.allowed_players = allowed_players;
      renderGallery(galSearch?.value || '');
      showToast('Gallery info & privacy saved');
    } catch {
      showToast('Failed to save metadata', 2400);
    }
  });

  galDelArt?.addEventListener('click', async () => {
    const it = galleryItems?.find(x => x.id === selectedGalId);
    if (!it) return;
    if (!window.confirm(`Permanently delete "${it.filename}" from the Gallery?`)) return;
    try {
      const res = await fetch('/api/admin/media/delete', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: it.id, r2_key: it.r2_key })
      });
      if (!res.ok) throw new Error('Delete failed');
      galleryItems = galleryItems.filter(x => x.id !== it.id);
      selectGalleryItem(null);
      renderGallery(galSearch?.value || '');
      showToast('Deleted from Gallery');
    } catch {
      showToast('Delete failed', 2400);
    }
  });

  async function openGallery() {
    galModal?.classList.add('open');
    if (!galleryItems) {
      if (galGrid) galGrid.innerHTML = '<div style="color:#8f8a82;padding:12px">Loading gallery...</div>';
      try {
        const res = await fetch('/api/admin/media');
        const data = await res.json();
        galleryItems = data.items || [];
        galleryPlayers = data.players || [];
      } catch {
        galleryItems = [];
        galleryPlayers = [];
      }
    }
    renderGallery(galSearch?.value || '');
    setTimeout(() => galSearch?.focus(), 30);
  }

  openGalBtn?.addEventListener('click', () => {
    galPickTarget = 'slideshow';
    if (galAddPage) galAddPage.textContent = '+ Add to Page';
    openGallery();
  });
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
      if (galleryItems) galleryItems.unshift({ ...data.item, tags: [], bytes: webp.size });
      if (galPickTarget === 'cover') {
        coverMediaKey = data.item.r2_key || data.item.filename;
        dirty = true;
        renderCoverSlot();
        renderGallery(galSearch?.value || '');
        galModal?.classList.remove('open');
        showToast('Uploaded & set as Book Cover (Covers view only)');
      } else {
        artList.push({ src: data.item.src, caption: '' });
        artIdx = artList.length - 1;
        dirty = true;
        renderArtStrip();
        renderGallery(galSearch?.value || '');
        selectGalleryItem(galleryItems?.[0] || null);
        showToast('Uploaded to Gallery & added to slideshow');
      }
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
              chronicle_visibility: document.getElementById('ve-chron-vis')?.value || 'public',
              summary_html: readField(0),
              chronicle_html: readField(1),
              hero_art: artList,
              cover_media_key: coverMediaKey
            }
          : {
              slug: entityId,
              title: titleIn?.value.trim() || '',
              epithet: subIn?.value.trim() || '',
              visibility: visSel?.value || 'public',
              hero_media_key: artList[0]?.src ? decodeURIComponent(artList[0].src.replace(/^\/media\//, '')) : '',
              hero_alt: artList[0]?.caption || titleIn?.value.trim() || '',
              hero_arts: artList
                .filter(a => a && a.src)
                .map(a => ({
                  key: decodeURIComponent(a.src.replace(/^\/media\//, '')),
                  alt: a.caption || titleIn?.value.trim() || ''
                })),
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

  // ============================================================================
  // Master Lexicon Viewer & Editor (live D1 CRUD + Dossier & sitewide canon sync)
  // ============================================================================
  const openLexBtn = document.getElementById('ve-open-lex');
  const lexModal = document.getElementById('ve-lex-modal');
  const lexClose = document.getElementById('ve-lex-close');
  const lexSearch = document.getElementById('ve-lex-search');
  const lexCount = document.getElementById('ve-lex-count');
  const lexFilters = document.getElementById('ve-lex-filters');
  const lexList = document.getElementById('ve-lex-list');
  const lexNew = document.getElementById('ve-lex-new');
  const lexEmpty = document.getElementById('ve-lex-empty');
  const lexDetail = document.getElementById('ve-lex-detail');
  const lexMeta = document.getElementById('ve-lex-meta');
  const lexArtLink = document.getElementById('ve-lex-art-link');
  const lexTitle = document.getElementById('ve-lex-title');
  const lexPhon = document.getElementById('ve-lex-phon');
  const lexIpa = document.getElementById('ve-lex-ipa');
  const lexStatus = document.getElementById('ve-lex-status');
  const lexCat = document.getElementById('ve-lex-cat');
  const lexNote = document.getElementById('ve-lex-note');
  const lexSync = document.getElementById('ve-lex-sync');
  const lexSave = document.getElementById('ve-lex-save');
  const lexDel = document.getElementById('ve-lex-del');
  const lexStatusMsg = document.getElementById('ve-lex-msg');
  const lexBar = document.getElementById('ve-lex-bar');

  function setLexStatus(msg, cls = '') {
    if (lexStatusMsg) {
      lexStatusMsg.textContent = msg || '';
      lexStatusMsg.className = 've-lex-status' + (cls ? ' ' + cls : '');
    }
    if (lexBar) {
      lexBar.className = 've-lex-bar' + (cls ? ' show ' + cls : '');
    }
  }

  let lexItems = null;
  let lexFilter = 'all';
  let selectedLexId = null; // number or 'new'

  function selectLexItem(item) {
    selectedLexId = item ? item.id : null;
    if (!item) {
      if (lexEmpty) lexEmpty.hidden = false;
      if (lexDetail) lexDetail.hidden = true;
      return;
    }
    if (lexEmpty) lexEmpty.hidden = true;
    if (lexDetail) lexDetail.hidden = false;
    if (lexMeta) lexMeta.textContent = item.id === 'new' ? 'New Lexicon Entry' : `#${item.idx || item.id} · ${item.slug || 'no-slug'}`;
    if (lexArtLink) {
      if (item.slug && item.id !== 'new') {
        lexArtLink.href = `/articles/${item.slug}/`;
        lexArtLink.hidden = false;
      } else {
        lexArtLink.hidden = true;
      }
    }
    if (lexTitle) lexTitle.value = item.title || '';
    if (lexPhon) lexPhon.value = item.phonetic || '';
    if (lexIpa) lexIpa.value = item.ipa || '';
    if (lexStatus) lexStatus.value = item.status || 'locked';
    if (lexCat) lexCat.value = item.category || 'unsorted';
    if (lexNote) lexNote.value = item.note || '';
    if (lexSync) lexSync.checked = true;
    if (lexDel) lexDel.hidden = item.id === 'new';
    setLexStatus('');
    lexList?.querySelectorAll('.ve-lex-row').forEach(el => {
      el.classList.toggle('on', Number(el.dataset.id) === item.id);
    });
  }

  function renderLexicon() {
    if (!lexList || !lexItems) return;
    const q = (lexSearch?.value || '').trim().toLowerCase();
    const list = lexItems.filter(it => {
      if (lexFilter === 'locked' && it.status !== 'locked') return false;
      if (lexFilter === 'review' && it.status !== 'review') return false;
      if (lexFilter === 'remove' && it.status !== 'remove') return false;
      if (lexFilter === 'renames' && !(it.note || '').includes('Canon ')) return false;
      if (!q) return true;
      return (
        (it.title || '').toLowerCase().includes(q) ||
        (it.phonetic || '').toLowerCase().includes(q) ||
        (it.ipa || '').toLowerCase().includes(q) ||
        (it.note || '').toLowerCase().includes(q) ||
        (it.slug || '').toLowerCase().includes(q)
      );
    });
    if (lexCount) lexCount.textContent = `${list.length} / ${lexItems.length}`;
    lexList.innerHTML = list
      .map(it => {
        const isRename = (it.note || '').includes('Canon ');
        const badgeCls = it.status === 'remove' ? 'remove' : isRename ? 'rename' : it.status === 'review' ? 'review' : 'locked';
        const badgeTxt = it.status === 'remove' ? 'Remove' : isRename ? 'Rename' : it.status === 'review' ? 'Flagged' : 'Locked';
        const sub = [it.phonetic, it.ipa, it.note].filter(Boolean).join(' · ') || '—';
        return `<button type="button" class="ve-lex-row${it.id === selectedLexId ? ' on' : ''}" data-id="${it.id}">
          <span class="ve-lex-idx">#${it.idx || it.id}</span>
          <span class="ve-lex-main">
            <div class="ve-lex-t">${(it.title || '').replace(/</g, '&lt;')}</div>
            <div class="ve-lex-sub">${sub.replace(/</g, '&lt;')}</div>
          </span>
          <span class="ve-lex-tag ${badgeCls}">${badgeTxt}</span>
        </button>`;
      })
      .join('');
    lexList.querySelectorAll('.ve-lex-row').forEach(btn => {
      btn.addEventListener('click', () => {
        const it = lexItems.find(x => x.id === Number(btn.dataset.id));
        if (it) selectLexItem(it);
      });
    });
  }

  async function openLexicon() {
    if (!lexModal) return;
    lexModal.classList.add('open');
    if (lexItems === null) {
      if (lexList) lexList.innerHTML = '<div style="color:#8f8a82;padding:24px;text-align:center">Loading Master Lexicon...</div>';
      try {
        const r = await fetch('/api/admin/lexicon');
        if (!r.ok) throw new Error('Load failed');
        const data = await r.json();
        lexItems = data.items || [];
        renderLexicon();
      } catch {
        if (lexList) lexList.innerHTML = '<div style="color:#e6a199;padding:24px;text-align:center">Failed to load Lexicon.</div>';
      }
    } else {
      renderLexicon();
    }
    setTimeout(() => lexSearch?.focus(), 40);
  }

  openLexBtn?.addEventListener('click', openLexicon);
  lexClose?.addEventListener('click', () => lexModal?.classList.remove('open'));
  lexModal?.addEventListener('click', e => {
    if (e.target === lexModal) lexModal.classList.remove('open');
  });
  lexSearch?.addEventListener('input', renderLexicon);
  lexFilters?.querySelectorAll('.ve-lex-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      lexFilter = btn.dataset.f || 'all';
      lexFilters.querySelectorAll('.ve-lex-pill').forEach(b => b.classList.toggle('on', b === btn));
      renderLexicon();
    });
  });
  lexNew?.addEventListener('click', () => {
    selectLexItem({ id: 'new', title: '', phonetic: '', ipa: '', status: 'locked', category: 'unsorted', note: '' });
    setTimeout(() => lexTitle?.focus(), 30);
  });

  lexSave?.addEventListener('click', async () => {
    if (!selectedLexId) return;
    const newTitle = (lexTitle?.value || '').trim();
    if (!newTitle) return showToast('Canon name is required', 2200);
    const existing = selectedLexId === 'new' ? null : lexItems?.find(x => x.id === selectedLexId);
    const doSync = lexSync ? lexSync.checked : true;
    if (existing && existing.title !== newTitle && doSync) {
      if (!window.confirm(`Rename "${existing.title}" → "${newTitle}" sitewide across all articles, journal chapters, and pages (with 301 redirect)?`)) return;
    }
    lexSave.disabled = true;
    const origLabel = lexSave.textContent;
    lexSave.textContent = 'Saving…';
    setLexStatus('Saving & syncing to D1…', 'busy');
    try {
      const res = await fetch('/api/admin/lexicon/save', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          id: existing ? existing.id : null,
          title: newTitle,
          slug: existing?.slug || '',
          category: (lexCat?.value || 'unsorted').trim(),
          phonetic: (lexPhon?.value || '').trim(),
          ipa: (lexIpa?.value || '').trim(),
          status: lexStatus?.value || 'locked',
          note: (lexNote?.value || '').trim(),
          syncSitewide: doSync
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Save failed');
      if (existing) {
        const idx = lexItems.findIndex(x => x.id === existing.id);
        if (idx >= 0) lexItems[idx] = data.item;
      } else {
        lexItems.push(data.item);
        lexItems.sort((a, b) => (a.title || '').localeCompare(b.title || '', undefined, { sensitivity: 'base' }));
      }
      selectLexItem(data.item);
      renderLexicon();
      const s = data.sync || {};
      const doneMsg = s.renamed
        ? `✓ Renamed & synced sitewide (${s.articlesUpdated} articles · ${s.chaptersUpdated} chapters · ${s.pagesUpdated} pages · 301 redirect live)`
        : s.dossierUpdated
        ? '✓ Saved & synced pronunciation to article Dossier'
        : '✓ Saved to Master Lexicon';
      setLexStatus(doneMsg, 'ok');
      showToast(doneMsg, 3600);
    } catch (err) {
      const errMsg = `✕ ${err.message || 'Save failed'}`;
      setLexStatus(errMsg, 'err');
      showToast(errMsg, 3200);
    } finally {
      lexSave.textContent = origLabel;
      lexSave.disabled = false;
    }
  });

  lexDel?.addEventListener('click', async () => {
    if (!selectedLexId || selectedLexId === 'new') return;
    const it = lexItems?.find(x => x.id === selectedLexId);
    if (!it) return;
    const delArt = it.slug && window.confirm(`Also DELETE the live article "${it.title}" (/articles/${it.slug}/) from elorae.world? Click OK to delete both article & lexicon row, or Cancel to keep the article.`);
    if (!delArt && !window.confirm(`Delete "${it.title}" from the Master Lexicon only?`)) return;
    lexDel.disabled = true;
    try {
      const res = await fetch('/api/admin/lexicon/delete', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: it.id, deleteArticle: Boolean(delArt) })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Delete failed');
      lexItems = lexItems.filter(x => x.id !== it.id);
      selectLexItem(null);
      renderLexicon();
      showToast(data.articleDeleted ? 'Deleted lexicon entry & article' : 'Deleted lexicon entry', 2400);
    } catch (err) {
      showToast(err.message || 'Delete failed', 2600);
    } finally {
      lexDel.disabled = false;
    }
  });

  document.addEventListener('keydown', e => {
    if (!overlay.classList.contains('open')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      save();
    } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      overlay.querySelector('[data-action="dlg"]')?.click();
    } else if (e.key === 'Escape') {
      if (lexModal?.classList.contains('open')) {
        lexModal.classList.remove('open');
      } else if (galModal?.classList.contains('open')) {
        galModal.classList.remove('open');
      } else {
        close();
      }
    }
  });
})();
