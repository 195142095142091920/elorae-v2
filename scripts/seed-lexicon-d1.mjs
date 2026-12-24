import fs from 'fs';
import { execFileSync } from 'child_process';

const p = JSON.parse(fs.readFileSync('C:/Users/User/elorae-v2/scripts/pronunciation-progress.json', 'utf8'));
const now = new Date().toISOString();
const escSql = s => String(s ?? '').replace(/'/g, "''");

const lines = ['DELETE FROM lexicon;'];
for (const e of p.entries) {
  const status = (e.note || '').includes('REMOVE') ? 'remove' : (e.status || 'locked');
  lines.push(
    `INSERT INTO lexicon (idx, slug, title, category, phonetic, ipa, status, note, updated_at) VALUES (` +
      `${Number(e.idx || 0)}, '${escSql(e.slug)}', '${escSql(e.title)}', '${escSql(e.category)}', ` +
      `'${escSql(e.phonetic || '')}', '${escSql(e.ipa || '')}', '${escSql(status)}', '${escSql(e.note || '')}', '${escSql(now)}');`
  );
}

const sqlPath = 'C:/Users/User/.gemini/antigravity/brain/66c6fbe9-2e34-4146-9a4d-14ca1b02aa28/scratch/seed_lexicon.sql';
fs.writeFileSync(sqlPath, lines.join('\n'), 'utf8');
console.log(`Generated ${lines.length - 1} INSERT statements -> ${sqlPath}`);
