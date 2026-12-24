import fs from 'fs';

const p = JSON.parse(fs.readFileSync('C:/Users/User/elorae-v2/scripts/pronunciation-progress.json', 'utf8'));
const pending = p.entries.filter(x => x.status === 'pending');
const locked = p.entries.filter(x => x.status === 'locked');
const removes = p.entries.filter(x => (x.note || '').includes('REMOVE'));
const renames = p.entries.filter(x => (x.note || '').includes('Canon '));
const flags = p.entries.filter(x => x.status === 'review' && !(x.note || '').includes('REMOVE'));

const lines = [
  '# Elorae Index Audit — Canon Action Items (1–535)',
  '',
  `Summary: **${locked.length} locked** · **${renames.length} canon renames/respellings** · **${removes.length} removals** · **${flags.length} flagged for review** · **${pending.length} pending**`,
  '',
  '## 1. Canon Renames & Respellings',
  '| # | Current Title | Slug | Action / Note |',
  '|---|---|---|---|',
  ...renames.map(e => `| ${e.idx} | ${e.title} | \`${e.slug}\` | ${e.note} |`),
  '',
  '## 2. Articles Marked for Removal',
  '| # | Title | Slug | Note |',
  '|---|---|---|---|',
  ...removes.map(e => `| ${e.idx} | ${e.title} | \`${e.slug}\` | ${e.note} |`),
  '',
  '## 3. Flagged for Review / Context Check',
  '| # | Title | Slug | Category | Note |',
  '|---|---|---|---|---|',
  ...flags.map(e => `| ${e.idx} | ${e.title} | \`${e.slug}\` | ${e.category} | ${e.note || ''} |`)
];

fs.writeFileSync('C:/Users/User/elorae-v2/scripts/pronunciation-action-items.md', lines.join('\n'));
console.log(`Locked: ${locked.length}, Renames: ${renames.length}, Removes: ${removes.length}, Flags: ${flags.length}, Pending: ${pending.length}`);
