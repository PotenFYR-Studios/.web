import { expect, test } from 'bun:test';
import { categorizeRepo, languageShares, withDocs, fetchPublicRepos, ORG_NAME, RateLimit } from '../src/lib/publicRepos';

function repo(name: string) {
  const full_name = `${ORG_NAME}/${name}`;
  return {
    name, full_name, html_url: `https://github.com/${full_name}`,
    private: false, visibility: 'public', pushed_at: '2025-01-01', updated_at: '2025-01-01',
  };
}

test('only explicit public records and selected fields survive pagination', async () => {
  const hidden = {
    ...repo('canary'), description: 'canary', topics: ['canary'], language: 'canary',
    homepage: 'https://canary.invalid', stargazers_count: 999, source: 'canary',
  };
  let page = 0;
  const result = await fetchPublicRepos(async (url, init) => {
    const target = new URL(String(url));
    expect(target.origin).toBe('https://api.github.com');
    expect(target.searchParams.get('type')).toBe('public');
    expect(target.searchParams.get('page')).toBe(String(++page));
    expect(init?.credentials).toBe('omit');
    expect(init?.redirect).toBe('error');
    expect(new Headers(init?.headers).has('authorization')).toBe(false);
    if (page === 1) return Response.json([
      { ...repo('one'), source: 'canary' }, repo('.github'),
      { ...hidden, private: true }, { ...hidden, private: undefined },
      { ...hidden, visibility: 'internal' }, { ...hidden, visibility: 'private' },
      { ...hidden, visibility: undefined },
    ], { headers: { link: '<https://canary.invalid>; rel="next"' } });
    return Response.json([repo('one'), repo('two')]);
  });
  expect(result.map(r => r.name)).toEqual(['one', 'two']);
  expect(JSON.stringify(result).includes('canary')).toBe(false);
  expect(result.reduce((sum, r) => sum + r.stars, 0)).toBe(0);
});

test('full pages continue and late failures discard partial results', async () => {
  for (const response of [Response.json({}), new Response('', { status: 503 }), new Response('bad JSON')]) {
    let calls = 0;
    await expect(fetchPublicRepos(async () => ++calls === 1
      ? Response.json(Array.from({ length: 100 }, (_, i) => repo('r' + i)))
      : response)).rejects.toThrow();
    expect(calls).toBe(2);
  }
});

test('rate limits stop pagination and honor cooldowns', async () => {
  for (const status of [403, 429]) {
    const now = Date.now();
    const headers = new Headers();
    if (status === 429) headers.set('retry-after', '120');
    else headers.set('x-ratelimit-reset', String(Math.ceil(now / 1000) + 120));
    const error = await fetchPublicRepos(async () => new Response(null, { status, headers })).catch(e => e);
    expect(error).toBeInstanceOf(RateLimit);
    expect(error.until).toBeGreaterThanOrEqual(now + 120000);
  }
});

test('classifies new projects using metadata and avoids substring matches', () => {
  for (const [topic, category] of [
    ['Fabric-Mod', 'Minecraft Mod [Fabric]'], ['paper-plugin', 'Minecraft Plugin [Paper/Spigot]'],
    ['neoforge', 'Minecraft Mod'], ['pterodactyl', 'Hosting Eggs'], ['security', 'Security & DevSecOps'],
    ['discord-bot', 'Discord Bot'], ['website', 'Web Platform'], ['api', 'API'], ['robot', 'Open-Source Tooling'],
  ]) expect(categorizeRepo({ name: 'new', topics: [topic] })).toBe(category);
  expect(categorizeRepo({ name: 'new', description: 'A Spigot plugin' })).toContain('Plugin');
});

test('rejects incomplete responses and malformed public records', async () => {
  for (const response of [
    Response.json([repo('partial')], { status: 206 }),
    Response.json([repo('old')], { headers: { age: '3600' } }),
    Response.json([{ ...repo('missing'), updated_at: undefined }]),
    Response.json([{ ...repo('bad'), archived: 'false' }]),
    Response.json([{ ...repo('bad'), forks_count: -1 }]),
    Response.json([repo('..')]),
    Response.json([repo('bad')], { headers: { link: 'broken' } }),
    Response.json(Array.from({ length: 101 }, (_, i) => repo('n' + i))),
  ]) {
    await expect(fetchPublicRepos(async () => response)).rejects.toThrow();
  }
});

test('conflicting visibility across pages never leaves the earlier row visible', async () => {
  const publicRow = { ...repo('example'), id: 42 };
  for (const denied of [
    { ...publicRow, private: true },
    { ...publicRow, visibility: undefined },
    { ...repo('renamed'), id: 42, visibility: 'internal' },
  ]) {
    for (const rows of [[publicRow, denied], [denied, publicRow]]) {
      let page = 0;
      const result = await fetchPublicRepos(async () => Response.json([rows[page++]],
        page === 1 ? { headers: { link: '<page2>; rel="next"' } } : {}));
      expect(result.length).toBe(0);
    }
  }
});

