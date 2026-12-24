import fs from 'fs';

const lexPath = 'C:/Users/User/elorae-v2/scripts/pronunciation-lexicon.json';
const progPath = 'C:/Users/User/elorae-v2/scripts/pronunciation-progress.json';

const raw = fs.readFileSync(process.argv[2], 'utf8');
const items = JSON.parse(raw);
const lex = JSON.parse(fs.readFileSync(lexPath, 'utf8'));
const prog = JSON.parse(fs.readFileSync(progPath, 'utf8'));

for (const item of items) {
  const e = prog.entries.find(x => x.idx === item.idx);
  if (!e) continue;
  if (item.review) {
    e.status = 'review';
    e.note = item.note || 'Needs review';
  } else if (item.skip) {
    e.status = 'skipped';
  } else {
    e.phonetic = item.phonetic;
    e.ipa = item.ipa;
    e.status = 'locked';
    if (item.note) e.note = item.note;
    lex[e.title] = item.phonetic;
    if (e.title.includes('\u2019')) {
      lex[e.title.replace(/\u2019/g, "'")] = item.phonetic;
    }
  }
  if (item.idx > prog.cursor) prog.cursor = item.idx;
}

fs.writeFileSync(lexPath, JSON.stringify(lex, null, 2));
fs.writeFileSync(progPath, JSON.stringify(prog, null, 2));

const locked = prog.entries.filter(x => x.status === 'locked').length;
const review = prog.entries.filter(x => x.status === 'review').length;
console.log(`Saved ${items.length} items. Cursor: ${prog.cursor}/${prog.total} (Locked: ${locked}, Review: ${review})`);
