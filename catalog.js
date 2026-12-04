'use strict';
(() => {
  // Set branch to the Pages publishing branch if it differs from the default branch.
  const repository = 'aDlnOcOM/aDlnOcOM.github.io';
  const branch = null;
  const api = `https://api.github.com/repos/${repository}`;
  const cacheKey = `adlnocom.catalog.v2:${repository}:${branch || 'default'}`;
  const excluded = new Set(['assets', 'data', 'tests', 'docs', 'scripts', 'node_modules', 'vendor', 'src', 'dist', 'public', 'static', 'css', 'js', 'images', 'media']);

  function discover(entries, ref) {
    if (!Array.isArray(entries)) throw new Error('Invalid repository tree');
    const folders = new Set(entries.filter(e => e?.type === 'tree' && typeof e.path === 'string' && !e.path.includes('/')).map(e => e.path));
    const projects = [];
    for (const entry of entries) {
      if (entry?.type !== 'blob' || !['100644', '100755'].includes(entry.mode) || typeof entry.path !== 'string') continue;
      const match = /^([^/]+)\/index\.html$/.exec(entry.path);
      if (!match) continue;
      const folder = match[1];
      if (!folders.has(folder) || /^[._]/.test(folder) || excluded.has(folder.toLowerCase())) continue;
      const encoded = encodeURIComponent(folder);
      projects.push({title: folder.replace(/[-_]+/g, ' '), description: 'Браузерная игра', type: 'game', url: `./${encoded}/`, source: `https://github.com/${repository}/tree/${encodeURIComponent(ref)}/${encoded}`});
    }
    return projects.sort((a, b) => a.title.localeCompare(b.title, 'ru'));
  }

  async function loadRemote(getJson) {
    const ref = branch || (await getJson(api)).default_branch;
    if (typeof ref !== 'string' || !ref) throw new Error('Publishing branch unknown');
    const treeUrl = `${api}/git/trees/${encodeURIComponent(ref)}`;
    const tree = await getJson(`${treeUrl}?recursive=1`);
    if (tree.truncated || !Array.isArray(tree.tree)) throw new Error('Incomplete repository tree');
    return discover(tree.tree, ref);
  }

  if (typeof module !== 'undefined' && module.exports) { module.exports = {discover, loadRemote}; return; }
  const list = document.getElementById('catalog-list');
  if (!list) return;
  const filter = document.getElementById('catalog-filter');
  const status = document.getElementById('catalog-status');
  const safeUrl = value => {
    if (typeof value !== 'string' || !value.trim()) return null;
    try { const url = new URL(value, location.href); return ['http:', 'https:'].includes(url.protocol) ? url.href : null; } catch { return null; }
  };
  const validProjects = data => Array.isArray(data) ? data.filter(p => p && typeof p.title === 'string' && ['game', 'project'].includes(p.type) && safeUrl(p.url)) : [];
  let projects = [], notice = '';
  function catalogLink(href, label, className) {
    const link = document.createElement('a');
    link.href = href;
    link.textContent = label;
    link.className = className;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  }
  function render() {
    list.replaceChildren();
    const selected = projects.filter(p => filter.value === 'all' || p.type === filter.value);
    status.textContent = (selected.length ? `${selected.length} в каталоге` : 'В этой категории нет проектов.') + (notice ? ` ${notice}` : '');
    for (const p of selected) {
      const card = document.createElement('article'); card.className = 'card catalog-card';
      const tag = document.createElement('span'); tag.className = 'tag'; tag.textContent = p.type === 'game' ? 'Игра' : 'Проект';
      const title = document.createElement('h3'); title.textContent = p.title;
      const desc = document.createElement('p'); desc.textContent = p.description || '';
      const actions = document.createElement('div'); actions.className = 'actions';
      actions.append(catalogLink(safeUrl(p.url), p.type === 'game' ? 'Играть ↗' : 'Открыть ↗', 'button'));
      const source = safeUrl(p.source);
      if (source) actions.append(catalogLink(source, 'Код ↗', 'button secondary'));
      card.append(tag, title, desc, actions); list.append(card);
    }
  }
  filter.addEventListener('change', render);
  async function getJson(url) {
    const response = await fetch(url, {signal: AbortSignal.timeout(8000), cache: 'no-cache'});
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  }
  function combine(auto, extra) {
    const byUrl = new Map();
    for (const project of [...auto, ...extra]) byUrl.set(safeUrl(project.url), project);
    return [...byUrl.values()];
  }
  async function start() {
    const extraPromise = getJson('data/projects.json').then(validProjects).catch(() => []);
    let cached = null;
    try { const value = JSON.parse(localStorage.getItem(cacheKey)); if (Array.isArray(value)) cached = validProjects(value); } catch { /* optional cache */ }
    const extra = await extraPromise;
    if (cached !== null) { projects = combine(cached, extra); notice = 'Обновление списка…'; render(); }
    try {
      const auto = await loadRemote(getJson);
      projects = combine(auto, extra); notice = '';
      try { localStorage.setItem(cacheKey, JSON.stringify(auto)); } catch { /* optional cache */ }
    } catch {
      projects = combine(cached || [], extra);
      notice = cached !== null ? 'GitHub недоступен; показан последний сохранённый список.' : 'Не удалось получить актуальные папки GitHub.';
    }
    render();
  }
  start();
})();
