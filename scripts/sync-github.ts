/**
 * PotenFYR Studios Auto-Sync Build Script
 * Safely fetches latest repositories, topics, languages, and Modrinth metrics.
 * Runs in Bun before building, or standalone.
 */
import { writeFileSync, renameSync, existsSync, readFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

import { fetchPublicRepos, withDocs, languageShares, ORG_NAME, RateLimit } from '../src/lib/publicRepos';
import type { SyncedSnapshot } from '../src/lib/githubSync';

import { projects } from './catalogContent';
import { metricSlugs, publicMetrics } from '../src/lib/catalogMetrics';

const TARGET_FILE = resolve(import.meta.dir, '../.cache/syncedData.json');
const HOMEPAGE_PROBE_TIMEOUT_MS = 6000;

/**
 * Probe a homepage URL: HEAD first, GET as fallback (some hosts reject HEAD).
 * Only 2xx/3xx counts as alive; DNS failures, timeouts and 4xx/5xx are dead.
 * A dead verdict is retried once: parallel DNS bursts can flakily fail.
 */
async function isUrlAlive(url: string): Promise<boolean> {
  const probe = async (method: 'HEAD' | 'GET'): Promise<boolean> => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), HOMEPAGE_PROBE_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        method,
        redirect: 'follow',
        signal: ctrl.signal,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; PotenFYR-SiteCheck/1.0)' },
      });
      return res.status >= 200 && res.status < 400;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  };
  const once = async (): Promise<boolean> => (await probe('HEAD')) || (await probe('GET'));
  if (await once()) return true;
  await new Promise((r) => setTimeout(r, 500));
  return once();
}

/** Run async work over items with bounded concurrency to avoid resolver storms. */
async function mapWithConcurrency<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index]);
    }
  });
  await Promise.all(workers);
  return results;
}