test('a promised next page cannot silently disappear', async () => {
  let page = 0;
  await expect(fetchPublicRepos(async () => ++page === 1
    ? Response.json([repo('one')], { headers: { link: '<page2>; rel="next"' } })
    : Response.json([]))).rejects.toThrow();
});

test('snapshot defaults never include repository rows or arbitrary cached fields', async () => {
  const { clientDefaults } = await import('./catalogDefaults');
  const { homepageKey } = await import('../src/lib/catalogMetrics');
  const key = await homepageKey('https://example.invalid/a', 'https://example.invalid/b');
  const data = {
    lastSyncedAt: new Date().toISOString(), homepageKeys: [key, 'canary'],
    repos: [{ ...repo('canary'), private: true }, repo('formerly-public')],
    org: { name: 'canary' }, totalStars: 999,
    modrinth: { canary: { slug: 'canary', downloads: 99, followers: 1 } },
  };
  expect(clientDefaults(JSON.stringify(data))).toEqual({
    modrinth: {}, homepages: [], projects: [], eggs: [],
  });
  for (const raw of ['', 'null', '{', '{}', '[]', '{"repos":"canary"}']) {
    expect(clientDefaults(raw)).toEqual({ modrinth: {}, homepages: [], projects: [], eggs: [] });
  }
  for (const lastSyncedAt of ['bad', '2000-01-01', '2999-01-01']) {
    expect(clientDefaults(JSON.stringify({ ...data, lastSyncedAt })).homepages).toEqual([]);
  }
  expect(await homepageKey('https://example.invalid/c', 'https://example.invalid/b')).not.toBe(key);
});

test('build copy and homepage approvals require a fresh complete public roster', async () => {
  const { clientDefaults } = await import('./catalogDefaults');
  const { projects, EGG_SPECS } = await import('./catalogContent');
  const { homepageKey } = await import('../src/lib/catalogMetrics');
  const name = EGG_SPECS[0].command.split('/').pop()!;
  const homepage = 'https://example.invalid/';
  const [row] = await fetchPublicRepos(async () => Response.json([{ ...repo(name), homepage }]));
  const now = new Date().toISOString();
  const defaults = (repos: unknown[], lastSyncedAt = now) => clientDefaults(JSON.stringify({ repos, lastSyncedAt }));
  const visible = defaults([row]);
  expect(visible.homepages).toEqual([await homepageKey(row.url, homepage)]);
  expect(visible.eggs.length).toBe(1);
  expect(visible.projects.length).toBe(1);
  expect(projects.length).toBeGreaterThan(1);
  for (const result of [
    defaults([]), defaults([row], '2000-01-01'), defaults([row], 'invalid'),
    defaults([row, null]), defaults([row, { ...row, private: true }]),
    defaults([{ ...row, visibility: undefined }]), defaults([{ ...row, url: 'https://example.invalid/' }]),
  ]) {
    expect(result.projects.length + result.eggs.length + result.homepages.length).toBe(0);
  }
});

test('contradictory ownership or privacy and credentials in links cannot be published', async () => {
  const rows = await fetchPublicRepos(async () => Response.json([
    { ...repo('hidden'), isPrivate: true },
    { ...repo('wrong-owner'), owner: { login: 'elsewhere' } },
    { ...repo('safe'), homepage: 'https://example@example.invalid/' },
  ]));
  expect(rows.length).toBe(1);
  expect(rows[0].name).toBe('safe');
  expect(rows[0].homepage).toBeNull();
});

