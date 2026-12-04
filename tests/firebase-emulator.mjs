// Run via the community emulators:exec command in docs/firebase-community.md.
import test from 'node:test';
import assert from 'node:assert/strict';

const database = 'http://127.0.0.1:9210';
const auth = 'http://127.0.0.1:9211/identitytoolkit.googleapis.com/v1/accounts:';
const namespace = 'demo-community-default-rtdb';
const clock = {'.sv': 'timestamp'};
const run = Date.now().toString(36);
const approve = (user, id, body, expires = Date.now() + 120000) => fetch(database + '/community/moderation/' + user.localId + '.json?ns=' + namespace, {
  method: 'PUT', headers: {Authorization: 'Bearer owner', 'Content-Type': 'application/json'},
  body: JSON.stringify({strikes: 0, approved: {id, body, expires, archive: id.endsWith('-archive')}}),
});

async function authRequest(method, payload) {
  const result = await fetch(auth + method + '?key=demo-key', {
    method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(payload),
  });
  assert.equal(result.status, 200, await result.clone().text());
  return result.json();
}
function dbRequest(method, path, user, value) {
  const url = new URL('/community/' + path + '.json', database);
  url.searchParams.set('ns', namespace);
  if (user) url.searchParams.set('auth', user.idToken);
  return fetch(url, {method, headers: {'Content-Type': 'application/json'}, body: JSON.stringify(value)});
}
async function allowed(response) {
  const actual = await response;
  assert.equal(actual.status, 200, await actual.clone().text());
  return actual.json();
}
async function denied(response) {
  const actual = await response;
  assert.ok([401,403].includes(actual.status), 'Expected denied operation, got HTTP ' + actual.status);
}
async function signup(prefix) {
  const email = prefix + run + '@example.test';
  const password = 'local-test-password';
  const registered = await authRequest('signUp', {email, password, returnSecureToken: true});
  const session = await authRequest('signInWithPassword', {email, password, returnSecureToken: true});
  assert.equal(session.localId, registered.localId);
  return session;
}
const profilePatch = (uid, name) => ({
  ['profiles/' + uid]: {name, createdAt: clock},
  ['names/' + name.toLowerCase()]: uid,
});

test('Firebase Auth and Database enforce the community lifecycle', async () => {
  // Only the localhost emulators are contacted. The owner credential is local to the emulator.
  assert.equal(process.env.FIREBASE_DATABASE_EMULATOR_HOST, '127.0.0.1:9210');
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9211');
  const [alice, bob] = await Promise.all([signup('a'), signup('b')]);
  const name = 'Alice' + run, other = 'Bob' + run;
  // Patch directly at /community.json so both handle reservations see the merged result.
  const profile = (user, value) => fetch(database + '/community.json?ns=' + namespace + '&auth=' + user.idToken, {
    method: 'PATCH', headers: {'Content-Type':'application/json'}, body: JSON.stringify(profilePatch(user.localId, value)),
  });
  await allowed(profile(alice, name));
  await denied(profile(bob, name.toUpperCase()));
  await allowed(profile(bob, other));
  await denied(dbRequest('GET', 'profiles/' + alice.localId, bob));
  await denied(dbRequest('PUT', 'admins/' + bob.localId, bob, true));

  const id = 'post-' + run, post = 'posts/' + id;
  const body = {uid: alice.localId, author: name, body: 'Проверка', createdAt: clock};
  await denied(dbRequest('PUT', post, null, body));
  await denied(dbRequest('PUT', post, alice, body));
  await denied(dbRequest('PUT', 'moderation/' + alice.localId, alice, {strikes: 0}));
  await denied(dbRequest('GET', 'moderation/' + alice.localId, bob));
  await allowed(approve(alice, id, body.body, 1));
  await denied(dbRequest('PUT', post, alice, body));
  await allowed(approve(alice, id, body.body));
  await denied(dbRequest('PUT', post, alice, {...body, body: 'Другой текст'}));
  await allowed(dbRequest('PUT', post, alice, body));
  const published = await allowed(dbRequest('GET', post, null));
  assert.equal(published.author, name);
  await denied(dbRequest('PATCH', post, bob, {body: 'Чужая правка', updatedAt: clock}));
  const edit = {body: 'Правка\nна двух строках', updatedAt: clock};
  await denied(dbRequest('PATCH', post, alice, edit));
  await allowed(approve(alice, id, edit.body));
  await allowed(dbRequest('PATCH', post, alice, edit));
  await denied(dbRequest('PUT', post + '/votes/' + alice.localId, bob, -1));
  await allowed(dbRequest('PUT', post + '/votes/' + bob.localId, bob, 1));
  await allowed(dbRequest('PUT', post + '/votes/' + bob.localId, bob, -1));
  await allowed(dbRequest('DELETE', post + '/votes/' + bob.localId, bob));
  const bookmark = 'saved/' + bob.localId + '/' + id;
  await allowed(dbRequest('PUT', bookmark, bob, published.createdAt));
  await denied(dbRequest('GET', bookmark, alice));
  await denied(dbRequest('PUT', post + '/pinnedAt', bob, clock));
  await allowed(fetch(database + '/community/admins/' + alice.localId + '.json?ns=' + namespace, {
    method: 'PUT', headers: {Authorization: 'Bearer owner', 'Content-Type': 'application/json'}, body: 'true',
  }));
  await allowed(dbRequest('PUT', post + '/pinnedAt', alice, clock));
  await allowed(dbRequest('DELETE', post + '/pinnedAt', alice));
  const portfolio = {revision: crypto.randomUUID(), repos: [{name: 'sample.repo', description: ''}]};
  await denied(dbRequest('PUT', 'portfolio', bob, portfolio));
  await allowed(dbRequest('PUT', 'portfolio', alice, portfolio));
  assert.equal((await allowed(dbRequest('GET', 'portfolio', null))).repos[0].name, 'sample.repo');
  await denied(dbRequest('PUT', 'portfolio', alice, {revision: crypto.randomUUID(), repos: [{name: 'aDlnOcOM.github.io', description: ''}]}));
  await allowed(dbRequest('PUT', 'portfolio', alice, {revision: crypto.randomUUID()}));

  const archive = {sourceId: id, sourceAuthor: name, author: name, body: 'Архив', createdAt: 1000};
  await denied(dbRequest('PUT', post + '-archive', bob, archive));
  await allowed(approve(alice, id + '-archive', archive.body));
  await allowed(dbRequest('PUT', post + '-archive', alice, archive));
  await denied(dbRequest('DELETE', post, bob));
  await allowed(dbRequest('DELETE', post, alice));
  await allowed(dbRequest('DELETE', bookmark, bob));
  assert.equal(await allowed(dbRequest('GET', post, null)), null);
  await authRequest('sendOobCode', {email: alice.email, requestType: 'PASSWORD_RESET'});
});
