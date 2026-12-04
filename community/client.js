import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  sendPasswordResetEmail, signOut, connectAuthEmulator, initializeRecaptchaConfig,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {
  getDatabase, ref, get, set, update, push, onValue, runTransaction, serverTimestamp, connectDatabaseEmulator,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js';
import {firebaseConfig} from './config.js';
import {commentBody, username, importRows, postsFromSnapshot, readProfile} from './model.js';

const localTest = ['127.0.0.1','localhost'].includes(location.hostname) && location.port === '9212';
const config = localTest ? {projectId: 'demo-community', databaseURL: 'https://demo-community-default-rtdb.firebaseio.com', apiKey: 'demo-key', appId: '1:123:web:demo'} : firebaseConfig;
const app = initializeApp(config, 'adlnocom-community');
const auth = getAuth(app);
const db = getDatabase(app);
if (localTest) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9211', {disableWarnings: true});
  connectDatabaseEmulator(db, '127.0.0.1', 9210);
}
const path = (suffix = '') => ref(db, suffix ? 'community/' + suffix : 'community');
export const logIn = (email, password) => signInWithEmailAndPassword(auth, email, password);
export const register = (email, password) => createUserWithEmailAndPassword(auth, email, password);
export const resetPassword = email => sendPasswordResetEmail(auth, email);
export const logOut = () => signOut(auth);
export const warmAuthProtection = () => localTest ? Promise.resolve() : initializeRecaptchaConfig(auth);

export function observeIdentity(changed, failed) {
  let stopProfile = () => {};
  const stopAuth = onAuthStateChanged(auth, user => {
    stopProfile();
    changed({user, profile: null, ready: !user});
    if (!user) return;
    stopProfile = onValue(path('profiles/' + user.uid), snap => {
      if (auth.currentUser?.uid !== user.uid) return;
      let profile;
      try { profile = readProfile(snap.val()); }
      catch (error) {
        changed({user, profile: null, ready: false});
        failed(error);
        return;
      }
      changed({user, profile, ready: true});
    }, failed);
  }, failed);
  return () => { stopAuth(); stopProfile(); };
}

export async function createProfile(value) {
  const name = username(value);
  const uid = auth.currentUser.uid;
  const key = name.toLowerCase();
  try {
    await update(path(), {
      ['profiles/' + uid]: {name, createdAt: serverTimestamp()},
      ['names/' + key]: uid,
    });
  } catch (error) {
    const existing = (await get(path('profiles/' + uid))).val();
    if (existing?.name === name) return;
    if ((await get(path('names/' + key))).exists()) {
      throw Object.assign(new Error('Это имя уже занято. Выберите другое.'), {code: 'community/name-taken'});
    }
    throw error;
  }
}

export const observePosts = (changed, failed) => onValue(path('posts'), snap => changed(postsFromSnapshot(snap.val())), failed);
export const observeAdmin = (uid, changed, failed) => onValue(path('admins/' + uid), snap => changed(snap.val() === true), failed);
export const observeSaved = (uid, changed, failed) => onValue(path('saved/' + uid), snap => changed(snap.val() || {}), failed);
export const observePortfolio = (changed, failed) => onValue(path('portfolio'), snap => changed(snap.val()), failed);
export async function savePortfolio(previousRevision, repos) {
  const revision = crypto.randomUUID();
  const config = repos.length ? {revision, repos} : {revision};
  let stop;
  try {
    // Retain the current snapshot in the SDK cache while starting the transaction.
    await new Promise((resolve, reject) => { stop = observePortfolio(resolve, reject); });
    const result = await runTransaction(path('portfolio'), current =>
      (current?.revision ?? null) === previousRevision ? config : undefined, {applyLocally: false});
    if (!result.committed) throw new Error('Другой администратор изменил портфолио. Обновите список перед сохранением.');
    return revision;
  } finally { stop?.(); }
}
export const getPortfolio = async () => (await get(path('portfolio'))).val();

