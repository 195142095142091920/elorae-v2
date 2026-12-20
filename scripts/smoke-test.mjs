#!/usr/bin/env node
/**
 * Boots `wrangler dev` on port 8799, verifies all core Elorae v2 routes + server-side privacy gating, and exits.
 */
import { spawn } from 'node:child_process';

const proc = spawn('npx', ['wrangler', 'dev', '--port', '8799', '--local'], {
  cwd: 'C:\\Users\\User\\elorae-v2',
  shell: true,
  stdio: ['ignore', 'pipe', 'pipe']
});

let ready = false;
let logs = '';
proc.stdout.on('data', d => {
  const s = d.toString();
  logs += s;
  if (s.includes('Ready on') || s.includes('8799')) ready = true;
});
proc.stderr.on('data', d => { logs += d.toString(); });

async function waitForReady() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch('http://127.0.0.1:8799/api/health');
      if (r.ok) return;
    } catch {}
    await new Promise(r => setTimeout(r, 500));
  }
  throw new Error('wrangler dev did not become ready:\n' + logs.slice(-1200));
}

try {
  await waitForReady();
  const results = {};

  // 1. Health & counts
  const health = await fetch('http://127.0.0.1:8799/api/health').then(r => r.json());
  results.health = health;

  // 2. Unauthenticated root redirects to /login/
  const rootRes = await fetch('http://127.0.0.1:8799/', { redirect: 'manual' });
  results.rootRedirect = `${rootRes.status} -> ${rootRes.headers.get('location')}`;

  // 3. Guest login sets HttpOnly cookie and redirects to /journal/
  const guestRes = await fetch('http://127.0.0.1:8799/api/auth/guest', { method: 'POST', redirect: 'manual' });
  const cookie = guestRes.headers.get('set-cookie')?.split(';')[0] || '';
  results.guestAuth = `${guestRes.status} -> ${guestRes.headers.get('location')} (cookie: ${Boolean(cookie)})`;

  const headers = { cookie };

  // 4. Journal, Index, Public Article, Codex, Search
  const journalRes = await fetch('http://127.0.0.1:8799/journal/', { headers });
  const journalHtml = await journalRes.text();
  results.journal = { status: journalRes.status, kb: +(journalHtml.length / 1024).toFixed(1), hasSummary: journalHtml.includes('Summary') };

  const indexRes = await fetch('http://127.0.0.1:8799/index/ancients/', { headers });
  const indexHtml = await indexRes.text();
  results.index = { status: indexRes.status, kb: +(indexHtml.length / 1024).toFixed(1), leaksPrivateBadge: indexHtml.includes('<span class="v2-badge">') };

  const pubArt = await fetch('http://127.0.0.1:8799/articles/vaerek/', { headers });
  results.publicArticleVaerek = pubArt.status;

  // 5. Server-side privacy check: Devin-only article MUST return 404 to guest
  const privArt = await fetch('http://127.0.0.1:8799/articles/abilene-castle/', { headers });
  results.privateArticleBlockedForGuest = privArt.status;

  // 6. Server-side FTS5 search
  const searchRes = await fetch('http://127.0.0.1:8799/search/?q=Mano', { headers });
  const searchHtml = await searchRes.text();
  results.searchMano = { status: searchRes.status, hasResults: searchHtml.includes('Mano') };

  // 7. Static WebP asset served cleanly
  const mediaRes = await fetch('http://127.0.0.1:8799/media/Caurobor.webp');
  results.webpMediaCaurobor = { status: mediaRes.status, contentType: mediaRes.headers.get('content-type') };

  console.log(JSON.stringify(results, null, 2));
} finally {
  proc.kill();
  process.exit(0);
}
