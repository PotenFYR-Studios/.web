import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ExternalLink,
  Github,
  Sparkles,
  AlertTriangle,
  Search,
  Star,
  Download,
  GitBranch,
} from 'lucide-react';
import { useGitHubSync, categorizeRepo, type SyncedRepo } from '../lib/githubSync';
import { CardSpotlight } from './ui/CardSpotlight';
import { BorderBeam } from './ui/BorderBeam';
import { IdeLinks } from './ui/IdeLinks';

const CATEGORIES = [
  'All',
  'Flagship',
  'Hosting Eggs',
  'Minecraft Tooling',
  'Security & APIs',
  'Discord & Web',
  'Auto-Discovered',
];

interface DisplayProject {
  name: string;
  description: string;
  category: string;
  link?: string;
  github?: string;
  docsUrl?: string;
  preview?: string;
  logo?: string;
  versions?: SyncedRepo['versions'];
  isMaintenance?: boolean;
  isFlagship?: boolean;
  isAutoDiscovered?: boolean;
  isUpcoming?: boolean;
  isArchived?: boolean;
  stars?: number;
  forks?: number;
  downloads?: string | number;
  language?: string | null;
  tags: string[];
}

export default function Projects() {
  const [branches, setBranches] = useState<Record<string,string>>({});
  const { snapshot, isSyncing } = useGitHubSync();
  const [activeCategory, setActiveCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Merge static curated projects with live GitHub and Modrinth synced metrics,
  // AND dynamically auto-discover any new/future repositories from GitHub!
  const allProjects = useMemo(() => {
    const list: DisplayProject[] = [];
    const processedRepoNames = new Set<string>();

    // 1. Process curated projects
    for (const p of __CATALOG_DEFAULTS__.projects) {
      const syncedRepo = snapshot.repos.find((r) => r.url.toLowerCase() === p.github?.toLowerCase());
      if (!syncedRepo) continue;
      processedRepoNames.add(syncedRepo.name.toLowerCase());

      const modrinthInfo = p.modrinthSlug ? snapshot.modrinth[p.modrinthSlug] : undefined;
      const downloads = modrinthInfo ? `${modrinthInfo.downloads.toLocaleString()}+` : p.downloads;
      const stars = syncedRepo.stars;
      const forks = syncedRepo.forks;
      const language = syncedRepo.language;

      list.push({
        ...p,
        name: syncedRepo.name,
        docsUrl: syncedRepo.docsUrl,
        preview: syncedRepo.preview,
        logo: syncedRepo.logo,
        versions: syncedRepo.versions,
        isFlagship: syncedRepo.featured ?? p.isFlagship,
        category: syncedRepo.category || p.category,
        description: syncedRepo.description || p.description,
        tags: [...new Set([...syncedRepo.topics, ...p.tags])],
        isArchived: syncedRepo.isArchived,
        link: syncedRepo.homepage || p.link,
        stars,
        forks,
        downloads,
        language,
      });
    }

    // 2. Auto-discover ANY new or upcoming repositories from GitHub not in curated list
    for (const repo of snapshot.repos) {
      if (processedRepoNames.has(repo.name.toLowerCase())) {
        continue;
      }

      // Check if it's an upcoming or WIP project
      const descLower = repo.description.toLowerCase();
      const isUpcoming =
        repo.topics.includes('upcoming') ||
        repo.topics.includes('wip') ||
        descLower.includes('in development') ||
        descLower.includes('upcoming');

      const category = repo.category || categorizeRepo(repo);
      const tags = repo.topics.length > 0 ? repo.topics : [repo.language || 'Software'];

      list.push({
        name: repo.name,
        description: repo.description || 'Open-source project from PotenFYR Studios on GitHub.',
        category,
        github: repo.url,
        docsUrl: repo.docsUrl,
        preview: repo.preview,
        logo: repo.logo,
        versions: repo.versions,
        isFlagship: repo.featured,
        link: repo.homepage || undefined,
        stars: repo.stars,
        forks: repo.forks,
        language: repo.language,
        isAutoDiscovered: true,
        isArchived: repo.isArchived,
        isUpcoming,
        tags,
      });
    }

    return list;
  }, [snapshot]);

  // Filter projects by category and search
  const filteredProjects = useMemo(() => {
    return allProjects.filter((p) => {
      const matchesCategory =
        activeCategory === 'All' ||
        (activeCategory === 'Flagship' && p.isFlagship) ||
        (activeCategory === 'Auto-Discovered' && p.isAutoDiscovered) ||
        (activeCategory === 'Hosting Eggs' && p.category === 'Hosting Eggs') ||
        (activeCategory === 'Minecraft Tooling' && (p.category.includes('Minecraft') || p.category === 'Minecraft Tooling')) ||
        (activeCategory === 'Security & APIs' && (p.category.includes('Security') || p.category.includes('API'))) ||
        (activeCategory === 'Discord & Web' && (p.category.includes('Discord') || p.category.includes('Web')));

      const matchesSearch =
        searchQuery === '' ||
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.tags.some((t) => t.toLowerCase().includes(searchQuery.toLowerCase()));

      return matchesCategory && matchesSearch;
    });
  }, [allProjects, activeCategory, searchQuery]);

  return (
    <section id="projects" className="relative scroll-mt-16 border-t border-white/10 bg-[#080d18] py-12">
      <div className="max-w-6xl mx-auto px-6">
        <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-3xl font-semibold tracking-tight">Project directory</h2>
          <a href="https://docs.potenfyr.in/" className="flex items-center gap-2 text-sm text-blue-300">All guides <ExternalLink size={14}/></a>
        </div>
        <div className="mb-10 flex flex-col sm:flex-row items-center justify-between gap-4">
          
          {/* Category Filter Chips */}
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 p-1 bg-slate-900/80 border border-white/10 rounded-2xl backdrop-blur-md">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                aria-pressed={activeCategory === cat} onClick={() => setActiveCategory(cat)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-xl transition-all duration-300 ${
                  activeCategory === cat
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm'
                    : 'text-slate-400 hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Instant Search Bar */}
          <div className="relative w-full sm:w-64">
            <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search projects" placeholder="Name or tag…"
              className="w-full pl-9 pr-4 py-2 text-xs bg-slate-900/80 border border-white/10 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500/50 transition-colors"
            />
          </div>

        </div>

        {/* Projects Grid */}
        <motion.div layout="position" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <AnimatePresence key={snapshot.lastSyncedAt} mode="popLayout">
            {filteredProjects.map((base) => {
              const versions = base.versions ?? [];
              const version = versions.find(v => v.slug === branches[base.name]) ?? versions[0];
              const project = {
                ...base,
                description: version?.description ?? base.description,
                category: version?.category ?? base.category,
                tags: version?.tags ?? base.tags,
                logo: version?.logo ?? base.logo,
                preview: version?.preview ?? base.preview,
              };
              const isFeatured = version?.featured ?? project.isFlagship ?? false;
              const isMaintenance = project.isMaintenance ?? false;
              const isAutoDiscovered = project.isAutoDiscovered ?? false;
              const isUpcoming = project.isUpcoming ?? false;
              const guide = version && project.docsUrl ? new URL('/repo/' + version.slug + '/', project.docsUrl).href : project.docsUrl;
              const source = version && project.github ? project.github + '/tree/' + version.name.split('/').map(encodeURIComponent).join('/') : project.github;

              return (
                <motion.div
                  key={project.name}
                  layout="position"
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{
                    opacity: { duration: 0.15 },
                    scale: { duration: 0.15 },
                    layout: { type: 'spring', stiffness: 450, damping: 32 },
                  }}
                  className="h-full"
                >
                  <CardSpotlight className="h-full p-5 flex flex-col justify-between group hover:border-cyan-500/40 transition-all duration-300">
                    {/* Magic UI Border Beam on Flagships */}
                    {isFeatured && !isMaintenance && (
                      <BorderBeam size={220} duration={10} colorFrom="#06b6d4" colorTo="#3b82f6" />
                    )}

                    <div>
                      {project.preview && (
                        <a className="mb-4 block overflow-hidden rounded-xl border border-white/10" href={guide || project.github}>
                          <img src={project.preview} alt={project.name + ' walkthrough'} loading="lazy" className="aspect-[8/5] w-full object-contain" />
                        </a>
                      )}
                      {/* Header Pill & Status Badges */}
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                        <span className="px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-cyan-300 bg-cyan-950/80 border border-cyan-800/50 rounded-md">
                          {project.category}
                        </span>
                        
                        {isMaintenance ? (
                          <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-400 bg-amber-950/80 border border-amber-800/50 px-2.5 py-1 rounded-full animate-pulse">
                            <AlertTriangle size={11} /> Maintenance
                          </span>
                        ) : isUpcoming ? (
                          <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-indigo-400 bg-indigo-950/60 border border-indigo-800/40 px-2.5 py-0.5 rounded-full">
                            <Sparkles size={10} /> Upcoming
                          </span>
                        ) : isAutoDiscovered ? (
                          <span className="flex items-center gap-1 text-[10px] font-mono tracking-widest text-cyan-300 bg-cyan-950/60 border border-cyan-800/40 px-2 py-0.5 rounded-full">
                            <GitBranch size={10} /> GitHub Sync
                          </span>
                        ) : isFeatured ? (
                          <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-emerald-400 bg-emerald-950/60 border border-emerald-800/40 px-2.5 py-0.5 rounded-full">
                            <Sparkles size={10} /> Flagship
                          </span>
                        ) : null}
                      </div>

                      {/* Project Title */}
                      <h3 className="text-xl font-extrabold text-white tracking-tight group-hover:text-cyan-300 transition-colors flex items-center justify-between">
                        <span className="flex min-w-0 items-center gap-3 break-all">
                          {project.logo && <img key={project.logo} src={project.logo} alt="" width="36" height="36" loading="lazy" className="shrink-0 rounded-lg" onError={e => { e.currentTarget.hidden = true; }} />}
                          {project.name}
                        </span>
                        {project.isArchived && <span className="text-xs text-amber-300">Archived</span>}
                      </h3>

                      {/* Project Description */}
                      <p className="mt-3 break-words text-sm text-slate-400 leading-relaxed font-normal">
                        {project.description}
                      </p>

                      {/* Tags Cloud */}
                      <div className="mt-4 flex flex-wrap gap-1.5">
                        {project.tags.slice(0, 5).map((tag) => (
                          <span
                            key={tag}
                            className="px-2 py-0.5 text-[10px] font-medium text-slate-400 bg-slate-900 border border-white/5 rounded-md"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>

                      {/* One-click open in bolt.new / VS Code / StackBlitz */}
                      <IdeLinks githubUrl={project.github} className="mt-2.5" />
                    </div>

                    {/* Footer Metrics & Actions */}
                    <div className="mt-6 pt-5 border-t border-white/10 space-y-4">
                      
                      {/* Live Telemetry stats if applicable */}
                      <div className="flex items-center gap-4 text-xs font-mono text-slate-400">
                        {project.stars !== undefined && project.stars > 0 && (
                          <span className="flex items-center gap-1 text-amber-300" title="GitHub Stars">
                            <Star size={12} className="fill-amber-400/20 text-amber-400" />
                            {project.stars}
                          </span>
                        )}
                        {project.downloads && (
                          <span className="flex items-center gap-1 text-emerald-400" title="Verified Modrinth Downloads">
                            <Download size={12} />
                            {project.downloads}
                          </span>
                        )}
                        {project.language && (
                          <span className="flex items-center gap-1 text-cyan-400 text-[11px]">
                            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                            {project.language}
                          </span>
                        )}
                      </div>

                      {version && <label className="mb-3 flex items-center gap-2 text-xs text-slate-300">
                        <GitBranch size={15}/> Branch
                        <select aria-label={project.name + ' branch'} className="min-w-0 max-w-full rounded-lg border border-white/10 bg-slate-900 px-2 py-1.5" value={version.slug}
                          onChange={e=>setBranches({...branches,[project.name]:e.target.value})}>
                          {versions.map(v=><option value={v.slug} key={v.slug}>{v.name}</option>)}
                        </select>
                      </label>}
                      <div className="flex flex-wrap items-center gap-3">
                        {guide && <a className="rounded-xl border border-cyan-400/30 px-3 py-2 text-xs font-semibold text-cyan-300 hover:bg-cyan-400/10" href={guide}>Docs</a>}
                        {project.github && <a className="rounded-xl border border-white/15 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10" href={project.github + '/releases'}>Releases</a>}
                        {isMaintenance ? (
                          <div className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-amber-400/80 bg-amber-950/40 border border-amber-800/30 rounded-xl cursor-not-allowed select-none">
                            <AlertTriangle size={13} />
                            <span>System Maintenance</span>
                          </div>
                        ) : (
                          <>
                            {project.link && (
                              <a
                                href={project.link}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-cyan-500/20 border border-white/10 hover:border-cyan-400/40 rounded-xl transition-all duration-300 hover:shadow-md"
                              >
                                <ExternalLink size={13} className="text-cyan-400" />
                                <span>{project.category === 'Discord & Bots' ? 'Add to Discord' : 'Launch Platform'}</span>
                              </a>
                            )}

                            {project.github ? (
                              <a
                                href={source}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:text-white bg-slate-900/60 hover:bg-slate-800 border border-white/5 hover:border-white/15 rounded-xl transition-all duration-300"
                              >
                                <Github size={13} />
                                <span>Source</span>
                              </a>
                            ) : null}
                          </>
                        )}
                      </div>

                    </div>
                  </CardSpotlight>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </motion.div>

        {filteredProjects.length === 0 && (
          <div className="text-center py-16 text-slate-500">
            <p>{!snapshot.lastSyncedAt
              ? (isSyncing ? 'Checking public projects...' : 'Public projects are currently unavailable.')
              : `No projects found matching "${searchQuery}".`}</p>
          </div>
        )}

      </div>
    </section>
  );
}