async function runSync() {
  console.log(`[Auto-Sync] Fetching latest PotenFYR Studios metadata from GitHub & Modrinth...`);

  let currentSnapshot: SyncedSnapshot | null = null;
  if (existsSync(TARGET_FILE)) {
    try {
      currentSnapshot = JSON.parse(readFileSync(TARGET_FILE, 'utf-8'));
    } catch {
      // ignore
    }
  }

  try {
    const repos = await withDocs(await fetchPublicRepos());
    if (!repos.length) throw new Error('Empty public catalog');
    const orgRes = await fetch(`https://api.github.com/orgs/${ORG_NAME}`, {
      credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(15000),
    });
    let orgData = {
      name: 'PotenFYR Studios',
      login: ORG_NAME,
      description: 'PotenFYR Studios is a creative hub for game development, hosting infrastructure, automation tools, and community-driven projects.',
      publicRepos: repos.length,
      followers: 2,
      avatarUrl: 'https://avatars.githubusercontent.com/u/260194014?v=4',
      url: `https://github.com/${ORG_NAME}`,
    };

    if (orgRes.ok) {
      const data = await orgRes.json();
      orgData = {
        name: data.name || ORG_NAME,
        login: data.login,
        description: data.description || orgData.description,
        publicRepos: repos.length,
        followers: data.followers ?? orgData.followers,
        avatarUrl: data.avatar_url || orgData.avatarUrl,
        url: data.html_url || orgData.url,
      };
    } else {
      console.warn(`[Auto-Sync] GitHub Org fetch warning (${orgRes.status}): using fallback.`);
    }

    // 2b. Validate homepages: drop dead links so cards never ship a broken
    // "Launch Platform" button. A URL that fails twice (HEAD, then GET, with
    // a retry) is treated as dead; the next build re-probes, so links come
    // back automatically once a domain actually goes live.
    const withHomepages = repos.filter((r) => Boolean(r.homepage));
    const aliveResults = await mapWithConcurrency(withHomepages, 4, async (r) => ({
      repo: r,
      alive: await isUrlAlive(r.homepage as string),
    }));
    let droppedHomepages = 0;
    for (const { repo, alive } of aliveResults) {
      if (!alive) {
        droppedHomepages += 1;
        repo.homepage = null;
      }
    }
    if (droppedHomepages > 0) {
      console.warn(`[Auto-Sync] Dropped ${droppedHomepages} dead homepage link(s).`);
    }

    // 2c. Probe the public Minecraft server (play.potenfyr.in) via mcsrvstat.us
    // and cache the verdict; vite.config.ts inlines it at build time. A failed
    // probe keeps the previous cache, so the site never lies about uptime.
    try {
      const MC_HOSTNAME = 'play.potenfyr.in';
      const mcCtrl = new AbortController();
      const mcTimer = setTimeout(() => mcCtrl.abort(), HOMEPAGE_PROBE_TIMEOUT_MS);
      const mcRes = await fetch(`https://api.mcsrvstat.us/3/${MC_HOSTNAME}`, {
        signal: mcCtrl.signal,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; PotenFYR-SiteCheck/1.0)' },
      });
      clearTimeout(mcTimer);
      if (mcRes.ok) {
        const mc = await mcRes.json();
        const mcStatus = {
          host: MC_HOSTNAME,
          online: Boolean(mc.online),
          players: mc.players?.online ?? 0,
          max: mc.players?.max ?? 0,
          version: mc.version ?? null,
          probedAt: new Date().toISOString(),
        };
        const cacheDir = resolve(import.meta.dir, '../node_modules/.cache');
        mkdirSync(cacheDir, { recursive: true });
        writeFileSync(resolve(cacheDir, 'mc-server-status.json'), JSON.stringify(mcStatus), 'utf-8');
        console.log(
          `[Auto-Sync] Minecraft server ${mcStatus.online ? `online: ${mcStatus.players}/${mcStatus.max} players (${mcStatus.version})` : 'offline'}.`
        );
      } else {
        console.warn(`[Auto-Sync] Minecraft probe warning (mcsrvstat ${mcRes.status}): keeping previous cache.`);
      }
    } catch {
      console.warn('[Auto-Sync] Minecraft probe skipped (network unavailable): keeping previous cache.');
    }

    // 3. Fetch Modrinth Stats
    const slugs = metricSlugs(projects, new Set(repos.map(r => r.url.toLowerCase())));
    const modrinthData = publicMetrics(currentSnapshot?.modrinth, slugs);

    for (const slug of slugs) {
      try {
        const mRes = await fetch(`https://api.modrinth.com/v2/project/${slug}`, {
          signal: AbortSignal.timeout(10000),
          headers: { 'User-Agent': 'PotenFYR-Studios-Website/1.0' },
        });
        if (mRes.ok) {
          const mData = await mRes.json();
          Object.assign(modrinthData, publicMetrics({ [slug]: { ...mData, slug } }, [slug]));
        }
      } catch {
        // preserve existing
      }
    }

    // 4. Calculate Aggregate Metrics
    const totalStars = repos.reduce((acc, r) => acc + r.stars, 0);
    const totalForks = repos.reduce((acc, r) => acc + r.forks, 0);
    const totalDownloads = Object.values(modrinthData).reduce((acc, m) => acc + m.downloads, 0);

    const snapshot: SyncedSnapshot = {
      lastSyncedAt: new Date().toISOString(),
      org: orgData,
      repos,
      modrinth: modrinthData,
      languages: languageShares(repos),
      totalStars,
      totalForks,
      totalDownloads,
    };

    mkdirSync(resolve(import.meta.dir, "../.cache"), { recursive: true });
    writeFileSync(TARGET_FILE + '.tmp', JSON.stringify(snapshot, null, 2), 'utf-8');
    renameSync(TARGET_FILE + '.tmp', TARGET_FILE);
    console.log(`[Auto-Sync] Successfully synced ${repos.length} repos, ${totalStars} stars, ${totalDownloads} Modrinth downloads.`);
  } catch (err) {
    console.error(err instanceof RateLimit
      ? '[Auto-Sync] GitHub rate limited. Retry after the cooldown.'
      : '[Auto-Sync] Sync failed. Snapshot unchanged.');
    process.exitCode = 1;
  }
}

await runSync();
