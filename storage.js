'use strict';
// Local prototype. The browser owner controls all data; this is not server authorization.
window.SiteStore = (() => {
  const key = 'adlnocom.community.v1';
  const sessionKey = 'adlnocom.session.v1';
  const empty = () => ({version: 1, users: [], comments: [], pins: {}});
  const read = () => {
    const raw = localStorage.getItem(key);
    if (!raw) return empty();
    const data = JSON.parse(raw);
    if (data.version !== 1 || !Array.isArray(data.users) || !Array.isArray(data.comments) || !data.pins) throw new Error('Некорректное локальное хранилище.');
    return data;
  };
  const write = data => { localStorage.setItem(key, JSON.stringify(data)); window.dispatchEvent(new Event('communitychange')); };
  const mutate = operation => {
    const run = () => { const data = read(); const result = operation(data); write(data); return result; };
    return navigator.locks ? navigator.locks.request(key, run) : Promise.resolve().then(run);
  };
  const current = (data = read()) => data.users.find(user => user.id === localStorage.getItem(sessionKey)) || null;
  const requireUser = (data, expected) => { const user = current(data); if (!user || (expected && user.id !== expected)) throw new Error('Войдите в нужный аккаунт.'); return user; };
  const loginSession = id => { localStorage.setItem(sessionKey, id); window.dispatchEvent(new Event('communitychange')); };
  const logout = () => { localStorage.removeItem(sessionKey); window.dispatchEvent(new Event('communitychange')); };
  const id = () => crypto.randomUUID();
  const hex = array => Array.from(array, n => n.toString(16).padStart(2, '0')).join('');
  const unhex = value => Uint8Array.from(value.match(/.{2}/g), n => parseInt(n, 16));
  async function hash(password, salt) {
    if (!crypto.subtle) throw new Error('Откройте сайт через HTTPS или localhost.');
    const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    return hex(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2', salt:unhex(salt), iterations:600000, hash:'SHA-256'}, material, 256)));
  }
  async function register(name, password) {
    name = name.trim();
    if (!/^[\p{L}\p{N}_-]{3,24}$/u.test(name)) throw new Error('Имя: 3–24 буквы, цифры, _ или -.');
    if (password.length < 8 || password.length > 128) throw new Error('Пароль: от 8 до 128 символов.');
    const normalized = name.toLowerCase();
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    const digest = await hash(password, salt);
    const user = await mutate(data => {
      if (data.users.some(u => u.normalized === normalized)) throw new Error('Такое имя уже занято.');
      const user = {id:id(), name, normalized, salt, digest, createdAt:new Date().toISOString()};
      data.users.push(user); return user;
    });
    loginSession(user.id); return user;
  }
  async function login(name, password) {
    const user = read().users.find(u => u.normalized === name.trim().toLowerCase());
    if (!user || password.length > 128 || await hash(password, user.salt) !== user.digest) throw new Error('Неверное имя или пароль.');
    loginSession(user.id); return user;
  }
  const clean = text => { if (typeof text !== 'string' || !text.trim() || text.trim().length > 3000) throw new Error('Комментарий должен содержать 1–3000 символов.'); return text.trim(); };
  const create = (body, expected) => mutate(data => {
    const user = requireUser(data, expected); const now = new Date().toISOString();
    const comment = {id:id(), authorId:user.id, author:user.name, body:clean(body), createdAt:now, updatedAt:null};
    data.comments.push(comment); return comment;
  });
  const owned = (data, commentId, expected) => {
    const user = requireUser(data, expected); const comment = data.comments.find(c => c.id === commentId);
    if (!comment || comment.authorId !== user.id) throw new Error('Можно изменять только свои комментарии.'); return comment;
  };
  const edit = (commentId, body, expected) => mutate(data => { const c = owned(data, commentId, expected); c.body = clean(body); c.updatedAt = new Date().toISOString(); });
  const remove = (commentId, expected) => mutate(data => { owned(data, commentId, expected); data.comments = data.comments.filter(c => c.id !== commentId); Object.keys(data.pins).forEach(userId => { data.pins[userId] = data.pins[userId].filter(c => c !== commentId); }); });
  const pin = (commentId, expected) => mutate(data => {
    const user = requireUser(data, expected); if (!data.comments.some(c => c.id === commentId)) throw new Error('Комментарий больше не существует.');
    const pins = new Set(data.pins[user.id] || []); if (pins.has(commentId)) pins.delete(commentId); else pins.add(commentId); data.pins[user.id] = [...pins];
  });
  const validDate = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
  const normalizeComment = c => {
    if (!c || typeof c.id !== 'string' || !c.id || c.id.length > 128 || typeof c.authorId !== 'string' || !c.authorId || c.authorId.length > 128 || typeof c.author !== 'string' || !c.author.trim() || c.author.length > 100 || !validDate(c.createdAt) || (c.updatedAt != null && !validDate(c.updatedAt))) throw new Error('Некорректная структура комментария.');
    return {id:c.id, authorId:c.authorId, author:c.author, body:clean(c.body), createdAt:new Date(c.createdAt).toISOString(), updatedAt:c.updatedAt == null ? null : new Date(c.updatedAt).toISOString()};
  };
  const validateList = list => { if (!Array.isArray(list) || list.length > 10000) throw new Error('Нужен JSON-массив (до 10 000 комментариев).'); const comments = list.map(normalizeComment); if (new Set(comments.map(c=>c.id)).size !== comments.length) throw new Error('Повторяющиеся ID в JSON.'); return comments; };
  async function initialize() {
    if (localStorage.getItem(key) !== null) { read(); return; }
    const response = await fetch('data/comments.json', {cache:'no-cache'});
    if (!response.ok) throw new Error('Не удалось загрузить исходный JSON комментариев.');
    const comments = validateList(await response.json());
    const run = () => { if (localStorage.getItem(key) === null) write({...empty(), comments}); };
    if (navigator.locks) await navigator.locks.request(key, run); else run();
  }
  // Import merges only new IDs. Existing rows are never silently overwritten.
  const importComments = async (list, expected) => {
    const incoming = validateList(list);
    return mutate(data => {
      requireUser(data, expected);
      const known = new Set(data.comments.map(c=>c.id)); let added = 0;
      for (const c of incoming) {
        if (known.has(c.id)) continue;
        const author = data.users.find(u=>u.id===c.authorId);
        if (author) c.author = author.name;
        data.comments.push(c); known.add(c.id); added++;
      }
      return {added, skipped:incoming.length-added};
    });
  };
  return {read, current, initialize, register, login, logout, create, edit, remove, pin, importComments};
})();
