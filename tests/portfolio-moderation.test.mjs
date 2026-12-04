import assert from 'node:assert/strict';
import test from 'node:test';
import {moderate} from '../moderation/policy.mjs';
import {moderationServer} from '../moderation/server.mjs';
import {clearFailures, recordFailure, remainingDelay} from '../community/login-throttle.js';
import {defaultRepos, publicRepositories, readPortfolio} from '../community/portfolio.js';

function fixture() {
  let state = null, etag = 0;
  return {
    read: async () => ({state, etag}),
    replace: async (old, next) => {
      if (etag !== old) return null;
      state = next;
      return ++etag;
    },
    now: () => 10000,
    classify: async () => 'violation',
  };
}
const input = {id: 'comment-123', body: 'Проверяемый текст'};

test('penalties grow once per distinct incident; active and permanent mutes survive retries', async () => {
  const deps = fixture();
  let time = 10000;
  deps.now = () => time;
  for (const [index, duration] of [20 * 60000, 40 * 60000, 86400000, 0].entries()) {
    const until = duration ? time + duration : 0;
    await assert.rejects(moderate(input, deps), {code: 'muted', until});
    await assert.rejects(moderate(input, deps), {code: 'muted', until});
    assert.equal((await deps.read()).state.strikes, index + 1);
    time += duration + 1;
  }
  time += 31 * 86400000;
  await assert.rejects(moderate(input, deps), {code: 'muted', until: 0});
});

test('every script and mixed language reaches the classifier; uncertain or failed checks never grant publication or a strike', async () => {
  const deps = fixture();
  for (const body of ['Привет!','مرحبا','你好','हैलो','hello こんにちは!']) {
    let seen;
    deps.classify = async text => { seen = text; return 'allow'; };
    await moderate({...input, body}, deps);
    assert.equal(seen, body);
    assert.equal((await deps.read()).state.approved.body, body);
  }
  for (const answer of ['uncertain', 'error']) {
    deps.classify = async () => { if (answer === 'error') throw new Error('Offline'); return answer; };
    await assert.rejects(moderate(input, deps));
    const {state} = await deps.read();
    assert.equal(state.approved, undefined);
    assert.equal(state.strikes, 0);
  }
});

test('parallel submissions cannot double count or restore stale approval', async () => {
  const deps = fixture();
  const results = await Promise.allSettled([moderate(input, deps), moderate(input, deps)]);
  assert.deepEqual(results.map(r => r.reason.code).sort(), ['busy','muted']);
  assert.equal((await deps.read()).state.strikes, 1);
});

test('rejects an abusive archive without attributing its contents to the importer', async () => {
  const deps = fixture();
  await assert.rejects(moderate({...input, archive: true}, deps), {code: 'archive-violation'});
  assert.equal((await deps.read()).state.strikes, 0);
  deps.classify = async () => 'allow';
  await moderate({...input, archive: true}, deps);
  assert.equal((await deps.read()).state.approved.archive, true);
});

test('moderation endpoint checks origin, authentication, input and returns the persisted mute deadline', async t => {
  const deps = fixture();
  const server = moderationServer(async () => 'alice', (_, request) => moderate(request, deps));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const url = 'http://127.0.0.1:' + server.address().port + '/moderate';
  const send = (headers, content = input) => fetch(url, {method: 'POST', headers, body: JSON.stringify(content)});
  assert.equal((await send({})).status, 401);
  assert.equal((await send({Origin: 'https://other.example'})).status, 403);
  assert.equal((await send({Authorization: 'Bearer test'}, {...input, body: '  '})).status, 400);
  const rejected = await send({Authorization: 'Bearer test'});
  assert.equal(rejected.status, 403);
  assert.deepEqual(await rejected.json(), {code: 'muted', until: 1210000});
  const replay = await send({Authorization: 'Bearer test'});
  assert.equal((await replay.json()).until, 1210000);
});

