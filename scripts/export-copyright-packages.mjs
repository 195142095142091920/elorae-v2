#!/usr/bin/env node
/**
 * export-copyright-packages.mjs
 * Compiles two clean, print-ready manuscript packages from D1 (elorae-db) for U.S. Copyright Office (eCO) upload:
 *   1. Elorae_Human_Canon_Codex_Atlas_2026 (.html + .pdf) — Pure human-authored Codex, Atlas, and pre-AI handcrafted articles
 *   2. Elorae_Chronicles_Prologue_to_Act_III_2026 (.html + .pdf) — Full Chronicles (Prologue–Act III) for compilation/adaptation filing
 */
import fs from 'fs';
import path from 'path';
import { execSync, spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const outDir = path.join(repoRoot, 'exports');
fs.mkdirSync(outDir, { recursive: true });

function queryD1(sql) {
  const out = execSync(
    `npx wrangler d1 execute elorae-db --remote --json --command="${sql.replace(/"/g, '\\"')}"`,
    { cwd: repoRoot, encoding: 'utf8', maxBuffer: 80 * 1024 * 1024 }
  );
  return JSON.parse(out)[0]?.results || [];
}

function stripImagesAndScripts(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<figure[\s\S]*?<\/figure>/gi, '')
    .replace(/<img[^>]*>/gi, '')
    .replace(/<section[^>]*id="related"[\s\S]*?<\/section>/gi, '')
    .replace(/<a[^>]*>([\s\S]*?)<\/a>/gi, '$1');
}

function wordCount(html) {
  return String(html || '').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
}

const PRINT_CSS = `
  @page { margin: 0.9in 0.85in; }
  body { font-family: Georgia, "Palatino Linotype", serif; font-size: 11pt; line-height: 1.62; color: #1a1a1a; max-width: 7.2in; margin: 0 auto; }
  .cover { page-break-after: always; text-align: center; padding-top: 2.6in; }
  .cover h1 { font-size: 28pt; font-weight: 400; letter-spacing: 0.04em; margin: 0 0 14px; }
  .cover .sub { font-size: 13pt; font-style: italic; color: #444; margin: 0 0 36px; }
  .cover .by { font-size: 12pt; letter-spacing: 0.14em; text-transform: uppercase; margin: 0 0 8px; }
  .cover .copy { font-size: 10pt; color: #555; margin-top: 48px; }
  .part-title { page-break-before: always; font-size: 18pt; font-weight: 400; border-bottom: 1px solid #999; padding-bottom: 6px; margin: 24px 0 18px; }
  article.entry { margin-bottom: 28px; page-break-inside: avoid; }
  article.chapter { page-break-before: always; margin-bottom: 36px; }
  h2 { font-size: 15pt; font-weight: 600; margin: 20px 0 8px; }
  h3 { font-size: 12pt; font-weight: 600; margin: 14px 0 6px; }
  p { margin: 0 0 10px; text-align: left; }
  blockquote { margin: 10px 24px; padding-left: 12px; border-left: 2px solid #888; font-style: italic; color: #333; }
  ul, dl { margin: 6px 0 12px 20px; }
  dt { font-weight: 600; }
  dd { margin: 0 0 6px 14px; }
`;

function wrapDoc(title, subtitle, bodyHtml) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}</title>
<style>${PRINT_CSS}</style>
</head>
<body>
<div class="cover">
  <h1>${title}</h1>
  <p class="sub">${subtitle}</p>
  <p class="by">By Ward</p>
  <p class="copy">&copy; 2026 Ward. All rights reserved.<br>Compiled ${new Date().toISOString().slice(0, 10)}</p>
