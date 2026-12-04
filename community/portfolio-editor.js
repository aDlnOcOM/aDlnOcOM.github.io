import {publicRepositories, readPortfolio} from './portfolio.js';

export function portfolioEditor(client) {
  const section = document.getElementById('portfolio-editor');
  const form = document.getElementById('portfolio-form');
  const choices = document.getElementById('repo-choices');
  const status = document.getElementById('portfolio-status');
  const reload = document.getElementById('repo-reload');
  const save = form.querySelector('[type=submit]');
  let user = null, request = 0, revision = null;
  let catalog = new Map();

  async function load() {
    const ticket = ++request;
    choices.disabled = save.disabled = true;
    reload.hidden = true;
    choices.querySelectorAll('label').forEach(label => label.remove());
    status.textContent = 'Загрузка репозиториев…';
    try {
      const [settings, available] = await Promise.all([client.getPortfolio(), publicRepositories()]);
      if (ticket !== request) return;
      const current = readPortfolio(settings);
      revision = current.revision;
      const selected = new Set(current.repos.map(repo => repo.name.toLowerCase()));
      catalog = new Map(current.repos.map(repo => [repo.name.toLowerCase(), repo]));
      for (const [key, repo] of available) catalog.set(key, repo);
      for (const [key, repo] of [...catalog].sort(([a], [b]) => a.localeCompare(b))) {
        const label = document.createElement('label');
        const input = document.createElement('input');
        input.type = 'checkbox'; input.value = key; input.checked = selected.has(key);
        label.append(input, repo.name + (available.has(key) ? '' : ' (недоступен на GitHub)'));
        choices.append(label);
      }
      choices.disabled = false;
      status.textContent = catalog.size ? '' : 'Публичных репозиториев пока нет.';
    } catch (error) {
      if (ticket !== request) return;
      status.textContent = 'Не удалось загрузить настройки или список GitHub.';
      reload.hidden = false;
    }
  }

  choices.addEventListener('change', () => { save.disabled = false; status.textContent = ''; });
  reload.addEventListener('click', load);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!user || choices.disabled || save.disabled) return;
    const ticket = request;
    const selected = Array.from(choices.querySelectorAll('input:checked'), box => catalog.get(box.value));
    choices.disabled = save.disabled = true;
    reload.hidden = true;
    status.textContent = 'Сохранение…';
    try {
      const nextRevision = await client.savePortfolio(revision, selected);
      if (request !== ticket) return;
      revision = nextRevision;
      status.textContent = 'Сохранено. Репозиториев на главной — ' + selected.length + '.';
    } catch (error) {
      if (request !== ticket) return;
      status.textContent = error.message;
      reload.hidden = false; save.disabled = false;
    } finally {
      if (request === ticket) choices.disabled = false;
    }
  });

  return uid => {
    if (uid === user) return;
    user = uid;
    section.hidden = !uid;
    request++;
    if (uid) load();
  };
}
