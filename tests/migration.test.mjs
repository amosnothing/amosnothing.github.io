import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import path from 'node:path';
import { files, postRoute, convertContent, weeklyFileStem, redirectHtml } from '../scripts/prepare-site.mjs';

const softwareGroups = [
    ['development', '研发技术', ['from-request-to-code', 'agentic-engineering', 'sdd-practice', 'coding-agents', 'agent-harness', 'local-agent', 'repository-understanding', 'context-and-multi-agent', 'codebase-design', 'agent-memory', 'parallel-development', 'execution-environments', 'agent-tracing', 'model-routing', 'image-video-understanding', 'delivery-workflow']],
    ['testing', '测试质量', ['quality-engineering', 'api-retry', 'ui-feedback', 'review-replay', 'agent-reliability']],
    ['enterprise', '企业实践', ['enterprise-adoption', 'alibaba-rd-practice', 'bytedance-testing']],
    ['terminology', '术语与方法', ['model-context-protocol', 'agent-skills', 'agent-hooks', 'project-instructions', 'spec-driven-development', 'vibe-coding', 'agent-evals', 'prompt-injection']],
  ];
const articleItems = group => group.items.flatMap(item => item.items ?? [item]);
const softwareSlugs = softwareGroups.flatMap(([, , slugs]) => slugs);

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, '.vitepress/dist');
const navigation = JSON.parse(await readFile(path.join(root, '.vitepress/navigation.json'), 'utf8'));
const renderedDocument = file => {
  const relative = path.relative(root, file);
  const route = navigation.documentRoutes[relative] || '/' + relative.replace(/index\.md$/, '').replace(/\.md$/, '/');
  return route.slice(1) + 'index.html';
};
const read = relative => readFile(path.join(dist, relative), 'utf8');
const exists = async p => { try { await access(p); return true; } catch (error) { if (error.code === 'ENOENT') return false; throw error; } };

