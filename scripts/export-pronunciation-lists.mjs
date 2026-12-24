import fs from 'fs';

const p = JSON.parse(fs.readFileSync('C:/Users/User/elorae-v2/scripts/pronunciation-progress.json', 'utf8'));
const rem = p.entries.slice(270);
const lockedCount = p.entries.filter(x => x.status === 'locked').length;
const reviewCount = p.entries.filter(x => x.status === 'review').length;

const remLines = [
  '# Elorae Pronunciation Index — Remaining (271–535 of 535)',
  '',
  `Progress: **${lockedCount} locked** · **${reviewCount} flagged** · **${rem.length} remaining**`,
  '',
  '| # | Name | Category |',
  '|---|---|---|',
  ...rem.map(e => `| ${e.idx} | ${e.title} | ${e.category} |`)
];
fs.writeFileSync('C:/Users/User/elorae-v2/scripts/pronunciation-remaining-271-535.md', remLines.join('\n'));

const fullLines = [
  '# Elorae Pronunciation Lexicon — Full Index (1–535)',
  '',
  `Progress: **${lockedCount} locked** · **${reviewCount} flagged** · **${rem.length} remaining**`,
  '',
  '| # | Name | Status | Respelling | IPA | Notes |',
  '|---|---|---|---|---|---|',
  ...p.entries.map(e => `| ${e.idx} | ${e.title} | ${e.status} | ${e.phonetic || ''} | ${e.ipa || ''} | ${e.note || ''} |`)
];
fs.writeFileSync('C:/Users/User/elorae-v2/scripts/pronunciation-master-list.md', fullLines.join('\n'));

console.log(`Exported ${rem.length} remaining and ${p.entries.length} total entries.`);