test('login retry delay escalates and resets on success and inactivity', () => {
  clearFailures();
  for (let i = 0; i < 5; i++) recordFailure('auth/invalid-credential', 1000);
  assert.equal(remainingDelay(1000), 30000);
  recordFailure('auth/invalid-credential', 32000);
  assert.equal(remainingDelay(32000), 60000);
  assert.equal(remainingDelay(960000), 0);
  recordFailure('auth/too-many-requests', 970000);
  assert.equal(remainingDelay(970000), 60000);
  clearFailures();
  assert.equal(remainingDelay(970000), 0);
});

test('HTTP service binds the verified identity and exact approved text across Google REST adapters', async t => {
  const server = moderationServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const localFetch = globalThis.fetch;
  const aud = 'git-pages-f84f9', uid = 'sample-user';
  const payload = Buffer.from(JSON.stringify({sub: uid, aud, iss: 'https://securetoken.google.com/' + aud})).toString('base64url');
  const token = 'test.' + payload + '.fixture';
  let state = null, version = 0, verdict = 'allow';
  const etag = () => '"' + version + '"';
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const url = new URL(input);
    switch (url.hostname) {
      case 'identitytoolkit.googleapis.com':
        assert.deepEqual(JSON.parse(options.body), {idToken: token});
        return Response.json({users: [{localId: uid}]});
      case 'metadata.google.internal': return Response.json({access_token: 'model-credential'});
      case 'iamcredentials.googleapis.com': return Response.json({accessToken: 'database-credential'});
      case 'aiplatform.googleapis.com':
        assert.equal(options.headers.Authorization, 'Bearer model-credential');
        assert.equal(JSON.parse(JSON.parse(options.body).contents[0].parts[0].text).comment, 'مرحبا');
        return Response.json({candidates: [{finishReason: 'STOP', content: {parts: [{text: verdict}]}}]});
      case 'git-pages-f84f9-default-rtdb.firebaseio.com':
        assert.equal(options.headers.Authorization, 'Bearer database-credential');
        if (url.pathname === '/community/profiles/' + uid + '/name.json') return Response.json('Тест');
        assert.equal(url.pathname, '/community/moderation/' + uid + '.json');
        if (options.method === 'PUT') {
          assert.equal(options.headers['if-match'], etag());
          state = JSON.parse(options.body); version++;
        }
        return Response.json(state, {headers: {etag: etag()}});
      default: throw new Error('Unexpected service ' + url.hostname);
    }
  });
  const send = id => localFetch('http://127.0.0.1:' + server.address().port + '/moderate', {
    method: 'POST', headers: {Authorization: 'Bearer ' + token}, body: JSON.stringify({id, body: 'مرحبا'}),
  });
  assert.equal((await send('first')).status, 200);
  assert.equal(state.approved.body, 'مرحبا');
  assert.equal(state.approved.id, 'first');
  verdict = 'uncertain';
  assert.equal((await send('second')).status, 422);
  assert.equal(state.approved, undefined);
  assert.equal(state.strikes, 0);
});

test('portfolio distinguishes unconfigured and empty, excludes site and paginates public repositories', async t => {
  assert.deepEqual(readPortfolio(null).repos, defaultRepos);
  assert.deepEqual(readPortfolio({revision: 'a'}).repos, []);
  for (const name of ['..', 'aDlnOcOM.github.io', 'someone/project']) {
    assert.throws(() => readPortfolio({revision: 'a', repos: [{name, description: ''}]}));
  }
  const row = name => ({name, owner: {login: 'aDlnOcOM'}, private: false});
  const pages = [Array.from({length: 100}, (_, i) => row('repo' + i)),
    [row('aDlnOcOM.github.io'), row('another.repo'), {...row('hidden'), private: true}, {...row('wrong'), owner: {login: 'other'}}]];
  t.mock.method(globalThis, 'fetch', async url => ({ok: true, json: async () => pages[Number(new URL(url).searchParams.get('page')) - 1]}));
  const repos = await publicRepositories();
  assert.equal(repos.size, 101);
  assert.ok(repos.has('another.repo'));
});
