export function username(value) {
  const name = value.trim();
  if (!/^[A-Za-zА-Яа-яЁё0-9_-]{3,24}$/u.test(name)) {
    throw new Error('Имя должно содержать 3–24 символа: русские или латинские буквы, цифры, дефис или подчёркивание.');
  }
  return name;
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

export function importRows(rows) {
  if (!Array.isArray(rows) || rows.length > 10000) throw new Error('Ожидается массив до 10 000 комментариев.');
  const seen = new Set();
  return rows.map(row => {
    if (!row || !['id','authorId','author','body','createdAt'].every(k => typeof row[k] === 'string')
        || !row.id || row.id.length > 128 || !row.authorId || row.authorId.length > 128
        || !row.author.trim() || row.author.length > 100 || seen.has(row.id)) {
      throw new Error('Проверьте поля комментариев и уникальность идентификаторов в файле.');
    }
    seen.add(row.id);
    const createdAt = Date.parse(row.createdAt);
    const updatedAt = row.updatedAt == null ? null : Date.parse(row.updatedAt);
    if (!Number.isFinite(createdAt) || createdAt <= 0 || createdAt > Date.now()
        || (updatedAt !== null && (!Number.isFinite(updatedAt) || updatedAt < createdAt || updatedAt > Date.now()))) {
      throw new Error('Проверьте даты комментариев.');
    }
    return {sourceId: row.id, sourceAuthor: row.authorId, author: row.author.trim(),
      body: commentBody(row.body), createdAt, ...(updatedAt === null ? {} : {updatedAt})};
  });
}

export function errorMessage(error) {
  const code = String(error?.code || '').toLowerCase();
  if (code.includes('permission')) return 'Firebase отклонил запрос. Проверьте права аккаунта и опубликованные правила базы.';
  if (code.includes('network') || code.includes('unavailable') || error instanceof TypeError) return 'Не удалось подключиться к Firebase. Проверьте интернет и обновите страницу.';
  const messages = {
    'auth/email-already-in-use': 'Этот email уже зарегистрирован. Войдите или восстановите пароль.',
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
