export const owner = 'aDlnOcOM';
export const defaultRepos = [
  {name: 'cpu-affinity-tool', description: 'Инструмент разработчика'},
  {name: 'SimpleScreenShare', description: 'Демонстрация экрана'},
  {name: 'FLURUX', description: 'Управление VPN, Tor и прокси в Windows'},
];

function validName(name) {
  return typeof name === 'string' && /^[A-Za-z0-9_.-]{1,100}$/.test(name) &&
    !['.', '..', owner.toLowerCase() + '.github.io'].includes(name.toLowerCase());
}

export function readPortfolio(value) {
  if (value == null) return {revision: null, repos: defaultRepos};
  if (typeof value.revision !== 'string' || !value.revision ||
      (value.repos !== undefined && (!value.repos || typeof value.repos !== 'object'))) {
    throw new Error('Некорректные настройки портфолио.');
  }
  const repos = Object.values(value.repos ?? {});
  const names = new Set();
  for (const repo of repos) {
    if (!validName(repo?.name) || typeof repo.description !== 'string' || names.has(repo.name.toLowerCase())) {
      throw new Error('Некорректный список репозиториев.');
    }
    names.add(repo.name.toLowerCase());
  }
  return {revision: value.revision, repos};
}

export async function publicRepositories() {
  const repos = new Map();
  for (let page = 1; ; page++) {
    const response = await fetch('https://api.github.com/users/' + owner + '/repos?type=owner&sort=full_name&per_page=100&page=' + page,
      {signal: AbortSignal.timeout(15000)});
    if (!response.ok) throw new Error('Не удалось получить список GitHub. Попробуйте позднее.');
    const batch = await response.json();
    if (!Array.isArray(batch)) throw new Error('GitHub вернул некорректный список.');
    for (const entry of batch) {
      if (entry?.private !== false || entry.owner?.login?.toLowerCase() !== owner.toLowerCase() || !validName(entry.name)) continue;
      const key = entry.name.toLowerCase();
      const preset = defaultRepos.find(repo => repo.name.toLowerCase() === key);
      repos.set(key, {name: entry.name, description: preset?.description ?? String(entry.description ?? '').slice(0, 500)});
    }
    if (batch.length < 100) break;
  }
  return repos;
}
