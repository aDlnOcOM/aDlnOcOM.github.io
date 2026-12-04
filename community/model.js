const validName = /^[A-Za-zА-Яа-яЁё0-9_-]{3,24}$/u;

export function username(value) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!validName.test(name)) {
    throw new Error('Имя должно содержать 3–24 символа: русские или латинские буквы, цифры, дефис или подчёркивание.');
  }
  return name;
}

export function authErrors(mode, values) {
  const errors = {};
  if (mode !== 'profile') {
    const email = typeof values.email === 'string' ? values.email.trim() : '';
    const emailFormat = /^[a-z\d.!#$%&'*+/=?^_\x60{|}~-]+@[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?(?:\.[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?)*$/i;
    if (!email) errors.email = 'Введите email.';
    else if (email.length > 254 || !emailFormat.test(email)) errors.email = 'Проверьте адрес. Пример: name@example.com.';
  }
  if (mode === 'register' || mode === 'profile') {
    try { username(values.username); }
    catch { errors.username = 'Проверьте длину имени и допустимые символы.'; }
  }
  if (mode === 'register' || mode === 'login') {
    if (typeof values.password !== 'string' || !values.password) errors.password = 'Введите пароль.';
    else if (mode === 'register' && (values.password.length < 8 || values.password.length > 128)) {
      errors.password = 'Для регистрации нужен пароль длиной от 8 до 128 символов.';
    }
  }
  if (mode === 'register') {
    if (!values.confirm) errors.confirm = 'Повторите пароль.';
    else if (values.confirm !== values.password) errors.confirm = 'Пароли не совпадают.';
  }
  return errors;
}

export function readProfile(value) {
  if (value === null) return null;
  if (!value || typeof value !== 'object' || Array.isArray(value)
      || typeof value.name !== 'string' || !validName.test(value.name)
      || !Number.isSafeInteger(value.createdAt) || value.createdAt <= 0 || Number.isNaN(new Date(value.createdAt).getTime())) {
    throw new Error('Данные профиля в базе повреждены. Обратитесь к администратору сайта.');
  }
  return {name: value.name, createdAt: value.createdAt};
}

export function commentBody(value) {
  const text = value.trim();
  if (!text || text.length > 3000) throw new Error('Введите от 1 до 3000 символов.');
  return text;
}

export function visiblePosts(posts, query = '', sort = 'new') {
  const needle = query.trim().toLowerCase();
  return posts.filter(post => (post.author + ' ' + post.body).toLowerCase().includes(needle))
    .sort((a, b) => (b.pinnedAt || 0) - (a.pinnedAt || 0)
      || (sort === 'rating' ? b.score - a.score : 0)
      || (sort === 'old' ? a.createdAt - b.createdAt : b.createdAt - a.createdAt)
      || a.id.localeCompare(b.id));
}

export function postsFromSnapshot(value) {
  return Object.entries(value || {}).map(([id, post]) => {
    const votes = Object.values(post.votes || {});
    const likes = votes.filter(v => v === 1).length;
    return {...post, id, likes, dislikes: votes.length - likes, score: 2 * likes - votes.length};
  });
}

export function exportRows(posts) {
  return posts.map(post => ({
    id: post.sourceId ?? post.id, authorId: post.sourceAuthor ?? post.uid,
    author: post.author, body: post.body, createdAt: new Date(post.createdAt).toISOString(),
    updatedAt: post.updatedAt ? new Date(post.updatedAt).toISOString() : null,
  }));
}

const archiveFields = ['id', 'authorId', 'author', 'body', 'createdAt', 'updatedAt'];
const archiveDate = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d))?$/i;

function dateFromArchive(value) {
  const match = typeof value === 'string' && archiveDate.exec(value);
  if (!match) return NaN;
  const lastDay = new Date(Date.UTC(Number(match[1]), Number(match[2]), 0)).getUTCDate();
  return Number(match[3]) <= lastDay ? Date.parse(value) : NaN;
}

export async function readArchiveFile(file) {
  if (file.size > 5 * 1024 * 1024) throw new Error('Максимальный размер файла — 5 МБ.');
  const text = (await file.text()).replace(/^\uFEFF/, '');
  if (!text.trim()) throw new Error('Файл пуст. Выберите JSON с комментариями.');
  try { return JSON.parse(text); }
  catch { throw new Error('Ошибка синтаксиса JSON. Проверьте кавычки, запятые и скобки.'); }
}

export function importRows(rows) {
  if (!Array.isArray(rows) || rows.length > 10000) throw new Error('Ожидается массив до 10 000 комментариев.');
  const seen = new Map();
  const now = Date.now();
  return rows.map((row, index) => {
    const prefix = 'Запись ' + (index + 1);
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error(prefix + ' должна быть объектом.');
    const unexpected = Object.keys(row).find(key => !archiveFields.includes(key));
    if (unexpected !== undefined) throw new Error(prefix + ' содержит неизвестное поле «' + unexpected.slice(0, 60) + '».');
    for (const [key, limit] of [['id', 128], ['authorId', 128], ['author', 100], ['body', 3000]]) {
      const value = row[key];
      if (typeof value !== 'string' || !value.trim() || value.length > limit) {
        throw new Error(prefix + ', поле «' + key + '» должно содержать от 1 до ' + limit + ' символов.');
      }
    }
    if (seen.has(row.id)) throw new Error(prefix + ', поле «id» совпадает с записью ' + seen.get(row.id) + '.');
    seen.set(row.id, index + 1);
    const createdAt = dateFromArchive(row.createdAt);
    const updatedAt = row.updatedAt == null ? null : dateFromArchive(row.updatedAt);
    if (!Number.isFinite(createdAt) || createdAt <= 0 || createdAt > now) {
      throw new Error(prefix + ', поле «createdAt» должно содержать прошедшую дату ISO, например 2025-01-20T14:30:00Z.');
    }
    if (updatedAt !== null && (!Number.isFinite(updatedAt) || updatedAt < createdAt || updatedAt > now)) {
      throw new Error(prefix + ', поле «updatedAt» должно содержать дату ISO между созданием записи и текущим временем.');
    }
    return {sourceId: row.id, sourceAuthor: row.authorId, author: row.author.trim(),
      body: row.body.trim(), createdAt, ...(updatedAt === null ? {} : {updatedAt})};
  });
}

export function errorMessage(error) {
  const code = String(error?.code || '').toLowerCase();
  if (code.includes('permission')) return 'Firebase отклонил запрос. Проверьте права аккаунта и опубликованные правила базы.';
  if (code.includes('network') || code.includes('unavailable') || error instanceof TypeError) return 'Не удалось подключиться к Firebase. Проверьте интернет и обновите страницу.';
  const messages = {
    'auth/email-already-in-use': 'Не удалось создать аккаунт с этими данными. Попробуйте войти или восстановить пароль.',
    'auth/invalid-credential': 'Проверьте email и пароль.',
    'auth/wrong-password': 'Проверьте email и пароль.',
    'auth/user-not-found': 'Проверьте email и пароль.',
    'auth/invalid-email': 'Введите корректный email.',
    'auth/weak-password': 'Выберите более длинный пароль.',
    'auth/password-does-not-meet-requirements': 'Пароль не соответствует требованиям проекта Firebase.',
    'auth/operation-not-allowed': 'В Firebase Authentication должен быть включён вход Email/Password.',
    'auth/too-many-requests': 'Слишком много запросов. Попробуйте позже.',
    'auth/unauthorized-domain': 'Добавьте домен сайта в Authorized domains проекта Firebase.',
  };
  return messages[code] || (code ? 'Ошибка Firebase (' + code + ').' : error.message);
}
