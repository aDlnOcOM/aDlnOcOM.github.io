import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  sendPasswordResetEmail, signOut, connectAuthEmulator,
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

export function createPost(author, value) {
  return set(push(path('posts')), {uid: auth.currentUser.uid, author, body: commentBody(value), createdAt: serverTimestamp()});
}
export const editPost = (id, body) => update(path('posts/' + id), {body: commentBody(body), updatedAt: serverTimestamp()});
export const deletePost = id => set(path('posts/' + id), null);
export const setPinned = (id, pinned) => set(path('posts/' + id + '/pinnedAt'), pinned ? serverTimestamp() : null);
export const setSaved = (id, createdAt) => set(path('saved/' + auth.currentUser.uid + '/' + id), createdAt);
export const vote = (id, value) => runTransaction(path('posts/' + id + '/votes/' + auth.currentUser.uid),
  current => current === value ? null : value, {applyLocally: false});

export async function importPosts(rows) {
  const parsed = importRows(rows);
  const current = postsFromSnapshot((await get(path('posts'))).val());
  const known = new Set(current.map(post => post.sourceId ?? post.id));
  let count = 0;
  for (const row of parsed) {
    if (known.has(row.sourceId)) continue;
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(row.sourceId));
    const id = 'archive-' + Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    const result = await runTransaction(path('posts/' + id), existing => existing ? undefined : row, {applyLocally: false});
    if (result.committed) count++;
  }
  return count;
}