</div>
${bodyHtml}
</body>
</html>`;
}

// 1. Package 1: Pure Human Canon (Codex + Atlas + Pre-Big-Pass Original Handcrafted Articles)
const pages = queryD1(`SELECT slug, kind, title, body_html FROM pages WHERE kind IN ('codex','atlas') ORDER BY kind ASC, slug ASC;`);
const bakPath = 'C:/Users/User/.gemini/antigravity/brain/66c6fbe9-2e34-4146-9a4d-14ca1b02aa28/scratch/articles_backup_full.json';
let humanArticles = [];
if (fs.existsSync(bakPath)) {
  const buf = fs.readFileSync(bakPath);
  const txt = (buf[0] === 0xff && buf[1] === 0xfe) ? buf.slice(2).toString('utf16le') : buf.toString('utf8');
  const allBak = JSON.parse(txt)[0]?.results || [];
  // Keep original pre-Big-Pass handcrafted articles with real prose (>= 80 words of human lore)
  humanArticles = allBak
    .filter(a => a.body_html && /id="lore"|class="art-life"/.test(a.body_html) && wordCount(stripImagesAndScripts(a.body_html)) >= 80)
    .sort((a, b) => a.title.localeCompare(b.title));
}

const p1Sections = [];
p1Sections.push(`<h1 class="part-title">Part I &mdash; Codex &amp; Atlas</h1>`);
for (const p of pages) {
  const clean = stripImagesAndScripts(p.body_html);
  if (wordCount(clean) < 10) continue;
  p1Sections.push(`<article class="entry"><h2>${p.title}</h2>${clean}</article>`);
}
p1Sections.push(`<h1 class="part-title">Part II &mdash; Original Character &amp; World Canon</h1>`);
for (const a of humanArticles) {
  const clean = stripImagesAndScripts(a.body_html);
  p1Sections.push(`<article class="entry"><h2>${a.title}</h2>${clean}</article>`);
}

const p1Body = p1Sections.join('\n');
const p1HtmlPath = path.join(outDir, 'Elorae_Human_Canon_Codex_Atlas_2026.html');
fs.writeFileSync(p1HtmlPath, wrapDoc('Elorae: Codex, Atlas & Original Canon', 'Worldbuilding, Cosmology, Geography, and Original Character Lore', p1Body), 'utf8');
console.log(`Package 1 HTML written: ${pages.length} Codex/Atlas pages + ${humanArticles.length} original articles (~${wordCount(p1Body).toLocaleString()} words)`);

// 2. Package 2: Full Chronicles (Prologue–Act III)
const chapters = queryD1(`SELECT act, title, summary_html, chronicle_html FROM journal_chapters WHERE journal_key = 'main' ORDER BY sort_order ASC;`);
const p2Sections = chapters.map(ch => {
  const clean = stripImagesAndScripts(ch.chronicle_html || ch.summary_html || '');
  return `<article class="chapter"><h2>${ch.act ? ch.act + ' &middot; ' : ''}${ch.title}</h2>${clean}</article>`;
});
const p2Body = p2Sections.join('\n');
const p2HtmlPath = path.join(outDir, 'Elorae_Chronicles_Prologue_to_Act_III_2026.html');
fs.writeFileSync(p2HtmlPath, wrapDoc('The Chronicles of Elorae', 'Prologue through Act III', p2Body), 'utf8');
console.log(`Package 2 HTML written: ${chapters.length} chapters (~${wordCount(p2Body).toLocaleString()} words)`);

// 3. Filing Notes for copyright.gov (eCO)
const notes = `U.S. COPYRIGHT OFFICE (copyright.gov / eCO) FILING NOTES FOR ELORAE
Author / Pseudonym: Ward
Notice: © 2026 Ward. All rights reserved.

------------------------------------------------------------------------
PACKAGE 1 — PURE HUMAN CANON (STRONGEST CORE IP FILING)
File: Elorae_Human_Canon_Codex_Atlas_2026.pdf (or .html)
Contents: ${pages.length} Codex & Atlas lore pages + ${humanArticles.length} original handcrafted articles (~${wordCount(p1Body).toLocaleString()} words, text-only, zero AI images included).
- Type of Work: Literary Work
- Author: Check "Pseudonymous" -> Pseudonym: Ward
- Claimant: "Ward" (keeps legal name off public catalog; 95/120 yr term) OR your legal name (life + 70 yrs).
- Limitation of Claim: Leave blank (100% human-authored text).

------------------------------------------------------------------------
PACKAGE 2 — THE CHRONICLES OF ELORAE (OPTIONAL COMPILATION/ADAPTATION FILING)
File: Elorae_Chronicles_Prologue_to_Act_III_2026.pdf (or .html)
Contents: ${chapters.length} chapters, Prologue through Act III (~${wordCount(p2Body).toLocaleString()} words, text-only).
- Type of Work: Literary Work
- Author: Check "Pseudonymous" -> Pseudonym: Ward
- Limitation of Claim -> Material Excluded (Other):
  "AI-generated prose text."
- Limitation of Claim -> New Material Included (Other):
  "Original plot, story structure, characters, worldbuilding, human-authored dialogue, human edits, and creative selection and arrangement."
`;
fs.writeFileSync(path.join(outDir, 'COPYRIGHT_FILING_NOTES.txt'), notes, 'utf8');

// 4. Render clean PDFs via Edge or Chrome headless if installed
const browsers = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
];
const browser = browsers.find(b => fs.existsSync(b));
if (browser) {
  for (const base of ['Elorae_Human_Canon_Codex_Atlas_2026', 'Elorae_Chronicles_Prologue_to_Act_III_2026']) {
    const htmlFile = path.join(outDir, base + '.html');
    const pdfFile = path.join(outDir, base + '.pdf');
    const res = spawnSync(browser, [
      '--headless=new',
      '--disable-gpu',
      '--no-pdf-header-footer',
      `--print-to-pdf=${pdfFile}`,
      'file:///' + htmlFile.replace(/\\/g, '/')
    ], { timeout: 120000 });
    if (res.status === 0 && fs.existsSync(pdfFile)) {
      console.log(`PDF generated: ${pdfFile} (${(fs.statSync(pdfFile).size / 1024 / 1024).toFixed(2)} MB)`);
    } else {
      console.warn(`PDF render returned status ${res.status} for ${base}`);
    }
  }
} else {
  console.log('No headless Chrome/Edge found; HTML files are print-ready for Save as PDF.');
}
