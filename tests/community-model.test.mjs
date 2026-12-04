import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {username, commentBody, visiblePosts, postsFromSnapshot, importRows, exportRows} from '../community/model.js';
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
