/**
 * Elorae Art Rename Sync (Foundry VTT v12–v14)
 * Watches worlds/<worldId>/art/renames.json and rewrites matching asset paths
 * across all Foundry Documents using Foundry's native Document.update() API.
 * GM-only, idempotent, zero external DB writes.
 */

export const MODULE_ID = 'elorae-art-sync';
const POLL_MS = 60_000;
const EXTS = ['.webp', '.png', '.jpg', '.jpeg'];

/**
 * Replace any matching filename (raw or URI-encoded, matching .webp/.png/.jpg/.jpeg stem)
 * within a string path or HTML snippet.
 */
export function rewriteAssetString(input, renames) {
  if (typeof input !== 'string' || !input) return input;
  let out = input;
  for (const r of renames) {
    const oldStem = String(r.old_key || '').replace(/\.(webp|png|jpe?g)$/i, '');
    const newStem = String(r.new_key || '').replace(/\.(webp|png|jpe?g)$/i, '');
    if (!oldStem || !newStem || oldStem === newStem) continue;
    for (const ext of EXTS) {
      const oldRaw = oldStem + ext;
      const newRaw = newStem + ext;
      const oldEnc = encodeURIComponent(oldRaw);
      const newEnc = encodeURIComponent(newRaw);
      if (out.includes('/' + oldRaw)) out = out.split('/' + oldRaw).join('/' + newRaw);
      if (oldEnc !== oldRaw && out.includes('/' + oldEnc)) out = out.split('/' + oldEnc).join('/' + newEnc);
      if (out === oldRaw) out = newRaw;
      if (out === oldEnc) out = newEnc;
    }
  }
  return out;
}

/**
 * Apply an array of rename entries to all Foundry world collections via native .update() calls.
 * Returns { updatedDocs, details }.
 */
export async function applyRenamesToWorld(gameObj, renames) {
  if (!Array.isArray(renames) || !renames.length) return { updatedDocs: 0, details: [] };
  let updatedDocs = 0;
  const details = [];

  // 1. Actors (+ prototypeToken)
  for (const actor of gameObj.actors || []) {
    const patch = {};
    const img2 = rewriteAssetString(actor.img, renames);
    if (img2 !== actor.img) patch.img = img2;
    const tokSrc = actor.prototypeToken?.texture?.src;
    const tok2 = rewriteAssetString(tokSrc, renames);
    if (tok2 !== tokSrc) patch['prototypeToken.texture.src'] = tok2;
    if (Object.keys(patch).length) {
      await actor.update(patch);
      updatedDocs++;
      details.push(`Actor: ${actor.name}`);
    }
  }

  // 2. Scenes (+ background, foreground, thumb, embedded tokens, tiles, notes)
  for (const scene of gameObj.scenes || []) {
    const patch = {};
    const bg = scene.background?.src;
    const bg2 = rewriteAssetString(bg, renames);
    if (bg2 !== bg) patch['background.src'] = bg2;
    const fg2 = rewriteAssetString(scene.foreground, renames);
    if (fg2 !== scene.foreground) patch.foreground = fg2;
    const th2 = rewriteAssetString(scene.thumb, renames);
    if (th2 !== scene.thumb) patch.thumb = th2;
    if (Object.keys(patch).length) {
      await scene.update(patch);
      updatedDocs++;
      details.push(`Scene: ${scene.name}`);
    }

    const tokUpdates = [];
    for (const tok of scene.tokens || []) {
      const s = tok.texture?.src;
      const s2 = rewriteAssetString(s, renames);
      if (s2 !== s) tokUpdates.push({ _id: tok.id, 'texture.src': s2 });
    }
    if (tokUpdates.length) {
      await scene.updateEmbeddedDocuments('Token', tokUpdates);
      updatedDocs += tokUpdates.length;
      details.push(`Scene Tokens (${tokUpdates.length}): ${scene.name}`);
    }

    const tileUpdates = [];
    for (const tile of scene.tiles || []) {
      const s = tile.texture?.src;
      const s2 = rewriteAssetString(s, renames);
      if (s2 !== s) tileUpdates.push({ _id: tile.id, 'texture.src': s2 });
    }
    if (tileUpdates.length) {
      await scene.updateEmbeddedDocuments('Tile', tileUpdates);
      updatedDocs += tileUpdates.length;
      details.push(`Scene Tiles (${tileUpdates.length}): ${scene.name}`);
    }
  }

  // 3. Journal Entries (image pages + inline HTML <img>)
  for (const journal of gameObj.journal || []) {
    const pageUpdates = [];
    for (const page of journal.pages || []) {
      const pPatch = { _id: page.id };
      let changed = false;
      const src2 = rewriteAssetString(page.src, renames);
      if (src2 !== page.src) { pPatch.src = src2; changed = true; }
      const html = page.text?.content;
      const html2 = rewriteAssetString(html, renames);
      if (html2 !== html) { pPatch['text.content'] = html2; changed = true; }
      if (changed) pageUpdates.push(pPatch);
    }
    if (pageUpdates.length) {
      await journal.updateEmbeddedDocuments('JournalEntryPage', pageUpdates);
      updatedDocs += pageUpdates.length;
      details.push(`Journal (${pageUpdates.length} pg): ${journal.name}`);
    }
  }

  // 4. Items & Macros
  for (const [label, col] of [['Item', gameObj.items], ['Macro', gameObj.macros]]) {
    for (const doc of col || []) {
      const img2 = rewriteAssetString(doc.img, renames);
      if (img2 !== doc.img) {
        await doc.update({ img: img2 });
        updatedDocs++;
        details.push(`${label}: ${doc.name}`);
      }
    }
  }

  // 5. RollTables
  for (const tbl of gameObj.tables || []) {
    const img2 = rewriteAssetString(tbl.img, renames);
    if (img2 !== tbl.img) {
      await tbl.update({ img: img2 });
      updatedDocs++;
      details.push(`Table: ${tbl.name}`);
    }
    const resUpdates = [];
    for (const r of tbl.results || []) {
      const r2 = rewriteAssetString(r.img, renames);
      if (r2 !== r.img) resUpdates.push({ _id: r.id, img: r2 });
    }
    if (resUpdates.length) {
      await tbl.updateEmbeddedDocuments('TableResult', resUpdates);
      updatedDocs += resUpdates.length;
      details.push(`Table Results (${resUpdates.length}): ${tbl.name}`);
    }
  }

  return { updatedDocs, details };
}

