export interface SyncedRepo {
  private: false;
  visibility: 'public';
  name: string;
  fullName: string;
  description: string;
  url: string;
  homepage?: string | null;
  stars: number;
  forks: number;
  language: string | null;
  topics: string[];
  updatedAt: string;
  pushedAt: string;
  license?: string | null;
  isArchived: boolean;
  docsUrl?: string;
  preview?: string;
  logo?: string;
  versions?: {name: string; slug: string; description?: string; category?: string; tags?: string[]; featured?: boolean; logo?: string; preview?: string}[];
  featured?: boolean;
  isPrivate?: boolean;
  modrinthDownloads?: number;
  modrinthFollowers?: number;
  category?: string;
  isMaintenance?: boolean;
}

export const ORG_NAME = 'PotenFYR-Studios';

interface RawGitHubRepo {
  id?: number;
  isPrivate?: boolean;
  owner?: { login: string };
  name: string;
  full_name: string;
  description?: string | null;
  html_url: string;
  homepage?: string | null;
  stargazers_count?: number;
  forks_count?: number;
  language?: string | null;
  topics?: string[];
  updated_at: string;
  pushed_at: string | null;
  license?: { spdx_id?: string; name?: string } | null;
  archived?: boolean;
  private?: boolean;
  visibility?: string;
}

export class RateLimit extends Error {
  constructor(readonly until: number) {
    super('GitHub rate limit');
  }
}

export const PUBLIC_TTL = 15 * 60 * 1000;

