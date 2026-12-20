#!/usr/bin/env node
/**
 * Automated backup script: exports all D1 tables from Cloudflare to local JSON snapshots
 * so D always owns portable, git-trackable backups of all Elorae lore.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '..', 'backups', new Date().toISOString().slice(0, 10));
fs.mkdirSync(OUT_DIR, { recursive: true });

for (const table of ['articles', 'journal_chapters', 'pages', 'media', 'revisions']) {
  const raw = execFileSync(
    'npx',
    ['wrangler', 'd1', 'execute', 'elorae-db', '--remote', '--json', '--command', `SELECT * FROM ${table};`],
    { encoding: 'utf8', shell: true }
  );
  fs.writeFileSync(path.join(OUT_DIR, `${table}.json`), raw);
}

console.log(`Backup written to ${OUT_DIR}`);
