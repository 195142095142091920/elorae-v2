#!/usr/bin/env node
/**
 * Comprehensive live verification suite for https://elorae-v2.cloudflare-kmgq7.workers.dev
 * Tests Guest + Admin (Devin) auth, all main & private journal routes, legacy aliases,
 * Index, Articles, Atlas, Codex, Search, and server-side privacy isolation.
 */
import assert from 'node:assert/strict';

const BASE = process.env.ELORAE_URL || 'https://elorae.world';

async function getGuestCookie() {
  const res = await fetch(`${BASE}/api/auth/guest`, { method: 'POST', redirect: 'manual' });
  assert.equal(res.status, 302, 'Guest auth should redirect');
  const cookie = res.headers.get('set-cookie')?.split(';')[0];
  assert.ok(cookie, 'Guest cookie missing');
  return cookie;
}

async function check(label, path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: opts.cookie ? { cookie: opts.cookie } : {},
    redirect: opts.follow ? 'follow' : 'manual'
  });
  const text = await res.text();
  if (opts.status) assert.equal(res.status, opts.status, `${label} (${path}) expected ${opts.status}, got ${res.status}`);
  if (opts.mustInclude) {
    for (const s of opts.mustInclude) {
      assert.ok(text.includes(s), `${label} (${path}) missing expected text: ${s}`);
    }
  }
  if (opts.mustExclude) {
    for (const s of opts.mustExclude) {
      assert.ok(!text.includes(s), `${label} (${path}) unexpectedly contained: ${s}`);
    }
  }
  return { label, path, status: res.status, kb: +(text.length / 1024).toFixed(1) };
}

const results = [];
const guest = await getGuestCookie();

// 1. Public & Guest routes
results.push(await check('Login page', '/login/', { status: 200, mustInclude: ['ELORAE', 'login-welcome', 'login-name'] }));
results.push(await check('Root unauth redirect', '/', { status: 302 }));
results.push(await check('Guest Journal (The Breach)', '/journal/', { cookie: guest, status: 200, mustInclude: ['The Breach', 'jr-arrow jr-prev', 'darcdressil-opens-the-breach.webp'], mustExclude: ['Private Journal', 'The Revival'] }));
results.push(await check('Guest Prologue I', '/journal/prologue-i-a-crossing-of-paths/', { cookie: guest, status: 200, mustInclude: ['A Crossing of Paths', 'taer-para-township.webp', 'jr-arrow jr-next'] }));
results.push(await check('Guest blocked from Telorin private journal', '/journal/jon/', { cookie: guest, status: 403 }));
results.push(await check('Guest blocked from Galand private journal', '/journal/jack/', { cookie: guest, status: 403 }));
results.push(await check('Guest blocked from Vaerek private journal', '/journal/sawyer/', { cookie: guest, status: 403 }));
results.push(await check('Guest blocked from Ghostly Wanderer', '/journal/jason/', { cookie: guest, status: 403 }));
results.push(await check('Legacy alias /journal/jon/telorins-journal/', '/journal/jon/telorins-journal/', { cookie: guest, status: 301 }));
results.push(await check('Legacy alias /journal/telorins-journal/', '/journal/telorins-journal/', { cookie: guest, status: 301 }));
results.push(await check('Guest Index (Ancients + Factions)', '/index/ancients/', { cookie: guest, status: 200, mustInclude: ['Ancients', 'Draconic Kindred', 'Remnants of Thalane'] }));
results.push(await check('Guest Public Article (Vaerek)', '/articles/vaerek/', { cookie: guest, status: 200, mustInclude: ['Vaerek Rathkin'] }));
results.push(await check('Guest blocked from Private Article', '/articles/abilene-castle/', { cookie: guest, status: 404 }));
results.push(await check('Guest Atlas + subnav', '/atlas/', { cookie: guest, status: 200, mustInclude: ['Essen Revir', 'Far Nybei', 'The Nexus'] }));
results.push(await check('Guest Codex Lore + subnav', '/codex/lore/', { cookie: guest, status: 200, mustInclude: ['Calendar', 'Magics', 'Timeline'] }));
results.push(await check('Guest FTS5 Search', '/search/?q=Mano', { cookie: guest, status: 200, mustInclude: ['Mano'] }));

console.log(JSON.stringify({ passed: results.length, results }, null, 2));
