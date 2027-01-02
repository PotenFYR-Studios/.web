import { fetchPublicRepos, withDocs, languageShares, RateLimit, PUBLIC_TTL, type SyncedRepo } from './publicRepos';
export { categorizeRepo, type SyncedRepo } from './publicRepos';
import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { homepageKey, metricSlugs, publicMetrics } from './catalogMetrics';
import { RepoNotification } from '../components/RepoNotificationToast';

export interface SyncedSnapshot {
  lastSyncedAt: string;
  org: {
    name: string;
    login: string;
    description: string;
    publicRepos: number;
    followers: number;
    avatarUrl: string;
    url: string;
  };
  repos: SyncedRepo[];
  modrinth: Record<string, { slug: string; downloads: number; followers: number; icon?: string }>;
  languages: Record<string, number>;
  totalStars: number;
  totalForks: number;
  totalDownloads: number;
}

const defaults = __CATALOG_DEFAULTS__;
const empty = {
  repos: [] as SyncedRepo[],
  languages: languageShares([]),
  totalStars: 0,
  lastSyncedAt: '',
  modrinth: {} as typeof defaults.modrinth,
  totalDownloads: 0,
};

export const GitHubContext = createContext<ReturnType<typeof useCatalogSync> | null>(null);

export function useGitHubSync() {
  const sync = useContext(GitHubContext);
  if (!sync) throw new Error('Missing catalog provider');
  return sync;
}

export function useCatalogSync() {
  const [snapshot, setSnapshot] = useState(empty);
  const [isSyncing, setIsSyncing] = useState(false);
  const [notifications, setNotifications] = useState<RepoNotification[]>([]);
  const nextAttempt = useRef(0);
  const cooldown = useRef(0);
  const generation = useRef(0);
  const known = useRef<Set<string> | null>(null);

  const dismissNotification = useCallback((id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const triggerNotification = useCallback((type: 'added' | 'removed', repoName: string, repo?: Partial<SyncedRepo>) => {
    const id = `${type}-${repoName}-${Date.now()}`;
    const newNotif: RepoNotification = {
      id,
      type,
      repoName,
      repo,
      timestamp: Date.now(),
    };
    setNotifications((prev) => [newNotif, ...prev.slice(0, 3)]);

    // Auto-dismiss after 8 seconds
    setTimeout(() => {
      dismissNotification(id);
    }, 8000);
  }, [dismissNotification]);

  const invalidate = useCallback(() => {
    generation.current++;
    setSnapshot(empty);
    setNotifications([]);
    setIsSyncing(false);
  }, []);

  const fetchLive = useCallback(async (isManual = true) => {
    const now = Date.now();
    if (now < cooldown.current || (!isManual && now < nextAttempt.current)) return;
    nextAttempt.current = now + 5 * 60 * 1000;
    const attempt = ++generation.current;
    setIsSyncing(true);
    try {
      const repos = await fetchPublicRepos();
      await Promise.all(repos.map(async r => {
        if (r.homepage && (!crypto.subtle || !defaults.homepages.includes(await homepageKey(r.url, r.homepage)))) {
          r.homepage = null;
        }
      }));
      if (attempt !== generation.current) return;
      if (Date.now() - now >= PUBLIC_TTL) return invalidate();

      setNotifications([]);
      if (known.current) {
        for (const repo of repos) {
          if (!known.current.has(repo.name.toLowerCase())) triggerNotification('added', repo.name, repo);
        }
      }
      known.current = new Set(repos.map(r => r.name.toLowerCase()));
      const slugs = metricSlugs(defaults.projects, new Set(repos.map(r => r.url.toLowerCase())));
      const cached = publicMetrics(defaults.modrinth, slugs);
      setSnapshot({
        ...empty, modrinth: cached, totalDownloads: Object.values(cached).reduce((sum, m) => sum + m.downloads, 0),
        repos, languages: languageShares(repos), lastSyncedAt: new Date(now).toISOString(),
        totalStars: repos.reduce((sum, r) => sum + r.stars, 0),
      });
      setIsSyncing(false);

      void withDocs(repos).then(enriched => {
        if (attempt === generation.current) setSnapshot(prev => ({ ...prev, repos: enriched }));
      });

      // Optional metrics must never delay revoking a repository.
      const modrinth = { ...cached };
      await Promise.all(slugs.map(async slug => {
        try {
          const res = await fetch(`https://api.modrinth.com/v2/project/${slug}`, {
            credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(10000),
          });
          if (res.ok) Object.assign(modrinth, publicMetrics({ [slug]: { ...await res.json(), slug } }, [slug]));
        } catch {
          // Keep the public build metrics.
        }
      }));
      if (attempt === generation.current) {
        const totalDownloads = Object.values(modrinth).reduce((sum, m) => sum + m.downloads, 0);
        setSnapshot(prev => ({ ...prev, modrinth, totalDownloads }));
      }
    } catch (error) {
      if (attempt !== generation.current) return;
      if (error instanceof RateLimit) cooldown.current = error.until;
      invalidate();
    }
  }, [invalidate, triggerNotification]);

  useEffect(() => {
    if (!snapshot.lastSyncedAt) {
      const retry = setInterval(() => {
        if (document.visibilityState === 'visible') void fetchLive(false);
      }, PUBLIC_TTL);
      return () => clearInterval(retry);
    }
    const expires = Date.parse(snapshot.lastSyncedAt) + PUBLIC_TTL;
    const timer = setTimeout(() => {
      invalidate();
      if (document.visibilityState === 'visible') void fetchLive();
    }, Math.max(0, expires - Date.now()));
    return () => clearTimeout(timer);
  }, [snapshot.lastSyncedAt, invalidate, fetchLive]);

  useEffect(() => {
    try {
      localStorage.removeItem('potenfyr_hq_sync_v2');
    } catch {
      // Storage may be disabled.
    }

    const requests = generation;
    const refresh = () => {
      if (document.visibilityState === 'hidden') {
        invalidate();
        nextAttempt.current = 0;
      } else {
        void fetchLive(false);
      }
    };
    const first = setTimeout(refresh, 0);
    const poll = setInterval(() => {
      if (document.visibilityState === 'visible') void fetchLive(false);
    }, 5 * 60 * 1000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      requests.current++;
      clearTimeout(first);
      clearInterval(poll);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [fetchLive, invalidate]);

  return {
    snapshot,
    isSyncing,
    lastSyncStatus: snapshot.lastSyncedAt ? 'live' : 'unavailable',
    notifications,
    dismissNotification,
    triggerTestNotification: triggerNotification,
    refreshSync: fetchLive,
  };
}
