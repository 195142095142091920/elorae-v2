#!/usr/bin/env node
/**
 * sync-media-renames.mjs
 * Secure local PC sync for Gallery artwork renames recorded in Cloudflare D1 (media_renames).
 * Uses authenticated Wrangler CLI (no exposed API tokens, no open local ports).
 * Strictly validates single-segment filenames before touching whitelisted art folders only.
 */
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const cfgPath = path.join(__dirname, 'media-sync-folders.json');
const config = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
const folders = (config.folders || []).filter(f => fs.existsSync(f));

const SAFE_NAME = /^[^\/\\:*?"<>|\x00-\x1f]{1,120}$/;
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;

function isSafeFilename(name) {
  if (!name || !SAFE_NAME.test(name)) return false;
  if (name.includes('..') || path.basename(name) !== name) return false;
  if (RESERVED.test(name)) return false;
  return true;
}

function queryD1(sql) {
  const out = execSync(
    `npx wrangler d1 execute elorae-db --remote --json --command="${sql.replace(/"/g, '\\"')}"`,
    { cwd: repoRoot, encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 }
  );
  const parsed = JSON.parse(out);
  return parsed[0]?.results || [];
}

const pending = queryD1('SELECT id, old_key, new_key, renamed_at FROM media_renames WHERE synced_local = 0 ORDER BY id ASC;');
if (!pending.length) {
  console.log('All gallery renames are already synced locally.');
  process.exit(0);
}

console.log(`Found ${pending.length} pending gallery rename(s). Syncing across ${folders.length} local folder(s)...`);
const exts = ['.webp', '.png', '.jpg', '.jpeg'];
const syncedIds = [];

for (const row of pending) {
  const { id, old_key, new_key } = row;
  if (!isSafeFilename(old_key) || !isSafeFilename(new_key)) {
    console.warn(`[SKIP] Unsafe filename in row #${id}: ${old_key} -> ${new_key}`);
    continue;
  }
  const oldStem = old_key.replace(/\.(webp|png|jpe?g)$/i, '');
  const newStem = new_key.replace(/\.(webp|png|jpe?g)$/i, '');
  let renamedAny = false;

  for (const dir of folders) {
    for (const ext of exts) {
      const src = path.join(dir, oldStem + ext);
      const dst = path.join(dir, newStem + ext);
      // Verify resolved paths stay strictly inside dir
      if (path.dirname(src) !== path.resolve(dir) || path.dirname(dst) !== path.resolve(dir)) continue;
      if (fs.existsSync(src)) {
        if (fs.existsSync(dst)) {
          console.warn(`[COLLISION] Target already exists, skipping: ${dst}`);
        } else {
          fs.renameSync(src, dst);
          console.log(`[RENAMED] ${src} -> ${dst}`);
          renamedAny = true;
        }
      }
    }
  }
  if (!renamedAny) {
    console.log(`[INFO] No local file matched "${old_key}" (may be D1-only upload or already renamed).`);
  }
  syncedIds.push(id);
}

// Write/merge Foundry renames.json manifest into any configured Foundry worlds\*\art folder
for (const dir of folders) {
  if (!/FoundryVTT[\\\/]Data[\\\/]worlds[\\\/][^\\\/]+[\\\/]art$/i.test(path.resolve(dir))) continue;
  const manifestPath = path.join(dir, 'renames.json');
  let existing = [];
  if (fs.existsSync(manifestPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      if (Array.isArray(parsed?.renames)) existing = parsed.renames;
    } catch {}
  }
  const seen = new Set(existing.map(x => Number(x.id)));
  for (const row of pending) {
    if (!seen.has(Number(row.id)) && isSafeFilename(row.old_key) && isSafeFilename(row.new_key)) {
      existing.push({ id: Number(row.id), old_key: row.old_key, new_key: row.new_key, renamed_at: row.renamed_at });
      seen.add(Number(row.id));
    }
  }
  fs.writeFileSync(manifestPath, JSON.stringify({ updated_at: new Date().toISOString(), renames: existing }, null, 2), 'utf8');
  console.log(`[MANIFEST] Updated ${manifestPath} (${existing.length} total entries)`);
}

if (syncedIds.length) {
  queryD1(`UPDATE media_renames SET synced_local = 1 WHERE id IN (${syncedIds.join(',')});`);
  console.log(`Marked ${syncedIds.length} rename(s) synced in D1.`);
}