// Foundry runtime bootstrap (skipped cleanly when imported in Node unit tests)
if (typeof Hooks !== 'undefined' && typeof game !== 'undefined') {
  Hooks.once('init', () => {
    game.settings.register(MODULE_ID, 'lastAppliedId', {
      name: 'Last Applied Rename ID',
      scope: 'world',
      config: false,
      type: Number,
      default: 0
    });
  });

  async function syncNow(manual = false) {
    if (!game.user?.isGM) return;
    const manifestUrl = `worlds/${game.world.id}/art/renames.json?t=${Date.now()}`;
    let data;
    try {
      const res = await fetch(manifestUrl, { cache: 'no-store' });
      if (!res.ok) {
        if (manual) ui.notifications?.info('Elorae Art Sync: no renames.json found yet.');
        return;
      }
      data = await res.json();
    } catch {
      return;
    }

    const lastId = Number(game.settings.get(MODULE_ID, 'lastAppliedId') || 0);
    const all = Array.isArray(data?.renames) ? data.renames : [];
    const pending = all.filter(r => Number(r.id) > lastId).sort((a, b) => Number(a.id) - Number(b.id));
    if (!pending.length) {
      if (manual) ui.notifications?.info('Elorae Art Sync: everything is already up to date.');
      return;
    }

    const { updatedDocs, details } = await applyRenamesToWorld(game, pending);
    const maxId = Math.max(...pending.map(r => Number(r.id)));
    await game.settings.set(MODULE_ID, 'lastAppliedId', maxId);
    console.log(`[${MODULE_ID}] Applied ${pending.length} rename(s); updated ${updatedDocs} Foundry document(s):`, details);
    if (updatedDocs > 0 || manual) {
      ui.notifications?.info(`Elorae Art Sync: applied ${pending.length} rename(s) across ${updatedDocs} Foundry document(s).`);
    }
  }

  Hooks.once('ready', () => {
    if (!game.user?.isGM) return;
    window.EloraeArtSync = { syncNow: () => syncNow(true) };
    syncNow(false);
    setInterval(() => syncNow(false), POLL_MS);
  });
}
