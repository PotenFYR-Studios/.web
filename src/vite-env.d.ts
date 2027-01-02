/// <reference types="vite/client" />

declare const __CATALOG_DEFAULTS__: {
  modrinth: ReturnType<typeof import('./lib/catalogMetrics').publicMetrics>;
  homepages: string[];
  projects: import('./data/siteData').Project[];
  eggs: typeof import('../scripts/catalogContent').EGG_SPECS;
};

// Injected at build time by the mc-server-status plugin in vite.config.ts.
declare const __MC_SERVER_STATUS__: {
  host: string;
  online: boolean;
  players: number;
  max: number;
  version: string | null;
  probedAt: string;
};
