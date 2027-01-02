import type { Project } from '../data/siteData';

export function metricSlugs(projects: Project[], urls: Set<string>) {
  return projects.flatMap(p => p.modrinthSlug && p.github && urls.has(p.github.toLowerCase())
    ? [p.modrinthSlug] : []);
}

export function publicMetrics(data: unknown, slugs: string[]) {
  const metrics: Record<string, { slug: string; downloads: number; followers: number }> = {};
  if (!data || typeof data !== 'object') return metrics;
  for (const slug of slugs) {
    const row = (data as Record<string, typeof metrics[string]>)[slug];
    if (row?.slug === slug && Number.isSafeInteger(row.downloads) && row.downloads >= 0 &&
        Number.isSafeInteger(row.followers) && row.followers >= 0) {
      metrics[slug] = { slug, downloads: row.downloads, followers: row.followers };
    }
  }
  return metrics;
}

export async function homepageKey(url: string, homepage: string) {
  const bytes = new TextEncoder().encode(JSON.stringify([url, homepage]));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return btoa(String.fromCharCode(...new Uint8Array(hash)));
}