export async function fetchPublicRepos(request = fetch): Promise<SyncedRepo[]> {
  const repos = new Map<string, SyncedRepo>();
  const denied = new Set<string>();
  const ids = new Map<number, string>();
  const started = Date.now();
  let promised = false;
  for (let page = 1; ; page++) {
    const url = `https://api.github.com/orgs/${ORG_NAME}/repos?type=public&per_page=100&sort=full_name&page=${page}`;
    const res = await request(url, {
      credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15000),
    });
    if (res.status === 403 || res.status === 429) {
      const now = Date.now();
      const reset = Number(res.headers.get('x-ratelimit-reset')) * 1000;
      const retry = res.headers.get('retry-after') || '';
      const retryAt = /^\d+$/.test(retry) ? now + Number(retry) * 1000 : Date.parse(retry);
      const until = Math.max(reset || 0, retryAt || 0);
      throw new RateLimit(until > now ? until : now + 3600000);
    }
    const age = Number(res.headers.get('age'));
    const date = res.headers.get('date');
    if (res.status !== 200 || res.headers.has('content-range') || !Number.isFinite(age) || age < 0 ||
        age * 1000 >= PUBLIC_TTL || (date && !(Date.parse(date) > Date.now() - PUBLIC_TTL))) {
      throw new Error('Repository page unavailable');
    }
    const rows: unknown = await res.json().catch(() => null);
    if (!Array.isArray(rows) || rows.length > 100 || (promised && !rows.length) ||
        Date.now() - started >= PUBLIC_TTL) throw new Error('Invalid repository page');
    const link = res.headers.get('link');
    const links = link?.split(/,\s*(?=<)/) ?? [];
    if (links.some(part => !/^<[^>]+>;\s*rel="(first|last|prev|next)"$/i.test(part.trim()))) {
      throw new Error('Invalid pagination');
    }
    promised = links.some(part => /rel="next"/i.test(part));
    const before = repos.size;
    for (const r of rows as RawGitHubRepo[]) {
      if (!r || typeof r.name !== 'string' || !/^[a-z0-9_.-]+$/i.test(r.name) ||
          r.name === '.' || r.name === '..' || (r.id !== undefined && (!Number.isSafeInteger(r.id) || r.id <= 0))) {
        throw new Error('Invalid repository identity');
      }
      const key = r.name.toLowerCase();
      if (r.id !== undefined) {
        const previous = ids.get(r.id);
        if (previous && previous !== key) {
          denied.add(previous);
          denied.add(key);
        }
        ids.set(r.id, key);
      }
      if (r.private !== false || r.visibility !== 'public' || key === '.github' ||
          (r.isPrivate !== undefined && r.isPrivate !== false) ||
          (r.owner !== undefined && r.owner?.login !== ORG_NAME)) {
        denied.add(key);
        continue;
      }
      if (!Number.isFinite(Date.parse(r.updated_at)) ||
          (r.pushed_at !== null && !Number.isFinite(Date.parse(r.pushed_at))) ||
          (r.archived !== undefined && typeof r.archived !== 'boolean') ||
          (r.license != null && (typeof r.license !== 'object' || Array.isArray(r.license))) ||
          [r.description, r.homepage, r.language, r.pushed_at, r.updated_at, r.license?.name, r.license?.spdx_id]
            .some(value => value != null && typeof value !== 'string') ||
          [r.stargazers_count, r.forks_count].some(value => value !== undefined && (!Number.isSafeInteger(value) || value < 0)) ||
          r.full_name !== `${ORG_NAME}/${r.name}` ||
          r.html_url !== `https://github.com/${r.full_name}` ||
          (r.topics != null && (!Array.isArray(r.topics) || r.topics.some(t => typeof t !== 'string')))) {
        throw new Error('Invalid public repository');
      }
      let homepage = null;
      if (r.homepage && URL.canParse(r.homepage)) {
        const link = new URL(r.homepage);
        if (['https:', 'http:'].includes(link.protocol) && !link.username && !link.password) homepage = link.href;
      }
      repos.set(key, {
        private: false,
        visibility: 'public',
        name: r.name,
        fullName: r.full_name,
        description: (r.description || '')
          .replace(/[\u2013\u2014]/g, ', ')
          .replace(/\s+-\s+/g, ', ')
          .replace(/\s+/g, ' ')
          .trim(),
        url: r.html_url,
        homepage,
        stars: r.stargazers_count ?? 0,
        forks: r.forks_count ?? 0,
        language: r.language || null,
        topics: Array.isArray(r.topics) ? r.topics : [],
        updatedAt: r.updated_at,
        pushedAt: r.pushed_at ?? r.updated_at,
        license: r.license?.spdx_id || r.license?.name || null,
        isArchived: Boolean(r.archived),
      });
    }
    if (rows.length < 100 && !promised) break;
    if (page > 1 && repos.size === before) throw new Error('No pagination progress');
  }
  for (const key of denied) repos.delete(key);
  return [...repos.values()].sort((a, b) => (b.pushedAt || '').localeCompare(a.pushedAt || ''));
}

export function categorizeRepo(repo: { name: string; topics?: string[]; description?: string }): string {
  const hints = [repo.name, ...(repo.topics || [])].join(' ').toLowerCase().replace(/[-_.]/g, ' ');
  const text = hints + ' ' + (repo.description || '').toLowerCase();
  if (/\b(eggs?|pterodactyl|pelican)\b/.test(text)) return 'Hosting Eggs';
  if (/\b(paper(mc)?|spigot|bukkit|purpur|minecraft plugin)\b/.test(text)) return 'Minecraft Plugin [Paper/Spigot]';
  if (/\bfabric\b/.test(text)) return 'Minecraft Mod [Fabric]';
  if (/\b(forge|neoforge|minecraft mod)\b/.test(text)) return 'Minecraft Mod';
  if (/\bminecraft\b/.test(text)) return 'Minecraft Tooling';
  if (/\b(security|devsecops)\b/.test(text)) return 'Security & DevSecOps';
  if (/\b(discord|bot)\b/.test(text)) return 'Discord Bot';
  if (/\bapi\b/.test(hints)) return 'API';
  if (/\b(web|website|frontend|webapp|nextjs)\b/.test(text)) return 'Web Platform';
  return 'Open-Source Tooling';
}

