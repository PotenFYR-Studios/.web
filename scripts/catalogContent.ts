import type { Project } from '../src/data/siteData';

export const projects: Project[] = [
  {
    name: 'AuthCore',
    description:
      'Minecraft authentication for Fabric, Forge and NeoForge with verified Java sessions, TOTP and proxy single sign-on.',
    category: 'Minecraft Tooling',
    link: 'https://modrinth.com/mod/authcore',
    github: 'https://github.com/PotenFYR-Studios/AuthCore',
    isFlagship: true,
    modrinthSlug: 'authcore',
    downloads: '2,000+',
    tags: ['Fabric', 'Forge', 'NeoForge', 'Java', 'Security'],
  },
  {
    name: 'Minecraft-Eggs',
    description:
      'Universal Minecraft egg ecosystem for Pterodactyl, Pelican, and Feather Panel. Supports Vanilla, Paper, Purpur, Fabric, Forge, NeoForge, Velocity, Bedrock, and all 18+ server types.',
    category: 'Hosting Eggs',
    github: 'https://github.com/PotenFYR-Studios/Minecraft-Eggs',
    isFlagship: true,
    tags: ['Pterodactyl', 'Pelican', 'Feather', 'Docker', 'Shell'],
  },
  {
    name: 'Prog-Language-Eggs',
    description:
      'One egg, one image, every language. Production-grade hosting platform that compiles and runs 50+ programming languages inside your container across Pterodactyl, Pelican, Feather, Kubernetes, and Fly.io.',
    category: 'Hosting Eggs',
    github: 'https://github.com/PotenFYR-Studios/Prog-Language-Eggs',
    isFlagship: true,
    tags: ['50+ Languages', 'Multi-Arch', 'Docker', 'DevOps'],
  },
  {
    name: 'Database-Eggs',
    description:
      'One egg. Every database. Every version. Multi-database container eggs for PostgreSQL, MariaDB, MongoDB, Redis, and more across game and app hosting panels.',
    category: 'Hosting Eggs',
    github: 'https://github.com/PotenFYR-Studios/Database-Eggs',
    isFlagship: true,
    tags: ['Databases', 'Pelican', 'Pterodactyl', 'Docker'],
  },
  {
    name: 'Statfyr',
    description:
      'High-throughput REST API plugin for Minecraft exposing real-time player statistics, leaderboards, kill/death ratios, playtime, and analytics for web dashboards and bots.',
    category: 'Minecraft Tooling',
    link: 'https://modrinth.com/plugin/statfyr',
    github: 'https://github.com/PotenFYR-Studios/statfyr',
    modrinthSlug: 'statfyr',
    tags: ['REST API', 'Paper', 'Spigot', 'Analytics'],
  },
  {
    name: 'ojaj (OneJumpAllJump)',
    description:
      'A synchronized, chaotic Spigot/Paper plugin where a single jump from any player causes every online player on the server to jump.',
    category: 'Minecraft Tooling',
    link: 'https://modrinth.com/plugin/onejumpalljump',
    github: 'https://github.com/PotenFYR-Studios/ojaj',
    modrinthSlug: 'onejumpalljump',
    tags: ['Paper', 'Spigot', 'Fun', 'Modrinth'],
  },
  {
    name: 'EchoingDeaths',
    description:
      'Minecraft plugin adding immersive death-based curses and thematic debuffs to nearby players whenever a death event triggers.',
    category: 'Minecraft Tooling',
    link: 'https://modrinth.com/plugin/echoing-deaths',
    github: 'https://github.com/PotenFYR-Studios/EchoingDeaths',
    modrinthSlug: 'echoing-deaths',
    tags: ['Paper', 'Spigot', 'Immersion'],
  },
  {
    name: 'potenfyr-nest',
    description:
      'Central mirror and catalog of every egg collection published by the studio, kept in sync automatically from the GitHub organization. Browse all multi eggs in one place.',
    category: 'Hosting Eggs',
    github: 'https://github.com/PotenFYR-Studios/potenfyr-nest',
    tags: ['Egg Catalog', 'Pterodactyl', 'Auto-Sync', 'TypeScript'],
  },
  {
    name: 'Shell-Eggs',
    description:
      'Host any shell, incoming, tunneled, reversed, encrypted, covert, web or debug, from one panel egg. Credentials are the only mandatory input; everything else is optional.',
    category: 'Hosting Eggs',
    github: 'https://github.com/PotenFYR-Studios/Shell-Eggs',
    tags: ['Shell', 'Pterodactyl', 'Pelican', 'Docker'],
  },
  {
    name: 'discord-botlists',
    description:
      'Universal multi-botlist SDK for Discord bots: post stats to 27 verified live lists, receive realtime vote webhooks, and parse every botlist API into one shape.',
    category: 'Discord & Bots',
    github: 'https://github.com/PotenFYR-Studios/discord-botlists',
    tags: ['TypeScript', 'SDK', 'Botlists', 'Zero-Dependency'],
  },
  {
    name: 'VigilFYR',
    description:
      'Local guard for AI coding agents: sits between your agent and your filesystem, blocking reads, writes, searches, and commands that touch sensitive areas.',
    category: 'Security & APIs',
    github: 'https://github.com/PotenFYR-Studios/VigilFYR',
    tags: ['Rust', 'AI Agents', 'Filesystem Guard', 'DevSecOps'],
  },
  {
    name: 'FYRwall',
    description:
      'Clean GUI over UFW and iptables for Linux administrators: no root web server, no shell interpolation, and every firewall mutation ships a restore point and rollback path.',
    category: 'Security & APIs',
    github: 'https://github.com/PotenFYR-Studios/FYRwall',
    tags: ['Go', 'Firewall', 'UFW', 'Linux'],
  },
];

interface EggSpec {
  title: string;
  tagline: string;
  supported: string[];
  features: string[];
  command: string;
}

export const EGG_SPECS: EggSpec[] = [
  {
    title: 'Minecraft-Eggs',
    tagline: '18+ Server Types In One Universal Container',
    supported: ['Vanilla', 'Paper', 'Purpur', 'Fabric', 'Forge', 'NeoForge', 'Velocity', 'Bedrock'],
    features: ['Auto-Java selector (8-21)', 'Memory flag optimization (Aikar/ZGC)', 'Crash recovery handler'],
    command: 'git clone https://github.com/PotenFYR-Studios/Minecraft-Eggs',
  },
  {
    title: 'Prog-Language-Eggs',
    tagline: '50+ Programming Languages Compiled & Executed',
    supported: ['Node.js', 'Python', 'Java', 'Rust', 'Go', 'C/C++', 'PHP', 'Ruby', 'Bun', 'Zig'],
    features: ['Multi-architecture (AMD64 / ARM64)', 'Pre-warmed runtime packages', 'Fly.io & K8s compatible'],
    command: 'git clone https://github.com/PotenFYR-Studios/Prog-Language-Eggs',
  },
  {
    title: 'Database-Eggs',
    tagline: 'Universal Multi-Database Production Containers',
    supported: ['PostgreSQL 14-17', 'MariaDB / MySQL', 'MongoDB', 'Redis 7', 'SQLite (WAL)'],
    features: ['Automated database initialization', 'Persistent volume mapping', 'Panel SSL encryption'],
    command: 'git clone https://github.com/PotenFYR-Studios/Database-Eggs',
  },
];
