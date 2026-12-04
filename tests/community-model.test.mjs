import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {username, authErrors, readProfile, commentBody, visiblePosts, postsFromSnapshot, readArchiveFile, importRows, exportRows} from '../community/model.js';
import {firebaseConfig} from '../community/config.js';

test('Community pages point to static entry points and a separate project', () => {
  const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  for (const name of ['index','login','account','comments']) {
    const html = read(name + '.html');
    assert.doesNotMatch(html, /\.php\b|src="storage\.js"/i);
    assert.match(html, /href="comments\.html"/);
    assert.match(html, /href="account\.html"/);
    assert.match(html, /src="header\.js"/);
  }
  assert.equal(new URL(firebaseConfig.databaseURL).hostname, firebaseConfig.projectId + '-default-rtdb.firebaseio.com');
  assert.notEqual(firebaseConfig.projectId, JSON.parse(read('.firebaserc')).projects.default);
  assert.equal(JSON.parse(read('community/firebase.json')).database.rules, 'database.rules.json');
});

test('Display names and comments accept trimmed input and reject invalid length or format', () => {
  assert.equal(username('  Алёна-01 '), 'Алёна-01');
  for (const input of ['a','а/я','a.b',' '.repeat(4),'а'.repeat(25)]) assert.throws(() => username(input));
  assert.equal(commentBody(' текст\nна двух строках '), 'текст\nна двух строках');
  for (const body of ['\n\t','а'.repeat(3001)]) assert.throws(() => commentBody(body));
});

test('Static links to external sites and discussions open in a separate tab', () => {
  for (const file of ['index','login','account','comments']) {
    const html = readFileSync(new URL('../' + file + '.html', import.meta.url), 'utf8');
    for (const [tag, href] of html.matchAll(/<a\b[^>]*?\bhref="([^"]+)"[^>]*>/gi)) {
      if (/^(?:https?:\/\/|\/\/|comments\.html(?:$|[?#]))/i.test(href)) {
        assert.match(tag, /target="_blank"/, file + ': ' + href);
        assert.match(tag, /rel="[^"]*\bnoopener\b/, file + ': ' + href);
      } else {
        assert.doesNotMatch(tag, /target="_blank"/, file + ': ' + href);
      }
    }
  }
});

test('Pinned posts lead all local sorts and ratings use the difference of votes', () => {
  const posts = postsFromSnapshot({
    p: {author: 'Автор', body: 'Первый', createdAt: 1, pinnedAt: 10},
    r: {author: 'Второй', body: 'текст', createdAt: 2, votes: {a: 1, b: 1, c: -1}},
    n: {author: 'Третий', body: 'ТЕКСТ', createdAt: 3},
  });
  assert.deepEqual(visiblePosts(posts, '', 'rating').map(p => p.id), ['p','r','n']);
  assert.deepEqual(visiblePosts(posts, 'Текст', 'new').map(p => p.id), ['n','r']);
  assert.deepEqual(visiblePosts(posts, '', 'old').map(p => p.id), ['p','r','n']);
  assert.deepEqual([posts[1].likes, posts[1].dislikes, posts[1].score], [2,1,1]);
});

test('JSON round trip preserves attribution without assigning ownership or exporting votes', () => {
  const posts = [{id: 'old', uid: 'writer', author: 'Имя', body: 'слово', createdAt: 1000, votes: {a: -1}, pinnedAt: 1100}];
  const exported = exportRows(posts);
  const imported = importRows(exported);
  assert.equal(imported[0].uid, undefined);
  assert.equal(imported[0].sourceAuthor, 'writer');
  assert.equal(imported[0].sourceId, 'old');
  assert.equal(exported[0].votes, undefined);
  assert.deepEqual(exportRows([{...imported[0], id: 'archive-id'}]), exported);
  assert.throws(() => importRows([...exported, ...exported]));
  assert.throws(() => importRows([{...exported[0], updatedAt: '1970-01-01T00:00:00Z'}]));
});

test('Registration validates all visible fields and leaves password whitespace significant', () => {
  const valid = {email: '  me+test@example.ru ', username: ' Алёна-01 ', password: ' pass123', confirm: ' pass123'};
  assert.deepEqual(authErrors('register', valid), {});
  assert.deepEqual(Object.keys(authErrors('register', {})), ['email','username','password','confirm']);
  assert.deepEqual(Object.keys(authErrors('register', {...valid, email:'me@@example.ru', password: 'short'})), ['email','password','confirm']);
  assert.ok(authErrors('register', {...valid, confirm: valid.confirm.trim()}).confirm);
  assert.ok(authErrors('register', {...valid, password:'x'.repeat(129)}).password);
});

test('Login, reset and profile completion validate only fields needed for the selected operation', () => {
  assert.deepEqual(authErrors('login', {email:'old@example.ru', password:'short'}), {});
  assert.deepEqual(authErrors('reset', {email:'me@example.ru'}), {});
  assert.deepEqual(authErrors('profile', {username:'Мария'}), {});
  assert.deepEqual(Object.keys(authErrors('reset', {email:['me@example.ru']})), ['email']);
  assert.deepEqual(Object.keys(authErrors('profile', {username:42})), ['username']);
});

test('Profile JSON distinguishes a missing profile from a malformed record', () => {
  assert.equal(readProfile(null), null);
  const profile = {name:'Алёна', createdAt:1234};
  assert.deepEqual(readProfile({...profile, role:'admin'}), profile);
  for (const value of [undefined, [], 1, 'x', {}, {...profile, name:' x '}, {...profile, createdAt:'1234'},
    {...profile, createdAt:0}, {...profile, createdAt:Number.MAX_SAFE_INTEGER}]) assert.throws(() => readProfile(value), /профиля/);
});

test('Import reads UTF-8 JSON with a BOM and rejects empty, malformed or oversized files', async () => {
  const file = text => ({size:Buffer.byteLength(text), text:async () => text});
  assert.deepEqual(await readArchiveFile(file('\uFEFF [] ')), []);
  await assert.rejects(readArchiveFile(file(' \r\n')), /пуст/);
  await assert.rejects(readArchiveFile(file('[}')), /синтаксиса/);
  await assert.rejects(readArchiveFile({size:5*1024*1024+1}), /5 МБ/);
});

test('Archive schema identifies the offending row and field before importing', () => {
  const row = {id:'one', authorId:'user', author:'Автор', body:'Текст', createdAt:'2024-02-29T08:15:00+03:00'};
  assert.equal(importRows([row])[0].createdAt, Date.UTC(2024,1,29,5,15));
  assert.throws(() => importRows({}), /массив/);
  assert.throws(() => importRows(Array(10001)), /10 000/);
  assert.throws(() => importRows([row, []]), /Запись 2/);
  assert.throws(() => importRows([row, row]), /Запись 2.*id.*1/);
  for (const [field, value] of [['createdAt','2025-02-29'], ['createdAt','04/05/2024'], ['createdAt','2099-01-01'],
    ['updatedAt',123], ['updatedAt','2020-01-01'], ['body',' \n '], ['authorId',{}], ['author','x'.repeat(101)], ['role','admin']]) {
    assert.throws(() => importRows([row, {...row, id:'two', [field]:value}]), new RegExp('Запись 2.*' + field));
  }
});
