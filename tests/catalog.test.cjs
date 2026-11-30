const {test} = require('node:test');
const assert = require('node:assert/strict');
const {discover, loadRemote} = require('../catalog.js');
const folder = path => ({path, type: 'tree', mode: '040000'});
const file = path => ({path, type: 'blob', mode: '100644'});
test('only top-level game folders with real index.html; excludes service dirs', () => {
  const entries = [file('index.html'), folder('Space-Game'), file('Space-Game/index.html'), folder('Моя игра'), file('Моя игра/index.html'), folder('assets'), file('assets/index.html'), folder('.github'), file('.github/index.html'), folder('empty'), folder('nested'), file('nested/other/index.html'), folder('symlink'), {path:'symlink/index.html',type:'blob',mode:'120000'}];
  const result = discover(entries, 'main');
  assert.equal(result.length, 2);
  assert.ok(result.some(p => p.url === './Space-Game/' && p.title === 'Space Game'));
  assert.ok(result.some(p => p.url === './%D0%9C%D0%BE%D1%8F%20%D0%B8%D0%B3%D1%80%D0%B0/'));
});
test('uses default branch and rejects incomplete results', async () => {
  const requests = [];
  const result = await loadRemote(async url => { requests.push(url); return requests.length === 1 ? {default_branch:'release'} : {tree:[folder('Game'),file('Game/index.html')],truncated:false}; });
  assert.match(requests[1], /\/release\?recursive=1$/);
  assert.equal(result[0].url, './Game/');
  await assert.rejects(loadRemote(async url => url.includes('/git/trees/') ? {truncated:true,tree:[]} : {default_branch:'main'}), /Incomplete/);
});
