# elorae.world (v2)

Cloudflare Workers + D1 SQLite + Static WebP Assets architecture for [elorae.world](https://elorae.world).

## Architecture

- **Runtime:** Cloudflare Workers (`src/index.ts`, Hono router, server-rendered HTML via `src/templates.ts`, signed `HttpOnly` cookie sessions via `src/auth.ts`).
- **Database:** Cloudflare D1 (`elorae-db`) storing articles, main & private journal chapters, Codex/Atlas/Index pages, FTS5 full-text search (`lore_fts`), revision history, user SHA-256 phrase hashes, and browser-uploaded WebP blobs (`media_blobs`).
- **Static Assets:** `public/` served directly from Cloudflare Workers Static Assets with 1-year immutable caching on `/media/*` (`public/_headers`), including 241 pre-converted WebP artworks, the native Rise journal engine (`public/v2-rise.js`), and the obsidian WYSIWYG editor + gallery uploader (`public/v2-editor.js`, `public/v2-editor.css`).
- **Instant Saves:** Live edits commit directly to D1 in milliseconds with automatic revision snapshots and FTS5 re-indexing—no static site rebuilds required.

## Development & Deploy

```bash
npm install
npx wrangler dev          # local preview with local D1
npx wrangler deploy       # deploy to Cloudflare Workers (elorae.world)
node scripts/verify-live.mjs
```

## Secrets

Set the session signing secret on Cloudflare Workers (never committed):

```bash
npx wrangler secret put SESSION_SECRET
```