export function languageShares(repos: Pick<SyncedRepo, 'language'>[]): Record<string, number> {
  const counts = new Map<string, number>();
  for (const repo of repos) {
    const name = repo.language || 'Unspecified';
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return Object.fromEntries([...counts]
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
    .map(([name, count]) => [name, Math.round(count * 1000 / repos.length) / 10]));
}

export async function withDocs(repos: SyncedRepo[], request = fetch): Promise<SyncedRepo[]> {
  try {
    const docs = import.meta.env?.VITE_LOCAL_DOCS === '1' && typeof location !== 'undefined' && location.hostname === '127.0.0.1'
      ? 'http://127.0.0.1:4173' : 'https://docs.potenfyr.in';
    const response = await request(docs + '/catalog.json', {
      credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return repos;
    const data: unknown = await response.json();
    if (!Array.isArray(data)) return repos;
    const entries = new Map(data.map(row => [row?.repo, row]));
    return repos.map(repo => {
      const row = entries.get(repo.url);
      const slug = repo.name.toLowerCase().replace(/^\./, '').replace(/-studios$/, '');
      if (!row || row.slug !== slug || !/^[a-z0-9_-][a-z0-9_.-]*$/.test(slug)) return repo;
      const { summary, category, tags, featured } = { ...row, ...row.website };
      function asset(key: string, value: unknown) {
        const prefix = `/showcase/${key}/assets/`;
        return typeof value === 'string' && value.startsWith(prefix)
          && /^[a-z0-9_-]+\.png(?:\?v=[a-f0-9]{12})?$/.test(value.slice(prefix.length))
          ? docs + value : undefined;
      }
      const logo = asset(slug, row.logo);
      const versions = Array.isArray(row.versions) ? row.versions.flatMap((v: Record<string, unknown>) => {
        if (!v || typeof v.name !== 'string' || !v.name || v.name.split('/').some(part => !part || /^\.+$/.test(part))) return [];
        if (typeof v.slug !== 'string' || !(v.slug === slug ||
            (v.slug.startsWith(slug + '--ref-') && /^[a-f0-9]{12}$/.test(v.slug.slice(slug.length + 6))))) return [];
        const card = v.website && typeof v.website === 'object' ? v.website as Record<string, unknown> : {};
        const copy = card.summary ?? v.summary;
        const group = card.category ?? v.category;
        return [{
          name: v.name, slug: v.slug,
          description: typeof copy === 'string' && copy.trim() && copy.length <= 500 ? copy : undefined,
          category: typeof group === 'string' && ['Hosting Eggs', 'Minecraft Tooling', 'Security & APIs', 'Discord & Web'].includes(group) ? group : undefined,
          tags: Array.isArray(card.tags) ? card.tags.filter(t => typeof t === 'string' && t.length <= 28).slice(0, 5) : undefined,
          featured: typeof card.featured === 'boolean' ? card.featured : undefined,
          logo: asset(v.slug, v.logo), preview: asset(v.slug, v.cover),
        }];
      }) : [];
      const extra = Array.isArray(tags) ? tags.filter(t => typeof t === 'string' && t.length <= 28).slice(0, 5) : [];
      return {
        ...repo,
        description: typeof summary === 'string' && summary.trim() && summary.length <= 500 ? summary : repo.description,
        category: ['Hosting Eggs', 'Minecraft Tooling', 'Security & APIs', 'Discord & Web'].includes(category) ? category : undefined,
        topics: [...new Set([...extra, ...repo.topics])],
        featured: typeof featured === 'boolean' ? featured : undefined,
        docsUrl: Number.isInteger(row.pages) && row.pages > 0 ? `${docs}/repo/${slug}/` : undefined,
        logo, versions,
        preview: asset(slug, row.cover),
      };
    });
  } catch {
    return repos;
  }
}