export const observeMute = (uid, changed, failed) => onValue(path('moderation/' + uid), snap => {
  const state = snap.val();
  changed({permanent: state?.strikes >= 4, until: state?.until || 0});
}, failed);

async function approveText(id, body, archive = false) {
  const user = auth.currentUser;
  if (!user) throw new Error('Войдите, чтобы отправить комментарий.');
  const endpoint = localTest ? 'http://127.0.0.1:9213/moderate' : 'https://community-moderation-282635107826.europe-west1.run.app/moderate';
  let response;
  try {
    response = await fetch(endpoint, {method: 'POST', headers: {Authorization: 'Bearer ' + await user.getIdToken(), 'Content-Type': 'application/json'},
      signal: AbortSignal.timeout(55000), body: JSON.stringify({id, body, archive})});
  } catch { throw new Error('Проверка текста недоступна. Попробуйте отправить комментарий позже.'); }
  const verdict = await response.json().catch(() => ({}));
  if (!response.ok || verdict.ok !== true) {
    if (verdict.code === 'muted') throw new Error(verdict.until ? 'Мут до ' + new Date(verdict.until).toLocaleString('ru-RU') + '.' : 'На аккаунте бессрочный мут.');
    if (verdict.code === 'uncertain') throw new Error('Не удалось однозначно оценить текст. Уточните формулировку. Нарушение не засчитано.');
    if (verdict.code === 'archive-violation') throw new Error('Архив содержит запрещённый текст. Эта запись не опубликована.');
    if (verdict.code === 'rate') throw Object.assign(new Error('Лимит проверок. Повторите после ' + new Date(verdict.until).toLocaleTimeString('ru-RU') + '.'), {retryAt: verdict.until});
    if (verdict.code === 'busy' || verdict.code === 'retry') throw new Error('Дождитесь завершения предыдущей проверки и повторите отправку.');
    throw new Error('Не удалось проверить текст. Попробуйте позже.');
  }
  if (user !== auth.currentUser) throw new Error('Аккаунт изменился. Повторите отправку.');
  return user.uid;
}
export async function createPost(author, value) {
  const entry = push(path('posts')), body = commentBody(value);
  const uid = await approveText(entry.key, body);
  return set(entry, {uid, author, body, createdAt: serverTimestamp()});
}
export async function editPost(id, value) {
  const body = commentBody(value);
  await approveText(id, body);
  return update(path('posts/' + id), {body, updatedAt: serverTimestamp()});
}
export const deletePost = id => set(path('posts/' + id), null);
export const setPinned = (id, pinned) => set(path('posts/' + id + '/pinnedAt'), pinned ? serverTimestamp() : null);
export const setSaved = (id, createdAt) => set(path('saved/' + auth.currentUser.uid + '/' + id), createdAt);
export const vote = (id, value) => runTransaction(path('posts/' + id + '/votes/' + auth.currentUser.uid),
  current => current === value ? null : value, {applyLocally: false});

export async function importPosts(rows) {
  const importingUid = auth.currentUser?.uid;
  const parsed = importRows(rows);
  const current = postsFromSnapshot((await get(path('posts'))).val());
  const known = new Set(current.map(post => post.sourceId ?? post.id));
  let count = 0;
  for (const row of parsed) {
    if (known.has(row.sourceId)) continue;
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(row.sourceId));
    const id = 'archive-' + Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    for (;;) {
      if (auth.currentUser?.uid !== importingUid) throw new Error('Импорт прерван при смене аккаунта.');
      try { await approveText(id, row.body, true); break; }
      catch (error) {
        if (!Number.isFinite(error.retryAt)) throw error;
        await new Promise(resolve => setTimeout(resolve, Math.min(60000, Math.max(1000, error.retryAt - Date.now() + 200))));
      }
    }
    const result = await runTransaction(path('posts/' + id), existing => existing ? undefined : row, {applyLocally: false});
    if (result.committed) count++;
  }
  return count;
}
