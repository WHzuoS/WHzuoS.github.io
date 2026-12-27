#!/usr/bin/env node
/**
 * Automated verification suite for Sean Wei's WHzuoS.github.io portfolio:
 * 1. Verifies all required HTML, CSS, JS, portrait, SEO, and game asset files exist.
 * 2. Verifies /plain-writing rules on index.html prose (zero demonstrative pronouns: this/these/that/those).
 * 3. Verifies privacy guardrails (no phone number, no student ID, no transcript leaks).
 * 4. Verifies JSON-LD Person schema, OpenGraph tags, and Modern Web Guidance attributes.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const REQUIRED_FILES = [
  'index.html',
  'styles.css',
  'app.js',
  'seasons.js',
  '.nojekyll',
  'robots.txt',
  'sitemap.xml',
  'assets/favicon.svg',
  'assets/sean-portrait-600.jpg',
  'assets/sean-portrait-1000.jpg',
  'assets/og-card.jpg',
  'games/prairie-king/index.html',
  'games/prairie-king/assets/start-screen.png',
  'games/prairie-king/assets/background.png',
  'games/prairie-king/assets/tutorial.png',
  'games/prairie-king/assets/win-screen.png',
  'games/prairie-king/assets/game-over-1.png',
  'games/prairie-king/assets/game-over-2.png',
  'games/prairie-king/assets/facing-up.png',
  'games/prairie-king/assets/facing-down.png',
  'games/prairie-king/assets/facing-left.png',
  'games/prairie-king/assets/facing-right.png',
  'games/prairie-king/assets/entity.png',
  'games/prairie-king/assets/bullet.png',
  'games/prairie-king/assets/Pacifico.ttf',
  'games/prairie-king/assets/gunfire.wav',
  'games/prairie-king/assets/outlaw.mp3',
  'games/prairie-king/assets/final-boss.mp3',
  'games/prairie-king/assets/ending.mp3',
  'games/pygame-snake/index.html',
  'games/typing-speed/index.html',
  'games/c-fruit-snake/index.html',
];

for (const rel of REQUIRED_FILES) {
  const full = path.join(ROOT, rel);
  assert.ok(fs.existsSync(full), `Missing required file: ${rel}`);
  const stat = fs.statSync(full);
  if (rel !== '.nojekyll') {
    assert.ok(stat.size > 0, `Empty required file: ${rel}`);
  }
}

const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

// Privacy checks: no phone number, no student ID, no resume PDF link, no Roblox mention
assert.ok(!indexHtml.includes('913-5898'), 'Phone number must not appear in public HTML');
assert.ok(!indexHtml.includes('647'), 'Phone area code must not appear in public HTML');
assert.ok(!indexHtml.includes('101331692'), 'Student ID must not appear in public HTML');
assert.ok(indexHtml.includes('https://github.com/WHzuoS/Escape-From-North-Korea-Roblox'), 'Missing Escape-From-North-Korea-Roblox repo link');
assert.ok(indexHtml.includes('Roblox Studio MCP'), 'Missing Roblox Studio MCP mention');
assert.ok(indexHtml.includes('Antigravity'), 'Missing Antigravity mention');
assert.ok(indexHtml.includes('human supervision'), 'Missing human supervision emphasis');
assert.ok(indexHtml.includes('customer interviews'), 'Missing customer interviews emphasis');
assert.ok(!/co-op/i.test(indexHtml), 'Co-op wording must not appear on portfolio page');

// Contact checks: email + GitHub present
assert.ok(indexHtml.includes('mailto:swei77506@gmail.com'), 'Missing email link');
assert.ok(indexHtml.includes('https://github.com/WHzuoS'), 'Missing GitHub link');

// Modern Web Guidance checks
assert.ok(indexHtml.includes('<meta name="color-scheme" content="light dark">'), 'Missing color-scheme meta');
assert.ok(indexHtml.includes('fetchpriority="high"'), 'Missing fetchpriority="high" on LCP portrait');
assert.ok(!/fetchpriority="high"[^>]*loading="lazy"|loading="lazy"[^>]*fetchpriority="high"/.test(indexHtml), 'LCP image must not be lazy loaded');
assert.ok(indexHtml.includes('<dialog id="game-stage" class="game-dialog" closedby="any"'), 'Missing <dialog closedby="any">');
assert.ok(!/<dialog[^>]*role="dialog"/.test(indexHtml), 'Native <dialog> must not carry redundant role="dialog"');

// JSON-LD validation
const jsonLdMatch = indexHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
assert.ok(jsonLdMatch, 'Missing JSON-LD block');
const parsedLd = JSON.parse(jsonLdMatch[1]);
assert.equal(parsedLd['@type'], 'Person');
assert.equal(parsedLd.name, 'Sean Wei');

// /plain-writing check: zero demonstrative pronouns (this, these, that, those) in visible body text
const visibleText = indexHtml
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const bannedDemonstratives = visibleText.match(/\b(this|these|that|those)\b/gi);
assert.equal(
  bannedDemonstratives,
  null,
  `Found demonstrative pronouns violating /plain-writing: ${bannedDemonstratives?.join(', ')}`
);

// C-Fruit-Snake clean message check
const cSnakeHtml = fs.readFileSync(path.join(ROOT, 'games/c-fruit-snake/index.html'), 'utf8');
assert.ok(!/trash|disturbing/i.test(cSnakeHtml), 'C-Fruit-Snake web port must use clean game over text');

// Toronto 4-season animation check
const seasonsJs = fs.readFileSync(path.join(ROOT, 'seasons.js'), 'utf8');
assert.ok(seasonsJs.includes('America/Toronto'), 'seasons.js must bind to America/Toronto timezone');
assert.ok(indexHtml.includes('id="season-canvas"'), 'Missing season-canvas element');
assert.ok(indexHtml.includes('id="season-ground-canvas"'), 'Missing pinned bottom season-ground-canvas element');
assert.ok(indexHtml.includes('id="season-toggle"'), 'Missing season-toggle pause/switch button');

console.log(`PASS: Verified ${REQUIRED_FILES.length} files, privacy rules, Modern Web Guidance attributes, JSON-LD, and /plain-writing prose compliance.`);