test('missing, renamed and newly private projects lose their labels, links and metrics', async () => {
  const { projects } = await import('./catalogContent');
  const { clientDefaults } = await import('./catalogDefaults');
  const project = projects.find(p => p.github && p.modrinthSlug)!;
  const slug = project.modrinthSlug!;
  const original = { ...repo(project.github!.split('/').pop()!), id: 123 };
  const data = { slug, downloads: 7, followers: 1, extra: 'fixture-only' };
  const defaults = async (rows: unknown[]) => clientDefaults(JSON.stringify({
    lastSyncedAt: new Date().toISOString(),
    repos: await fetchPublicRepos(async () => Response.json(rows)),
    modrinth: { [slug]: data },
  }));
  const { publicMetrics, metricSlugs } = await import('../src/lib/catalogMetrics');
  expect(Object.keys(publicMetrics({ [slug]: { ...data, downloads: 'invalid' } }, [slug])).length).toBe(0);
  const visible = await defaults([original]);
  expect(visible.modrinth[slug]?.downloads).toBe(7);
  expect(visible.projects.length).toBe(1);
  expect(JSON.stringify(visible).includes('fixture-only')).toBe(false);
  for (const rows of [
    [], [{ ...repo('renamed-fixture'), id: original.id }],
    [{ ...original, private: true, visibility: 'private' }],
    [original, { ...original, visibility: 'internal' }],
  ]) {
    const live = await fetchPublicRepos(async () => Response.json(rows));
    expect(metricSlugs(visible.projects, new Set(live.map(r => r.url.toLowerCase()))).length).toBe(0);
    const hidden = await defaults(rows);
    expect(hidden.projects.length + Object.keys(hidden.modrinth).length).toBe(0);
    expect(JSON.stringify(hidden).includes(slug)).toBe(false);
  }
});

test('static metadata and prerendered copy contain no fixed catalog identifiers', async () => {
  const { projects } = await import('./catalogContent');
  const labels = projects.flatMap(p => [p.github?.split('/').pop(), p.modrinthSlug])
    .filter((s): s is string => !!s).map(s => s.toLowerCase());
  const paths = ['index.html', 'public/llms.txt', 'README.md', 'src/lib/catalogMetrics.ts',
    'src/data/syncedData.json', 'src/components/Hero.tsx', 'src/components/BugBounty.tsx',
    'src/components/HQTerminal.tsx', 'src/components/HQVisualTelemetry.tsx', 'src/components/MinecraftServer.tsx'];
  for (const path of paths) {
    const text = (await Bun.file(path).text()).toLowerCase();
    expect(labels.some(label => text.includes(label)), path).toBe(false);
  }
});

test('public language shares follow changes in the catalog', () => {
  expect(languageShares([])).toEqual({});
  expect(languageShares([{ language: 'Go' }, { language: null }, { language: 'Go' }]))
    .toEqual({ Go: 66.7, Unspecified: 33.3 });
});

test('docs enrich only matched public rows and never supply destination URLs', async () => {
  const repos = await fetchPublicRepos(async () => Response.json([repo('demo'), repo('other')]));
  const entry = { repo: repos[0].url, slug: 'demo', logo: '/showcase/demo/assets/icon.png?v=123456789abc', category: 'Hosting Eggs', pages: 2, website: { summary: 'From guide' }, github: { summary: 'Profile only' } };
  const data = await withDocs(repos, async () => Response.json([entry,
    { ...entry, repo: repos[1].url, slug: '../unsafe' }, { ...entry, repo: 'private' }]));
  expect(data).toHaveLength(2);
  expect(data[0].description).toBe('From guide');
  expect(data[0].docsUrl).toBe('https://docs.potenfyr.in/repo/demo/');
  expect(data[0].logo).toBe('https://docs.potenfyr.in' + entry.logo);
  for (const logo of ['https://example.com/icon.png', '/showcase/demo/assets/../icon.png', '/showcase/other/assets/logo.png']) {
    expect((await withDocs(repos, async () => Response.json([{ ...entry, logo }])))[0].logo).toBeUndefined();
  }
  expect(data[1]).toBe(repos[1]);
  expect(await withDocs(repos, async () => new Response('', { status: 503 }))).toBe(repos);
});

test('versions stay within the verified project and keep slash branch names', async () => {
  const repos = await fetchPublicRepos(async () => Response.json([repo('demo')]));
  const versions = [{slug:'demo',name:'main'}, {slug:'demo--ref-123456789abc',name:'release/v2'}];
  const data = await withDocs(repos, async () => Response.json([{repo:repos[0].url,slug:'demo',pages:1,versions:[
    ...versions,{name:'bad',slug:'other'},{name:'../bad',slug:'demo'},null,
  ]}]));
  expect(data[0].versions).toEqual(versions);
});

test('version cards use branch assets and website copy only', async () => {
  const repos = await fetchPublicRepos(async () => Response.json([repo('demo')]));
  const slug = 'demo--ref-123456789abc';
  const cover = '/showcase/' + slug + '/assets/new.png?v=123456789abc';
  const [item] = await withDocs(repos, async () => Response.json([{repo:repos[0].url,slug:'demo',pages:1,
    versions:[{name:'release/v2', slug, website:{summary:'Studio', tags:['v2']}, github:{summary:'Profile'},
      cover, logo:'/showcase/demo/assets/logo.png'}]}]));
  expect(item.versions?.[0]).toMatchObject({description:'Studio', tags:['v2'], preview:'https://docs.potenfyr.in'+cover});
  expect(item.versions?.[0].logo).toBeUndefined();
});