test('legacy post dates retain the original Jekyll Shanghai URLs across midnight', () => {
  assert.equal(postRoute('2024-08-26-diary.md', '2024-08-26T17:00:00Z'), '/2024-08-27-diary/');
  assert.equal(postRoute('2019-03-19-install-cygwin-clion.md', '2019-03-19T11:07:57Z'), '/2019-03-19-install-cygwin-clion/');
});
test('standalone blog sources publish dated posts while keeping drafts unpublished', async () => {
  const matter = (await import('gray-matter')).default;
  assert.equal(await exists(path.join(root, '_posts')), false);
  const archive = await read('blog/index.html');
  const feed = await read('feed.xml');
  const published = [];
  let drafts = 0;
  for (const file of (await files(path.join(root, 'blog'))).filter(file => file.endsWith('.md'))) {
    const { data } = matter(await readFile(file, 'utf8'));
    if (!/^\d{4}-\d{2}-\d{2}-.+\.md$/.test(path.basename(file)) || data.published === false) {
      drafts++;
      assert.ok(!navigation.posts.some(post => post.text === data.title), file);
      continue;
    }
    const link = postRoute(file, data.date);
    published.push(link);
    assert.ok(archive.includes(link), file);
    assert.ok(feed.includes(`https://amosnothing.github.io${link}`), file);
    assert.ok((await read(link.slice(1) + 'index.html')).includes(data.title), file);
  }
  assert.ok(drafts > 0, 'Undated drafts are preserved');
  assert.deepEqual(published.sort(), navigation.posts.map(post => post.link).sort());
});
test('Collection allowlist diary renders code and appears first in the archive', async () => {
  const link = '/2026-11-26-classutils-collection-allowlist/';
  assert.equal(navigation.posts[0].link, link);
  const html = await read(link.slice(1) + 'index.html');
  for (const text of ['问题现象', '原因', '为什么需要白名单', '处理方式', '经验',
    'list_customer_head', 'store_order_seq_prefix_config', 'list_customer_filter',
    'auto_cancel_overtime_unpaid_order_config', 'parseParameter', 'setDefaultParameter']) {
    assert.ok(html.includes(text), text);
  }
  assert.ok(html.includes('language-java') && html.includes('language-json'));
  assert.ok(html.includes('<strong>允许 <code>List</code>，不会自动允许它的父接口 <code>Collection</code></strong>'));
  assert.ok((await read('tags/index.html')).includes(link));
  assert.ok((await read('sitemap.xml')).includes(link));
});
test('Jekyll links with spaces and TOCs convert to VitePress without losing content', () => {
  const text = '{% capture article_url %}{% link ai-knowledge-base/a b.md %}{% endcapture %}\n- [主题]({{ article_url | uri_escape }})\n<details open markdown="block">\n<summary>本文目录</summary>\n1. TOC\n{:toc}\n</details>\n## 正文';
  const converted = convertContent(text);
  assert.match(converted, /\[主题\]\(\/ai-knowledge-base\/a%20b\/\)/);
  assert.ok(converted.includes('## 正文'));
  assert.ok(!converted.includes('{%') && !converted.includes('{:toc}'));
});
test('all previously published directory routes and utility endpoints remain available', async () => {
  const routes = JSON.parse(await readFile(path.join(root, 'tests/legacy-routes.json'), 'utf8'));
  for (const route of routes) assert.ok(await exists(path.join(dist, decodeURI(route), 'index.html')), route);
  for (const f of ['404.html', 'feed.xml', 'robots.txt', 'sitemap.xml']) assert.ok(await exists(path.join(dist, f)), f);
});
test('22 AI articles render topic-specific sections, evidence labels and verification metadata', async () => {
  const matter = (await import('gray-matter')).default;
  const source = path.join(root, 'ai-knowledge-base');
  const articles = (await files(source)).filter(f => f.endsWith('.md') && !f.endsWith('/index.md'));
  assert.equal(articles.length, 22);
  for (const file of articles) {
    const relative = renderedDocument(file);
    const html = await read(relative);
    assert.ok(html.includes('参考来源'), relative);
    assert.ok(html.includes('VPDoc') && html.includes('本文目录'), relative);
    assert.ok(!html.includes('{:toc}') && !html.includes('{%'), relative);
    const original = await readFile(file, 'utf8');
    const { data, content } = matter(original);
    const headings = [...content.matchAll(/^## (.+)$/gm)].map(match => match[1]);
    assert.equal(new Set(headings).size, headings.length, `${relative}: distinguish sections in the outline`);
    for (const heading of headings) assert.ok(html.includes(heading), `${relative}: ${heading}`);
    assert.ok(data.last_verified_at && data.verification_scope && data.change_summary, relative);
    assert.ok(Number.isFinite(+new Date(data.last_verified_at)), relative);
    assert.doesNotMatch(content, /核验日期[：:]/, relative);
    const generated = matter(await readFile(path.join(root, '.vitepress/content', relative.replace(/\.html$/, '.md')), 'utf8'));
    for (const key of ['last_verified_at', 'verification_scope', 'change_summary', 'core_terms']) {
      assert.deepEqual(generated.data[key], data[key], `${relative}: ${key} survives generation`);
    }
    const cited = [...content.matchAll(/\[\[(\d+)\]\]\((https:\/\/[^)]+)\)/g)];
    const references = [...content.matchAll(/^- \[(\d+)\] \[[^\n]+?\]\((https:\/\/[^)]+)\)([^\n]*)/gm)];
    assert.deepEqual(new Map(cited.map(([, n, url]) => [n, url])), new Map(references.map(([, n, url]) => [n, url])), `${relative}: sources support the citation map`);
    for (const [, , , label] of references) {
      assert.match(label, /类型：[^；]+；证据等级：(E[123]|N)；支持：.+/, relative);
    }
    const citations = [...original.matchAll(/\[\[\d+\]\]\((https?:\/\/[^)]+)\)/g)].map(m => m[1]);
    assert.ok(citations.length > 0);
    for (const url of citations) assert.ok(html.includes(url.replaceAll('&', '&amp;')), `${relative}: ${url}`);
  }
});
test('general-knowledge articles introduce core terms, identify examples and have no empty sections', async () => {
  const matter = (await import('gray-matter')).default;
  const articles = (await files(path.join(root, 'ai-knowledge-base'))).filter(file => file.endsWith('.md') && !file.endsWith('/index.md'));
  for (const file of articles) {
    const { data, content } = matter(await readFile(file, 'utf8'));
    const body = content.split(/^## 参考来源/m)[0];
    assert.ok(Array.isArray(data.core_terms) && data.core_terms.length >= 1, `${file}: retain defined core terms`);
    assert.equal(new Set(data.core_terms).size, data.core_terms.length, file);
    for (const term of data.core_terms) assert.ok(body.includes(`**${term}`), `${file}: introduce ${term} in prose`);
    const sections = body.replace(/^# .+$/m, '').split(/^## .+$/m);
    assert.ok(sections.every(section => section.trim()), `${file}: provide an introduction and avoid empty sections`);
    assert.match(body, /(?:构造|教学)示例|教学构造/, `${file}: examples must be identified`);
    assert.doesNotMatch(body, /记住这一句|对科研实践的直接启示|硬性写作约束|六条自查/, file);
    const html = await read(renderedDocument(file));
    assert.doesNotMatch(html, /记住这一句/, file);
  }
});

test('public AI pages omit editorial review dates while retaining references', async () => {
  const matter = (await import('gray-matter')).default;
  let articles = 0;
  for (const directory of ['ai-knowledge-base', 'ai-software', 'ai-weekly']) {
    for (const file of (await files(path.join(root, directory))).filter(file => file.endsWith('.md'))) {
      const { data, content } = matter(await readFile(file, 'utf8'));
      const body = content.split(/^## (?:5\. )?参考来源/m)[0];
      assert.doesNotMatch(body, /核验日期[：:]|核对于\s*\d{4}|每篇顶部.*核验|本轮检索|本页原有.*已移除/, file);
      const route = directory === 'ai-weekly'
        ? `ai-weekly/${new Date(data.week_start).toISOString().slice(0, 10)}/index.html`
        : renderedDocument(file);
      const html = await read(route);
      assert.doesNotMatch(html, /核验日期[：:]/, route);
      if (path.basename(file) !== 'index.md') {
        assert.ok(/^## (?:5\. )?参考来源/m.test(content), file);
        assert.ok(html.includes('参考来源'), route);
        articles++;
      }
    }
  }
  assert.equal(articles, 22 + softwareSlugs.length + navigation.weekly.length);
});

test('all generated internal page links resolve and no Liquid syntax leaks', async () => {
  for (const file of (await files(dist)).filter(f => f.endsWith('.html'))) {
    const html = await readFile(file, 'utf8');
    assert.ok(!html.includes('{% capture') && !html.includes('{{ article_url'), file);
    for (const match of html.matchAll(/href="([^"#]+)(?:#[^"]*)?"/g)) {
      const href = match[1];
      if (!href.startsWith('/') || href.startsWith('//') || href.startsWith('/assets/')) continue;
      const pathname = decodeURIComponent(href.split(/[?#]/)[0]);
      const resolved = path.join(dist, pathname, pathname.endsWith('/') ? 'index.html' : '');
      assert.ok(await exists(resolved), `${path.relative(dist, file)} -> ${href}`);
    }
  }
});
test('default theme is unmodified, home cards and static local search ship', async () => {
  assert.equal(await exists(path.join(root, '.vitepress/theme')), false);
  const home = await read('index.html');
  assert.ok(home.includes('VPHero') && home.includes('VPFeatures') && home.includes('理解 AI，学以致用'));
  assert.ok(home.includes('搜索文档'));
  const assets = await files(path.join(dist, 'assets'));
  assert.ok(assets.some(f => f.includes('localSearchIndex')));
  assert.ok((await read('blog/index.html')).includes('2024-08-27-diary'));
});

test('native last-updated footer uses article metadata without a custom theme', async () => {
  const { default: config } = await import('../.vitepress/config.mjs');
  const matter = (await import('gray-matter')).default;
  assert.equal(config.lastUpdated, true);
  assert.equal(config.themeConfig.lastUpdated.text, '最后更新');
  assert.equal(config.themeConfig.lastUpdated.formatOptions.timeZone, 'Asia/Shanghai');
  for (const directory of ['ai-knowledge-base', 'ai-software', 'ai-weekly']) {
    for (const file of (await files(path.join(root, directory))).filter(file => file.endsWith('.md') && !file.endsWith('/index.md'))) {
      const { data } = matter(await readFile(file, 'utf8'));
      const route = directory === 'ai-weekly'
        ? `ai-weekly/${new Date(data.week_start).toISOString().slice(0, 10)}/index.html`
        : renderedDocument(file);
      const html = await read(route);
      assert.ok(html.includes('VPLastUpdated') && html.includes('最后更新'), route);
      assert.equal(html.match(/<time\b[^>]*datetime="([^"]+)"/)[1], new Date(data.updated_at).toISOString(), route);
    }
  }
  for (const frontmatter of [{}, { updated_at: '2026-11-27', lastUpdated: false }]) {
    const page = { frontmatter };
    config.transformPageData(page);
    assert.equal(page.lastUpdated, undefined);
  }
  assert.throws(() => config.transformPageData({ frontmatter: { updated_at: 'invalid' }, relativePath: 'invalid.md' }), /Invalid updated_at: invalid\.md/);
  const home = await read('index.html');
  assert.ok(!home.includes('VPLastUpdated'));
});

test('the generated official local-search index finds document topics', async () => {
  const { createRequire } = await import('node:module');
  const { pathToFileURL } = await import('node:url');
  const require = createRequire(import.meta.resolve('vitepress'));
  const MiniSearch = require('minisearch');
  const asset = (await files(path.join(dist, 'assets'))).find(f => f.includes('@localSearchIndexroot'));
  const data = (await import(pathToFileURL(asset))).default;
  const index = MiniSearch.loadJSON(data, { fields: ['title', 'titles', 'text'], storeFields: ['title', 'titles'] });
  for (const [query, expected] of [['RAG', '/practice/rag/'], ['上下文', '/fundamentals/context-window/'], ['Reasoning', '/frontiers/reasoning-models/'], ['TestGen', '/ai-software/quality-engineering/'], ['NL2Test', '/ai-software/bytedance-testing/'], ['Harness', '/ai-software/agent-harness/']]) {
    assert.ok(index.search(query, { prefix: true, fuzzy: 0.2 }).slice(0, 10).some(r => r.id.includes(expected)), query);
  }
});

test('CI dependency downloads use the public npm registry', async () => {
  const lock = JSON.parse(await readFile(path.join(root, 'package-lock.json'), 'utf8'));
  for (const [name, item] of Object.entries(lock.packages)) {
    if (item.resolved) assert.equal(new URL(item.resolved).hostname, 'registry.npmjs.org', name);
  }
});

test('AI document emphasis renders as strong text, including CJK parenthesis boundaries', async () => {
  const articles = [...await files(path.join(root, 'ai-knowledge-base')), ...await files(path.join(root, 'ai-software'))].filter(f => f.endsWith('.md'));
  let terms = 0;
  for (const file of articles) {
    const relative = renderedDocument(file);
    const html = await read(relative);
    const source = await readFile(file, 'utf8');
    for (const [, term] of source.matchAll(/\*\*([^*\n]+)\*\*/g)) {
      const escaped = term.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
      assert.ok(html.includes(`<strong>${escaped}</strong>`), `${relative}: ${term}`);
      terms++;
    }
  }
  assert.ok(terms > 50, 'Verify emphasis across the knowledge base');
});

test('weekly news uses one ISO-week-named file per week and appears in navigation and output', async () => {
  const matter = (await import('gray-matter')).default;
  const reports = (await files(path.join(root, 'ai-weekly'))).filter(f => f.endsWith('.md'));
  const weeks = new Set();
  const archive = await read('ai-weekly/index.html');
  const home = await read('index.html');
  for (const file of reports) {
    const name = path.basename(file, '.md');
    assert.match(name, /^\d{4}-week\d{2}$/);
    assert.ok(!weeks.has(name), `Duplicate weekly report: ${name}`);
    weeks.add(name);
    const source = matter(await readFile(file, 'utf8'));
    assert.equal(weeklyFileStem(source.data.week_start), name);
    const sections = [...source.content.matchAll(/^## (国内资讯|国外资讯)\n([\s\S]*?)(?=^## |$(?![\s\S]))/gm)];
    assert.deepEqual(sections.map(([, region]) => region), ['国内资讯', '国外资讯'], name);
    const headlines = sections.flatMap(([, , body]) => [...body.matchAll(/^### \d{4}-\d{2}-\d{2}｜(.+)$/gm)].map(match => match[1].trim()));
    assert.ok(new Set(headlines).size >= 10, `${name}: at least 10 distinct weekly news items required`);
    for (const [, region, body] of sections) {
      const items = [...body.matchAll(/^### (\d{4}-\d{2}-\d{2})｜([^\n]+)\n([\s\S]*?)(?=^### |$(?![\s\S]))/gm)];
      assert.ok(items.length > 0, `${name}: ${region} must contain news`);
      const dates = items.map(([, date]) => date);
      assert.deepEqual(dates, [...dates].sort().reverse(), `${name}: ${region} newest first`);
      for (const [, date, title, text] of items) {
        assert.equal(text.match(/\*\*(?:发布|报道)日期\*\*：(\d{4}-\d{2}-\d{2})/)[1], date, title);
        assert.ok(date >= new Date(source.data.week_start).toISOString().slice(0, 10) && date <= new Date(source.data.week_end).toISOString().slice(0, 10), title);
      }
    }
    const citations = [...source.content.matchAll(/\[\[(\d+)\]\]\((https:\/\/[^)]+)\)/g)];
    const references = [...source.content.matchAll(/^- \[(\d+)\] \[[^\n]+?\]\((https:\/\/[^)]+)\)/gm)];
    assert.deepEqual(new Map(citations.map(([, n, url]) => [n, url])), new Map(references.map(([, n, url]) => [n, url])), name);
    assert.deepEqual([...new Set(citations.map(([, n]) => Number(n)))], references.map((_, i) => i + 1), name);

    const date = new Date(source.data.week_start).toISOString().slice(0, 10);
    assert.equal(new Date(source.data.week_end) - new Date(source.data.week_start), 6 * 86400000);
    assert.ok(new Date(source.data.updated_at) >= new Date(source.data.week_start));
    const link = `/ai-weekly/${date}/`;
    const html = await read(`ai-weekly/${date}/index.html`);
    assert.ok(archive.includes(link) && html.includes('周报归档'), name);
    const targets = [...archive.matchAll(/href="(\/ai-weekly\/[^"#]+\/)#([^"]+)"/g)]
      .filter(([, route]) => route === link).map(([, , id]) => decodeURIComponent(id));
    assert.equal(new Set(targets).size, headlines.length, name);
    for (const id of targets) assert.ok(html.includes(`<h3 id="${id}"`), `${name}: ${id}`);
    assert.ok(home.includes('/ai-weekly/'));
    assert.ok(html.includes('新闻概览') && html.includes('原文') && html.includes('参考来源'), name);
    const urls = [...source.content.matchAll(/\[\[\d+\]\]\((https:\/\/[^)]+)\)/g)].map(m => m[1]);
    assert.ok(urls.length > 0, name);
    for (const url of urls) assert.ok(html.includes(url), `${name}: ${url}`);
  }
  const first = await read('ai-weekly/2026-11-23/index.html');
  for (const topic of ['蛋白质设计', 'Claude Ship', 'Working with AI', '量子算法', 'Shirudo', 'RoboTrack', 'Private Inference', 'Install as app', 'SWE-2.1', 'Skills over MCP', 'Niji 8', 'Siren']) assert.ok(first.includes(topic), topic);
  assert.equal((first.match(/<h3 id="/g) || []).length, 14);
  assert.ok(first.includes('2026 年 11 月 27 日（北京时间）'));
  const updated = matter(await readFile(path.join(root, 'ai-weekly/2026-week48.md'), 'utf8'));
  assert.equal(new Date(updated.data.updated_at).toISOString().slice(0, 10), '2026-12-02');
  const citations = [...updated.content.matchAll(/\[\[(\d+)\]\]\((https:\/\/[^)]+)\)/g)];
  const references = [...updated.content.matchAll(/^- \[(\d+)\] \[[^\n]+?\]\((https:\/\/[^)]+)\)/gm)];
  assert.deepEqual(new Map(citations.map(([, n, url]) => [n, url])), new Map(references.map(([, n, url]) => [n, url])));
});


test('weekly citations match unique references and news dates stay within the issue', async () => {
  const matter = (await import('gray-matter')).default;
  const reports = (await files(path.join(root, 'ai-weekly'))).filter(file => file.endsWith('.md'));
  for (const file of reports) {
    const { data, content } = matter(await readFile(file, 'utf8'));
    const name = path.basename(file);
    const citations = [...content.matchAll(/\[\[(\d+)\]\]\((https:\/\/[^)]+)\)/g)];
    const references = [...content.matchAll(/^- \[(\d+)\] \[[^\n]+?\]\((https:\/\/[^)]+)\)/gm)];
    const referenceMap = new Map(references.map(([, number, url]) => [number, url]));
    assert.ok(citations.length > 0, `${name}: citations required`);
    assert.equal(referenceMap.size, references.length, `${name}: unique reference numbers`);
    assert.deepEqual(references.map(([, number]) => Number(number)), references.map((_, i) => i + 1), `${name}: sequential references`);
    assert.deepEqual(new Set(citations.map(([, number]) => number)), new Set(referenceMap.keys()), `${name}: no missing or unused references`);
    for (const [, number, url] of citations) {
      assert.equal(url, referenceMap.get(number), `${name}: citation ${number} URL`);
    }
    for (const [, date] of content.matchAll(/\*\*(?:发布|报道)日期\*\*：(\d{4}-\d{2}-\d{2})/g)) {
      assert.ok(new Date(date) >= new Date(data.week_start), `${name}: date before issue`);
      assert.ok(new Date(date) <= new Date(data.week_end), `${name}: date after issue`);
      assert.ok(new Date(date) <= new Date(data.updated_at), `${name}: date after cutoff`);
    }
  }
});

test('ISO weekly filenames handle year boundaries and two-digit weeks', () => {
  assert.equal(weeklyFileStem('2026-11-23'), '2026-week48');
  assert.equal(weeklyFileStem('2025-12-29'), '2026-week01');
  assert.equal(weeklyFileStem('2020-12-28'), '2020-week53');
  assert.equal(weeklyFileStem('2021-01-04'), '2021-week01');
  assert.throws(() => weeklyFileStem('2026-11-26'), /Monday/);
  assert.throws(() => weeklyFileStem('invalid'), /Monday/);
});


test('English routes, short sidebar labels and full document headings remain consistent', async () => {
  assert.equal(navigation.groups.length, 4);
  for (const group of navigation.groups) {
    assert.ok(group.text.length <= 6, group.text);
    assert.match(group.link, /^\/ai-knowledge-base\/[a-z-]+\/$/);
    for (const item of group.items) {
      assert.ok(item.text.length <= 10, item.text);
      assert.match(item.link, /^\/ai-knowledge-base\/[a-z-]+\/[a-z-]+\/$/);
    }
  }
  const html = await read('ai-knowledge-base/fundamentals/context-window/index.html');
  assert.ok(html.includes('上下文窗口：输入容量、位置与计算成本'));
  assert.ok(html.includes('href="/ai-knowledge-base/fundamentals/context-window/"'));
  for (const [oldRoute, target] of Object.entries(navigation.legacyRoutes)) {
    const legacy = await read(oldRoute.slice(1) + 'index.html');
    assert.ok(legacy.includes(`rel="canonical" href="https://amosnothing.github.io${target}"`));
    assert.ok(legacy.includes(`content="0;url=${target}"`));
    assert.ok(legacy.includes('location.search + location.hash'));
  }
  const sitemap = await read('sitemap.xml');
  assert.ok(sitemap.includes('/fundamentals/context-window/'));
  for (const route of Object.keys(navigation.legacyRoutes)) assert.ok(!sitemap.includes(encodeURI(route)));
});

test('legacy redirects preserve query and fragment and reject unsafe targets', async () => {
  const { runInNewContext } = await import('node:vm');
  const html = redirectHtml('/ai-knowledge-base/fundamentals/context-window/');
  const script = html.match(/<script>(.*?)<\/script>/s)[1];
  let destination;
  runInNewContext(script, { location: { search: '?from=bookmark', hash: '#section', replace(value) { destination = value; } } });
  assert.equal(destination, '/ai-knowledge-base/fundamentals/context-window/?from=bookmark#section');
  assert.throws(() => redirectHtml('https://example.com/'), /Invalid redirect/);
  assert.throws(() => redirectHtml('/ai-knowledge-base/<script>/'), /Invalid redirect/);
});


test('software engineering articles render reusable assets, evidence and stable navigation', async () => {
  const matter = (await import('gray-matter')).default;
  const articles = (await files(path.join(root, 'ai-software'))).filter(file => file.endsWith('.md') && !file.endsWith('/index.md'));
  assert.equal(articles.length, softwareSlugs.length);
  assert.deepEqual(navigation.software.flatMap(articleItems).map(item => item.link),
    softwareSlugs.map(slug => `/ai-software/${slug}/`));
  const index = await read('ai-software/index.html');
  for (const file of articles) {
    const { data, content } = matter(await readFile(file, 'utf8'));
    assert.equal(data.category, 'AI 软件工程');
    assert.equal(data.level, '通识进阶');
    assert.ok(data.updated_at);
    const link = `/ai-software/${path.basename(file, '.md')}/`;
    const item = navigation.software.flatMap(articleItems).find(item => item.link === link);
    assert.ok(item && item.text.length <= 10, link);
    assert.ok(index.includes(link));
    const html = await read(link.slice(1) + 'index.html');
    const prose = content.replace(/^```[^\n]*\n[\s\S]*?^```[ \t]*$/gm, '');
    const headings = [...prose.matchAll(/^## (.+)$/gm)].map(match => match[1]);
    assert.equal(new Set(headings).size, headings.length, `${link}: distinct outline entries`);
    for (const heading of headings) assert.ok(html.includes(heading), `${link}: ${heading}`);
    assert.ok(html.includes(data.title) && html.includes('参考来源'), link);
    if (prose.includes('核心摘要')) assert.ok(html.includes('核心摘要'), link);
    assert.match(prose, /验收|验证/, link);
    assert.match(prose, /边界|限制|局限|代价|不能|不代表/, link);
    assert.doesNotMatch(prose, /记住这一句|概念解析与生活类比|最新演进与代表性实践/, link);
    const asset = content.match(/^```(text|markdown)\n([\s\S]*?)^```/m);
    assert.ok(asset && /{{[^}]+}}/.test(asset[2]), `${link}: reusable asset has explicit project placeholders`);
    assert.ok(html.includes(`language-${asset[1]}`), `${link}: reusable asset renders`);
    if (path.dirname(file).endsWith('/enterprise')) {
      assert.ok(data.evidence_type && data.reviewed_sources?.length, link);
      assert.match(prose, /报告|演示|观察期/, link);
      assert.match(prose, /试点/, link);
    } else {
      assert.match(prose, /教学示例|教学构造/, link);
    }
    if (path.basename(file) === 'agent-evals.md') {
      assert.match(content, /{{提交 SHA}}/);
      assert.match(content, /有效执行次数/);
      assert.match(content, /本文没有实际运行/);
      assert.doesNotMatch(html, /先约定证据，再执行任务/);
    }
    const sources = [...content.matchAll(/\[\[(\d+)\]\]\((https:\/\/[^)]+)\)/g)];
    assert.ok(new Set(sources.map(match => match[1])).size >= (data.reviewed_sources ? 1 : 3), link);
    const references = [...content.matchAll(/^- \[(\d+)\] \[[^\n]+?\]\((https:\/\/[^)]+)\)/gm)];
    assert.deepEqual(new Map(sources.map(([, n, url]) => [n, url])), new Map(references.map(([, n, url]) => [n, url])), `Citation/reference mismatch: ${link}`);
    for (const [, , url] of sources) assert.ok(html.includes(url), url);
  }
  assert.ok((await read('index.html')).includes('/ai-software/'));
  assert.ok((await read('sitemap.xml')).includes('/ai-software/enterprise-adoption/'));
});


test('reviewed enterprise cases use dated primary evidence within a six-month window', async () => {
  const matter = (await import('gray-matter')).default;
  const expected = ['enterprise-adoption', 'alibaba-rd-practice', 'bytedance-testing'];
  const allowed = new Set(['blog.qoder.com', 'www.toutiao.com', 'arxiv.org']);
  for (const name of expected) {
    const { data, content } = matter(await readFile(path.join(root, `ai-software/enterprise/${name}.md`), 'utf8'));
    const start = new Date(data.source_window_start);
    const end = new Date(data.source_window_end);
    const earliest = new Date(end);
    earliest.setUTCMonth(earliest.getUTCMonth() - 6);
    assert.ok(Number.isFinite(+start) && Number.isFinite(+end) && start >= earliest && start <= end, name);
    assert.equal(+new Date(data.reviewed_at), +end, name);
    const updated = new Date(data.updated_at);
    assert.ok(Number.isFinite(+updated) && updated >= new Date(data.reviewed_at), `${name}: editorial updates may follow source review`);
    assert.ok(data.evidence_type && data.reviewed_sources?.length, name);
    const cited = new Set([...content.matchAll(/\[\[\d+\]\]\((https:\/\/[^)]+)\)/g)].map(m => m[1]));
    assert.deepEqual(cited, new Set(data.reviewed_sources.map(s => s.url)), name);
    for (const source of data.reviewed_sources) {
      const date = new Date(source.published_at);
      assert.ok(Number.isFinite(+date) && date >= start && date <= end, `${name}: ${source.url}`);
      assert.ok(source.publisher && allowed.has(new URL(source.url).hostname), source.url);
    }
  }
  const overview = await read('ai-software/enterprise-adoption/index.html');
  for (const stale of ['arxiv.org/abs/2402.09171', 'openai.com/index/rakuten/', 'github-copilots-impact-in-the-enterprise-with-accenture']) assert.ok(!overview.includes(stale), stale);
  assert.doesNotMatch(overview, /暂不新增腾讯案例文章|本轮检索|本页原有/, 'Public case overview explains the evidence rather than editing history');
  const bytedance = await read('ai-software/bytedance-testing/index.html');
  for (const qualification of ['允许少量后续修改', '2025 年 3 月', '不代表缺陷检出率']) assert.ok(bytedance.includes(qualification), qualification);
  assert.ok((await read('ai-software/alibaba-rd-practice/index.html')).includes('全流程操作明确以演示呈现'));
});


test('software topics have collapsible groups, group landing pages and stable article URLs', async () => {
  const matter = (await import('gray-matter')).default;
  const expected = softwareGroups;
  assert.equal(navigation.software.length, expected.length);
  const overview = await read('ai-software/index.html');
  for (const [i, [slug, label, articles]] of expected.entries()) {
    const group = navigation.software[i];
    assert.equal(group.text, label);
    assert.equal(group.link, `/ai-software/${slug}/`);
    assert.equal(group.collapsed, false);
    assert.deepEqual(articleItems(group).map(item => item.link), articles.map(name => `/ai-software/${name}/`));
    assert.ok(overview.includes(group.link));
    const landing = await read(`ai-software/${slug}/index.html`);
    if (slug === 'development') {
      assert.equal(group.items.length, 6);
      for (const topic of group.items) {
        assert.equal(topic.collapsed, true);
        assert.ok(topic.items.length >= 2 && topic.items.length <= 3);
        assert.ok(overview.includes(`href="${group.link}#${topic.id}"`));
        assert.ok(landing.includes(`id="${topic.id}"`));
      }
    }
    for (const name of articles) {
      const file = `ai-software/${slug}/${name}.md`;
      const route = `/ai-software/${name}/`;
      const source = matter(await readFile(path.join(root, file), 'utf8'));
      assert.equal(navigation.documentRoutes[file], route);
      assert.ok(landing.includes(source.data.title) && landing.includes(route));
      const html = await read(route.slice(1) + 'index.html');
      const sections = [...html.matchAll(/<section class="VPSidebarItem level-0([^"]*)"/g)];
      assert.equal(sections.filter(([, classes]) => classes.split(' ').includes('collapsible')).length, 4);
      assert.equal((html.match(/class="VPSidebarItem level-[12] is-link/g) || []).length, softwareSlugs.length + 1);
      for (const [, title] of expected) assert.ok(html.includes(title));
    }
  }
});


test('AI general-knowledge section is renamed without changing the site brand or URLs', async () => {
  const { default: config } = await import('../.vitepress/config.mjs');
  assert.equal(config.title, 'AI 知识库');
  assert.deepEqual(config.themeConfig.nav.find(item => item.link === '/ai-knowledge-base/'), { text: 'AI 通识', link: '/ai-knowledge-base/', activeMatch: '^/ai-knowledge-base/' });
  assert.deepEqual(config.themeConfig.sidebar['/ai-knowledge-base/'][0], { text: '通识概览', link: '/ai-knowledge-base/' });
  const overview = await read('ai-knowledge-base/index.html');
  assert.match(overview, /<title>AI 通识 \| AI 知识库<\/title>/);
  assert.match(overview, /<h1[^>]*>AI 通识/);
  assert.ok(overview.includes('通识概览'));
  assert.ok((await read('index.html')).includes('AI 通识'));
});


test('every generated page keeps its referenced local scripts, styles and images', async () => {
  let checked = 0;
  for (const file of (await files(dist)).filter(file => file.endsWith('.html'))) {
    const html = await readFile(file, 'utf8');
    for (const [, , url] of html.matchAll(/<(script|link|img)\b[^>]*?(?:src|href)="([^"]+)"/g)) {
      if (!url.startsWith('/') || url.startsWith('//')) continue;
      const resource = decodeURIComponent(url.split(/[?#]/)[0]);
      assert.ok(await exists(path.join(dist, resource)), `${path.relative(dist, file)} -> ${url}`);
      checked++;
    }
  }
  assert.ok(checked > 100, 'Check resources across rendered pages');
});

test('top navigation highlights exactly the containing section on landing pages and articles', async () => {
  const pages = new Map([
    ['/', '/'], ['/aboutme/', '/aboutme/'],
    ['/blog/', '/blog/'], ['/tags/', '/blog/'],
    ['/page2/', '/blog/'], ['/page3/', '/blog/'], ['/page4/', '/blog/'],
    ['/ai-knowledge-base/', '/ai-knowledge-base/'],
    ['/ai-software/', '/ai-software/'], ['/ai-weekly/', '/ai-weekly/'],
  ]);
  for (const route of Object.values(navigation.documentRoutes)) {
    if (route.startsWith('/ai-knowledge-base/')) pages.set(route, '/ai-knowledge-base/');
    if (route.startsWith('/ai-software/')) pages.set(route, '/ai-software/');
  }
  for (const item of navigation.weekly) pages.set(item.link, '/ai-weekly/');
  for (const post of navigation.posts) pages.set(post.link, '/blog/');
  for (const [route, expected] of pages) {
    const html = await read(route.slice(1) + 'index.html');
    const links = [...html.matchAll(/<a\b[^>]*class="([^"]*\bVPNavBarMenuLink\b[^"]*)"[^>]*href="([^"]+)"[^>]*>/g)];
    assert.equal(links.length, 6, route);
    const active = links.filter(([, classes]) => classes.split(' ').includes('active'));
    assert.deepEqual(active.map(([, , href]) => href), [expected], route);
  }
  const missing = await read('404.html');
  assert.doesNotMatch(missing, /class="[^"]*VPNavBarMenuLink[^"\n]*\bactive\b/);
});

test('December 4 news brief preserves citations, new releases and prior-week context', async () => {
  const matter = (await import('gray-matter')).default;
  const { data, content } = matter(await readFile(path.join(root, 'ai-weekly/2026-week49.md'), 'utf8'));
  const citations = [...content.matchAll(/\[\[(\d+)\]\]\((https:\/\/[^)]+)\)/g)];
  const references = [...content.matchAll(/^- \[(\d+)\] \[[^\n]+?\]\((https:\/\/[^)]+)\)/gm)];
  assert.equal(new Date(data.updated_at).toISOString().slice(0, 10), '2026-12-04');
  assert.equal(references.length, 20);
  assert.deepEqual(new Map(citations.map(([, n, url]) => [n, url])), new Map(references.map(([, n, url]) => [n, url])));
  assert.equal([...content.matchAll(/^### \d{4}-\d{2}-\d{2}｜/gm)].length, 16);
  assert.match(content, /## 上周延伸：[\s\S]*2026 年 11 月 27 日/);
  const html = await read('ai-weekly/2026-11-30/index.html');
  for (const term of ['Molmo 3', 'dots', 'Gemini 4 Live', 'MolmoWeb 2', '抗量子密码迁移', '城市治理', 'Trainium3SR', 'CIRG', 'Project C2', 'Siri AI', 'Search Services History', '上周延伸', '国内资讯', '国外资讯', 'Seed Audio 1.5', 'Chatterfly', '深圳']) assert.ok(html.includes(term), term);
  for (const [, , url] of references) assert.ok(html.includes(url), url);
  assert.ok((await read('sitemap.xml')).includes('/ai-weekly/2026-11-30/'));
});

test('public pages omit repository maintenance and news editing instructions', async () => {
  const matter = (await import('gray-matter')).default;
  const editorialNotes = /只维护一个 Markdown 文件|ISO 周数命名|同周消息追加到原文件|同一周的新消息继续补充本文件|本期收录\s*\d+\s*条|本次补充第\s*\d+[—–-]\d+\s*条|编辑规则留在维护文档|内部写作约束与自查过程/;
  for (const file of (await files(path.join(root, '.vitepress/content'))).filter(file => file.endsWith('.md'))) {
    const { content } = matter(await readFile(file, 'utf8'));
    assert.doesNotMatch(content, editorialNotes, path.relative(root, file));
  }
  const archive = await read('ai-weekly/index.html');
  assert.ok(archive.includes('AI 研究、产品与行业动态，按周归档。'));
  assert.doesNotMatch(archive, /Markdown|ISO 周|2026-week48\.md/);
  assert.doesNotMatch(await read('ai-weekly/2026-11-23/index.html'), editorialNotes);
});


test('AI engineering terminology connects definitions, constructed tasks and published discovery paths', async () => {
  const matter = (await import('gray-matter')).default;
  const names = ['model-context-protocol', 'agent-skills', 'agent-hooks', 'project-instructions',
    'spec-driven-development', 'vibe-coding', 'agent-evals', 'prompt-injection'];
  const index = await read('ai-software/index.html');
  const landing = await read('ai-software/terminology/index.html');
  const sitemap = await read('sitemap.xml');
  const { createRequire } = await import('node:module');
  const { pathToFileURL } = await import('node:url');
  const require = createRequire(import.meta.resolve('vitepress'));
  const MiniSearch = require('minisearch');
  const asset = (await files(path.join(dist, 'assets'))).find(file => file.includes('@localSearchIndexroot'));
  const data = (await import(pathToFileURL(asset))).default;
  const search = MiniSearch.loadJSON(data, { fields: ['title', 'titles', 'text'], storeFields: ['title', 'titles'] });
  const queries = ['MCP', 'Skill', 'Hook', 'AGENTS', 'SDD', 'Vibe', 'Evals', 'Injection'];
  assert.ok(index.includes('/ai-software/terminology/'));
  for (const [i, name] of names.entries()) {
    const { content } = matter(await readFile(path.join(root, `ai-software/terminology/${name}.md`), 'utf8'));
    const prose = content.replace(/^```[^\n]*\n[\s\S]*?^```[ \t]*$/gm, '');
    assert.match(prose, /教学(?:构造|示例)/, name);
    assert.match(prose, /验收|检查/, name);
    assert.match(content, /{{[^}]+}}/, `${name}: reusable project-specific material`);
    if (name === 'agent-evals') {
      assert.match(content, /不能只运行工具自己新增的测试/, name);
      assert.match(content, /用于调试的任务和最终评价任务应分开/, name);
    }
    const route = `/ai-software/${name}/`;
    assert.ok(index.includes(route) && landing.includes(route) && sitemap.includes(route), name);
    assert.ok(search.search(queries[i], { prefix: true }).some(result => result.id.includes(route)), `${name}: searchable published page`);
    const html = await read(route.slice(1) + 'index.html');
    for (const [, url] of content.matchAll(/\]\((\/[^)#]+)(?:#[^)]*)?\)/g)) {
      assert.ok(html.includes(url), `${name}: related reading ${url}`);
    }
  }
});


test('engineering basics are discoverable from overview, module navigation and sitemap', async () => {
  const expected = {
    fundamentals: ['tokens-and-cost', 'generation-parameters', 'capability-and-knowledge-limits'],
    frontiers: ['tool-calling-and-mcp', 'context-engineering'],
    practice: ['structured-outputs', 'evals-and-regression', 'fine-tuning-decisions', 'ai-coding-and-testing'],
    ecosystem: ['deployment-and-quantization', 'engineering-security'],
  };
  const overview = await read('ai-knowledge-base/index.html');
  const sitemap = await read('sitemap.xml');
  for (const [group, slugs] of Object.entries(expected)) {
    const base = `/ai-knowledge-base/${group}/`;
    const landing = await read(base.slice(1) + 'index.html');
    const links = navigation.groups.find(item => item.link === base).items.map(item => item.link);
    for (const slug of slugs) {
      const route = `${base}${slug}/`;
      assert.ok(links.includes(route), `${route}: sidebar entry`);
      assert.ok(overview.includes(route) && landing.includes(route), `${route}: reading entry points`);
      assert.ok(sitemap.includes(route), `${route}: sitemap`);
      const html = await read(route.slice(1) + 'index.html');
      assert.match(html, /教学构造|教学示例|构造示例/, `${route}: examples are not measured evidence`);
    }
  }
  const parameters = await read('ai-knowledge-base/fundamentals/generation-parameters/index.html');
  assert.ok(parameters.includes('低温度不是确定性保证'));
  const structured = await read('ai-knowledge-base/practice/structured-outputs/index.html');
  assert.ok(structured.includes('合法 JSON、符合结构、符合事实是三项不同检查'));
});

test('Molmo 3 news retains publication metadata, overview, reading notes and original source', async () => {
  const source = await readFile(path.join(root, 'ai-weekly/2026-week49.md'), 'utf8');
  const item = source.match(/^### 2026-12-03｜Ai2 发布 Molmo 3[\s\S]*?(?=^### )/m)?.[0];
  assert.ok(item);
  assert.match(item, /\*\*发布日期\*\*：2026-12-03 · \*\*类别\*\*：多模态与开放研究 · \*\*状态\*\*：/);
  for (const label of ['新闻概览', '阅读提示', '原文']) assert.ok(item.includes(`**${label}**`));
  assert.match(item, /\*\*原文\*\*.*https:\/\/allenai.org\/blog\/molmo3/);
  assert.doesNotMatch(item, /核心内容|一句话看点|值得关注/);
  const html = await read('ai-weekly/2026-11-30/index.html');
  assert.ok(html.includes('Molmo 3: Bringing 3D understanding and grounding to an open vision-language model'));
  assert.doesNotMatch(html, /一句话看点|Ai2 官方发布/);
});

test('weekly review detects backfills, new issues and removed issues without editing the baseline', async () => {
  const { compareIssues } = await import('../scripts/review-weekly.mjs');
  const file = 'ai-weekly/2026-week48.md';
  const source = '### 工具回传\n正文\n';
  const [first] = compareIssues('', [[file, source]]);
  const baseline = `${first.hash}  ${file}`;
  assert.equal(first.status, '新增');
  assert.deepEqual(compareIssues(baseline, [[file, source.replaceAll('\n', '\r\n')]]), []);
  const [edited] = compareIssues(baseline, [[file, source + '补录']]);
  assert.equal(edited.status, '有变更');
  assert.deepEqual(edited.titles, ['工具回传']);
  assert.equal(compareIssues(baseline, [])[0].status, '文件缺失');
  assert.throws(() => compareIssues(baseline + '\n' + baseline, []), /重复登记/);
});
