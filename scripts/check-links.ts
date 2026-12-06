/**
 * Link checker for the built site (run after `bun run build`).
 *
 *   bun run check:links            # internal links must resolve; dead external links are reported
 *   bun run check:links --strict   # also fail on dead external links (404/410/DNS errors)
 *
 * Scans every .html/.xml/.txt file in dist/ for href/src/URL values.
 * Internal links must point at a file in dist/ (or "/" / a "#hash").
 * External links get a HEAD request (GET on 405/403), 8 at a time, 10 s timeout.
 * Hosts that block bots (403/429) are reported as warnings, never failures.
 */
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const DIST = resolve(import.meta.dir, '..', 'dist');
const STRICT = process.argv.includes('--strict');
const SITE_ORIGINS = ['https://potenfyr.in', 'https://www.potenfyr.in'];

if (!existsSync(DIST)) {
  console.error('[links] dist/ not found: run `bun run build` first.');
  process.exit(1);
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const files = walk(DIST).filter((f) => /\.(html|xml|txt)$/.test(f));
const internal = new Map<string, string>(); // path -> first file seen in
const external = new Map<string, string>();

const ATTR = /(?:href|src)=["']([^"'#][^"']*)["']/g;
const BARE = /https?:\/\/[^\s"'<>)\]]+/g;

for (const file of files) {
  // Inline scripts hold URL prefixes (analytics tags etc.), and preconnect /
  // dns-prefetch hints name bare origins: neither is a link a visitor follows.
  const text = readFileSync(file, 'utf8')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<link\b[^>]*rel=["'](?:preconnect|dns-prefetch)["'][^>]*>/gi, '');
  const where = relative(DIST, file);
  const found = new Set<string>();
  for (const m of text.matchAll(ATTR)) found.add(m[1]);
  if (!file.endsWith('.html')) for (const m of text.matchAll(BARE)) found.add(m[0]);
  for (let url of found) {
    url = url.replace(/&amp;/g, '&').replace(/[.,;]+$/, '');
    if (/^(mailto|tel|javascript|data|blob):/i.test(url)) continue;
    const own = SITE_ORIGINS.find((o) => url === o || url.startsWith(o + '/'));
    if (own) url = url.slice(own.length) || '/';
    if (/^https?:\/\//i.test(url)) {
      if (!external.has(url)) external.set(url, where);
    } else if (url.startsWith('/')) {
      const path = url.split(/[?#]/)[0];
      if (!internal.has(path)) internal.set(path, where);
    }
  }
}

const brokenInternal = [...internal].filter(([path]) => {
  if (path === '/') return false;
  const target = join(DIST, decodeURIComponent(path));
  return !(existsSync(target) || existsSync(target + '.html') || existsSync(join(target, 'index.html')));
});

async function probe(url: string): Promise<{ url: string; status: number | string }> {
  const attempt = async (method: string) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10_000);
    try {
      const res = await fetch(url, { method, redirect: 'follow', signal: ctrl.signal, headers: { 'User-Agent': 'potenfyr-link-check' } });
      return res.status;
    } finally {
      clearTimeout(timer);
    }
  };
  try {
    let status = await attempt('HEAD');
    if (status === 405 || status === 403 || status === 404) status = await attempt('GET');
    return { url, status };
  } catch (err) {
    return { url, status: (err as Error).name === 'AbortError' ? 'timeout' : 'network-error' };
  }
}

const urls = [...external.keys()];
const results: { url: string; status: number | string }[] = [];
for (let i = 0; i < urls.length; i += 8) results.push(...(await Promise.all(urls.slice(i, i + 8).map(probe))));

const dead = results.filter((r) => r.status === 404 || r.status === 410 || r.status === 'network-error');
const flaky = results.filter((r) => !dead.includes(r) && (typeof r.status === 'string' || r.status >= 400));

console.log(`[links] ${files.length} files · ${internal.size} internal · ${external.size} external links`);
for (const [path, where] of brokenInternal) console.log(`  ✗ internal  ${path}  (in ${where})`);
for (const r of dead) console.log(`  ✗ external  ${r.status}  ${r.url}  (in ${external.get(r.url)})`);
for (const r of flaky) console.log(`  ! external  ${r.status}  ${r.url}  (bot-blocked or flaky; not a failure)`);

const failed = brokenInternal.length > 0 || (STRICT && dead.length > 0);
console.log(failed ? '[links] FAILED' : `[links] OK${dead.length ? ` (${dead.length} dead external link(s) reported)` : ''}`);
process.exit(failed ? 1 : 0);
