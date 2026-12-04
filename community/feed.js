import {errorMessage, exportRows, readArchiveFile, visiblePosts} from './model.js';

const byId = id => document.getElementById(id);
const date = new Intl.DateTimeFormat('ru-RU', {dateStyle: 'medium', timeStyle: 'short'});
function element(tag, text, className) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (className) el.className = className;
  return el;
}
function button(text, handler, action, pressed) {
  const el = element('button', text, 'secondary compact');
  el.type = 'button';
  el.dataset.action = action;
  if (pressed !== undefined) el.setAttribute('aria-pressed', String(pressed));
  el.addEventListener('click', handler);
  return el;
}

export function startFeed(client, notice, fail) {
  const account = document.body.dataset.screen === 'account';
  const feed = byId('feed');
  let posts = [], loaded = false, session = {}, saved = {}, admin = false;
  let privateListeners = [], tab = new URLSearchParams(location.search).get('tab') === 'saved' ? 'saved' : 'own';
  let edit = null, target = location.hash.slice(1);
  const pending = new Set();
  const canWrite = () => Boolean(session.user && session.profile);
  const isSaved = post => saved[post.id] === post.createdAt;

  async function act(key, operation, success) {
    if (pending.has(key)) return false;
    pending.add(key);
    try { await operation(); if (success) notice(success); return true; }
    catch (error) { fail(error); return false; }
    finally { pending.delete(key); }
  }

  function card(post) {
    const article = element('article', undefined, 'card comment-card');
    article.id = 'comment-' + post.id;
    article.tabIndex = -1;
    const meta = element('div', undefined, 'comment-meta');
    const stamp = element('time', date.format(post.createdAt), 'muted');
    stamp.dateTime = new Date(post.createdAt).toISOString();
    meta.append(element('span', post.author.slice(0, 1).toUpperCase(), 'mini-avatar'), element('strong', 'u/' + post.author), stamp);
    if (post.updatedAt) meta.append(element('span', 'изменено', 'muted'));
    if (post.pinnedAt) {
      article.classList.add('is-pinned');
      const star = element('span', '★', 'comment-star');
      star.setAttribute('aria-label', 'Закреплено администратором');
      star.title = 'Закреплено администратором';
      meta.append(star);
    }
    article.append(meta);
    const own = canWrite() && session.user.uid === post.uid;
    if (own && edit?.id === post.id) {
      const form = element('form'), field = element('textarea');
      field.value = edit.body;
      field.rows = 4; field.required = true; field.maxLength = 3000;
      field.setAttribute('aria-label', 'Редактировать комментарий');
      field.dataset.action = 'editor';
      field.addEventListener('input', () => { edit.body = field.value; });
      const submit = element('button', 'Сохранить', 'compact');
      submit.type = 'submit';
      form.append(field, submit, button('Отмена', () => { edit = null; render(); }, 'cancel'));
      form.addEventListener('submit', async event => {
        event.preventDefault();
        if (await act(post.id + '/edit', () => client.editPost(post.id, field.value), 'Комментарий изменён.')) {
          edit = null; render();
        }
      });
      article.append(form);
    } else article.append(element('p', post.body, 'comment-body'));
    const controls = element('div', undefined, 'comment-actions');
    const rating = element('div', undefined, 'comment-rating');
    for (const [value, icon, total, label] of [[1, '↑', post.likes, 'Нравится'], [-1, '↓', post.dislikes, 'Не нравится']]) {
      const vote = button(icon + ' ' + total, () => act(post.id + '/vote', () => client.vote(post.id, value)),
        'vote' + value, post.votes?.[session.user?.uid] === value);
      vote.disabled = !canWrite(); vote.setAttribute('aria-label', label + ' · ' + total);
      rating.append(vote);
    }
    rating.append(element('span', 'Рейтинг ' + post.score, 'comment-score'));
    controls.append(rating);
    if (canWrite()) {
      controls.append(button(isSaved(post) ? 'Из избранного' : 'В избранное',
        () => act(post.id + '/save', () => client.setSaved(post.id, isSaved(post) ? null : post.createdAt)), 'save', isSaved(post)));
      if (admin) controls.append(button(post.pinnedAt ? 'Снять закрепление' : 'Закрепить в ленте',
        () => act(post.id + '/pin', () => client.setPinned(post.id, !post.pinnedAt)), 'pin', Boolean(post.pinnedAt)));
    }
    if (own && edit?.id !== post.id) {
      controls.append(button('Редактировать', () => {
        edit = {id: post.id, body: post.body}; render();
        byId(article.id)?.querySelector('textarea')?.focus();
      }, 'edit'));
      controls.append(button('Удалить', () => {
        if (confirm('Удалить этот комментарий?')) act(post.id + '/delete', () => client.deletePost(post.id), 'Комментарий удалён.');
      }, 'delete'));
    }
    article.append(controls);
    return article;
  }

  function render() {
    let list;
    if (account) {
      byId('account-content').hidden = !canWrite();
      byId('account-guest').hidden = canWrite();
      byId('account-info').textContent = !session.ready ? 'Подключение…' :
        session.user ? 'Выберите имя, чтобы завершить регистрацию.' : 'Войдите, чтобы открыть профиль.';
      byId('account-login').hidden = !session.ready;
      byId('account-login').textContent = session.user ? 'Выбрать имя' : 'Войти';
      if (!canWrite()) { feed.replaceChildren(); return; }
      byId('account-name').textContent = 'u/' + session.profile.name;
      byId('avatar').textContent = session.profile.name.slice(0, 1).toUpperCase();
      byId('joined').textContent = 'Дата регистрации · ' + date.format(session.profile.createdAt);
      byId('admin-label').hidden = !admin;
      const mine = posts.filter(p => p.uid === session.user.uid);
      const favorites = posts.filter(isSaved);
      byId('own-count').textContent = mine.length;
      byId('saved-count').textContent = favorites.length;
      for (const name of ['own', 'saved']) {
        byId(name + '-tab').classList.toggle('secondary', tab !== name);
        byId(name + '-tab').setAttribute('aria-pressed', String(tab === name));
      }
      list = visiblePosts(tab === 'own' ? mine : favorites);
    } else {
      byId('guest-prompt').hidden = Boolean(session.user);
      byId('needs-profile').hidden = !session.ready || !session.user || canWrite();
      byId('comment-form').hidden = !canWrite();
      byId('import-label').hidden = !admin || !canWrite();
      byId('export').disabled = !loaded;
      list = visiblePosts(posts, byId('search').value, byId('sort').value);
      const featured = visiblePosts(posts.filter(p => p.pinnedAt || isSaved(p)));
      const links = featured.map(post => {
        const link = element('a', 'u/' + post.author + ' · ' + post.body.slice(0, 85), 'starred-entry');
        link.href = '#comment-' + post.id;
        return link;
      });
      byId('featured').replaceChildren(...(links.length ? links : [element('p', 'Пока нет закреплённых или избранных комментариев.', 'muted')]));
    }
    byId('count').textContent = loaded ? 'Комментариев: ' + list.length : 'Загрузка ленты…';
    const focus = document.activeElement;
    const previous = feed.contains(focus) && focus.dataset.action && focus.closest('article');
    const selection = focus instanceof HTMLTextAreaElement ? [focus.selectionStart, focus.selectionEnd] : null;
    feed.replaceChildren(...list.map(card));
    if (previous) {
      const restored = byId(previous.id)?.querySelector('[data-action="' + focus.dataset.action + '"]');
      restored?.focus({preventScroll: true});
      if (restored && selection) restored.setSelectionRange(...selection);
    }
    if (loaded && !list.length) feed.append(element('p', account ? 'Здесь пока нет комментариев.' : 'Комментарии не найдены.', 'card muted'));
    if (target && byId(target)) {
      byId(target).scrollIntoView({block: 'start'}); target = '';
    }
  }

  if (account) {
    for (const name of ['own','saved']) byId(name + '-tab').addEventListener('click', () => {
      tab = name; history.replaceState(null, '', name === 'saved' ? '?tab=saved' : location.pathname); render();
    });
  } else {
    const search = byId('search'), sort = byId('sort'), starred = byId('starred');
    const key = 'adlnocom.community.sort';
    try {
      const last = sessionStorage.getItem(key);
      if (['rating','old','new'].includes(last)) sort.value = last;
    } catch {}
    search.addEventListener('input', render);
    sort.addEventListener('change', () => { try { sessionStorage.setItem(key, sort.value); } catch {} render(); });
    starred.addEventListener('click', event => {
      const link = event.target.closest('.starred-entry');
      if (!link) return;
      event.preventDefault(); starred.open = false; search.value = ''; render();
      const article = byId(link.hash.slice(1));
      if (article) {
        history.replaceState(null, '', link.hash);
        article.focus({preventScroll: true}); article.scrollIntoView({block: 'start'});
      }
    });
    document.addEventListener('click', event => { if (!starred.contains(event.target)) starred.open = false; });
    starred.addEventListener('keydown', event => {
      if (event.key === 'Escape') { starred.open = false; starred.querySelector('summary').focus(); }
    });
    byId('comment-form').addEventListener('submit', async event => {
      event.preventDefault();
      if (!canWrite()) return;
      const form = event.currentTarget, field = form.elements.body, submitted = field.value;
      const submit = form.querySelector('button');
      submit.disabled = true;
      if (await act('create', () => client.createPost(session.profile.name, submitted), 'Комментарий опубликован.') && field.value === submitted) form.reset();
      submit.disabled = false;
    });
    byId('export').addEventListener('click', () => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(exportRows(posts), null, 2)], {type: 'application/json'}));
      const link = element('a'); link.href = url; link.download = 'comments.json'; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    byId('import').addEventListener('change', async event => {
      const field = event.currentTarget, file = field.files[0];
      if (!file || !admin) return;
      field.disabled = true;
      const status = byId('import-status');
      status.classList.remove('error');
      status.textContent = 'Проверяем и импортируем файл…';
      try {
        const rows = await readArchiveFile(file);
        const count = await client.importPosts(rows);
        status.textContent = 'Добавлено: ' + count + '. Пропущено: ' + (rows.length - count) + '.';
      } catch (error) {
        status.classList.add('error');
        status.textContent = errorMessage(error);
      }
      finally { field.value = ''; field.disabled = false; }
    });
  }

  client.observePosts(value => { posts = value; loaded = true; render(); }, error => {
    byId('count').textContent = 'Не удалось загрузить ленту.'; fail(error);
  });
  client.observeIdentity(value => {
    if (value.user?.uid !== session.user?.uid) {
      for (const stop of privateListeners) stop();
      privateListeners = []; admin = false; saved = {}; edit = null;
      byId('comment-form')?.reset();
      if (value.user) {
        const uid = value.user.uid;
        privateListeners.push(client.observeAdmin(uid, val => { if (session.user?.uid === uid) { admin = val; render(); } }, fail));
        privateListeners.push(client.observeSaved(uid, val => { if (session.user?.uid === uid) { saved = val; render(); } }, fail));
      }
    }
    session = value; render();
  }, fail);
}
