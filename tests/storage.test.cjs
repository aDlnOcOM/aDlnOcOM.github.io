const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const {webcrypto} = require('node:crypto');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname,'../storage.js'),'utf8');
function setup(seed=[]) {
  const map = new Map(); const window = new EventTarget();
  const localStorage = {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  vm.runInNewContext(source,{window,localStorage,navigator:{},crypto:webcrypto,TextEncoder,Uint8Array,Event,fetch:async()=>({ok:true,json:async()=>seed})});
  return {store:window.SiteStore,map};
}
test('registration, duplicate names, password validation, login and logout',async()=>{
  const {store,map}=setup(); await store.initialize(); const alice=await store.register('Alice','longpassword');
  assert.equal(store.current().id,alice.id); assert.ok(![...map.values()].join('').includes('longpassword'));
  await assert.rejects(store.register('ALICE','longpassword'),/занято/); store.logout(); assert.equal(store.current(),null);
  await assert.rejects(store.login('Alice','wrongpass'),/Неверное/); await store.login('alice','longpassword'); assert.equal(store.current().id,alice.id);
});
test('comment CRUD, ownership, private pins and import/export data',async()=>{
  const {store}=setup();await store.initialize();const alice=await store.register('Alice','longpassword');
  const c=await store.create(' hello ',alice.id); assert.equal(c.body,'hello'); await store.edit(c.id,'edited',alice.id); await store.pin(c.id,alice.id); store.logout();
  const bob=await store.register('Bob','longpassword');await assert.rejects(store.edit(c.id,'bad',bob.id),/только свои/);await assert.rejects(store.remove(c.id,bob.id),/только свои/);assert.equal(store.read().pins[bob.id],undefined);await store.pin(c.id,bob.id);assert.equal(store.read().pins[bob.id][0],c.id);
  await assert.rejects(store.create('   ',bob.id),/1–3000/);const backup=JSON.parse(JSON.stringify(store.read().comments));assert.equal((await store.importComments(backup,bob.id)).skipped,1);await assert.rejects(store.importComments([{id:'x'}],bob.id),/структура/);
  store.logout();await store.login('Alice','longpassword');await store.remove(c.id,alice.id);assert.equal(store.read().comments.length,0);assert.equal(store.read().pins[bob.id].length,0);assert.equal(store.read().pins[alice.id].length,0);assert.equal((await store.importComments(backup,alice.id)).added,1);assert.equal(store.read().comments[0].body,'edited');
});
test('seed JSON loads only once; invalid import does not mutate',async()=>{
  const c={id:'seed',authorId:'external',author:'External',body:'seed',createdAt:'2026-01-01T00:00:00Z',updatedAt:null};const {store}=setup([c]);await store.initialize();await store.initialize();assert.equal(store.read().comments.length,1);const u=await store.register('Local','longpassword');await assert.rejects(store.importComments([c,c],u.id),/Повторяющиеся/);assert.equal(store.read().comments.length,1);
});
