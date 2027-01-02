import { createHash } from 'node:crypto';
import { metricSlugs, publicMetrics } from '../src/lib/catalogMetrics.ts';
import { ORG_NAME, PUBLIC_TTL } from '../src/lib/publicRepos.ts';
import { EGG_SPECS, projects } from './catalogContent.ts';

// Only checked-in copy for recently verified URLs can enter the client.
export function clientDefaults(raw: string) {
  const urls = new Set<string>();
  const homepages: string[] = [];
  let cachedMetrics: unknown;
  try {
    const data = JSON.parse(raw);
    cachedMetrics = data?.modrinth;
    const age = Date.now() - Date.parse(data?.lastSyncedAt);
    if (age >= 0 && age < PUBLIC_TTL && Array.isArray(data.repos)) {
      for (const row of data.repos) {
        if (row?.private !== false || row.visibility !== 'public' || row.isPrivate ||
            typeof row.name !== 'string' || !/^[a-z0-9_.-]+$/i.test(row.name) ||
            row.fullName !== `${ORG_NAME}/${row.name}` || row.url !== `https://github.com/${row.fullName}` ||
            urls.has(row.url.toLowerCase()) || !Number.isFinite(Date.parse(row.updatedAt))) {
          throw new Error('Unverified snapshot');
        }
        urls.add(row.url.toLowerCase());
        if (typeof row.homepage === 'string' && /^https?:\/\//i.test(row.homepage)) {
          homepages.push(createHash('sha256').update(JSON.stringify([row.url, row.homepage])).digest('base64'));
        }
      }
    }
  } catch {
    urls.clear();
    homepages.length = 0;
  }
  return {
    modrinth: publicMetrics(cachedMetrics, metricSlugs(projects, urls)),
    homepages,
    projects: projects.filter(p => p.github && urls.has(p.github.toLowerCase())),
    eggs: EGG_SPECS.filter(egg => urls.has(egg.command.slice('git clone '.length).toLowerCase())),
  };
}
