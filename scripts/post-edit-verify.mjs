#!/usr/bin/env node
// Fast PostToolUse syntax verifier for elorae-v2 (.js, .mjs, .json).
// Runs in ~35ms after write_file / edit_file and surfaces syntax errors immediately.

import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { raw += c; });
process.stdin.on('end', () => {
  try {
    const payload = raw.trim() ? JSON.parse(raw) : {};
    const p = String(payload?.toolCall?.args?.Path || '');
    if (!p || !fs.existsSync(p)) {
      process.stdout.write('{}');
      process.exit(0);
    }

    if (/\.(?:js|mjs|cjs)$/i.test(p)) {
      try {
        execFileSync(process.execPath, ['--check', p], { stdio: 'pipe' });
      } catch (e) {
        const msg = String(e.stderr || e.message).trim().slice(0, 400);
        process.stdout.write(JSON.stringify({
          overwriteResult: `[PostToolUse Syntax Check FAILED on ${p}]\n${msg}`
        }));
        process.exit(0);
      }
    } else if (/\.json$/i.test(p)) {
      try {
        JSON.parse(fs.readFileSync(p, 'utf8'));
      } catch (e) {
        process.stdout.write(JSON.stringify({
          overwriteResult: `[PostToolUse JSON Parse FAILED on ${p}]\n${e.message}`
        }));
        process.exit(0);
      }
    }

    process.stdout.write('{}');
  } catch {
    process.stdout.write('{}');
  }
  process.exit(0);
});
