import test from 'node:test';
import assert from 'node:assert/strict';
import { axes, candidates, channels, difficulties, generateCase, parseSeed, validateCase } from '../src/casebook.js';
import { advance, emptyState, evaluateReport, freshSeed, listFiles, openFile, readCurrent, saveFile } from '../src/investigation.js';
import { page } from '../src/desk-views.js';

const report = (data, proof, methodProof='expert') => ({
  type:'report', person:data.culpritId, motive:data.crime.motive, method:data.crime.method, methodProof, proof, filing:'sealed',
});
const choose = (state, data, move) => assert.ok(advance(data,state,move), JSON.stringify(move));
function discover(data, state, clue, mode='formal') {
  if (clue.witness) {
    if (!state.interviews[clue.witness]) choose(state,data,{type:'meet',person:clue.witness,mode});
    if (!state.interviews[clue.witness].topics.includes('alibi')) choose(state,data,{type:'ask',person:clue.witness,topic:'alibi'});
  }
  choose(state,data,{type:'open',id:clue.id});
}
function storage() {
  const map = new Map();
  return { get length(){return map.size;}, key:i=>[...map.keys()][i], getItem:k=>map.get(k)??null, setItem:(k,v)=>map.set(k,v) };
}

test('9,000 cases: one solution, no shortcuts, physical continuity, replayable truth and three independent routes', () => {
  const settings = new Set(), types = new Set(), casts = new Set(), plots = new Map();
  for (let i=0;i<3000;i++) {
    const seed = Math.imul(i,2654435761)>>>0;
    let reference;
    for (const level of Object.keys(difficulties)) {
      const data=generateCase(seed,level);
      assert.deepEqual(generateCase(seed,level),data);
      settings.add(data.setting); types.add(data.crime.type); casts.add(data.suspects.map(p=>p.name).join('/'));
      if(!plots.has(data.setting)) plots.set(data.setting,new Set());
      plots.get(data.setting).add(data.crime.motive);
      if(reference) {
        assert.deepEqual(data.crime,reference.crime);
        assert.equal(data.culpritId,reference.culpritId);
        assert.equal(data.victim.name,reference.victim.name);
      }
      reference=data;
      assert.deepEqual(validateCase(data),{valid:true,errors:[]});
      const mainClues=data.clues.filter(c=>c.axis && c.decision === undefined && !c.priority);
      assert.equal(data.clues.filter(c=>c.subject).length,difficulties[level].distractions);
      const partial = axes.map(a=>mainClues.filter(c=>c.axis!==a));
      for(const pair of partial) assert.ok(candidates(data,pair).length>=2);
      for (const channel of Object.keys(channels)) {
        const state=emptyState(), clues=mainClues.filter(c=>c.channel===channel);
        choose(state,data,{type:'depart',channel});
        for (const c of clues) discover(data,state,c);
        const compatible=data.suspects.filter(p=>clues.every(c=>p[c.axis]===c.value));
        assert.deepEqual(compatible.map(p=>p.id),[data.culpritId]);
        const corroboration={field:'expert',archive:'method-archive',witness:'method-witness'}[channel];
        discover(data,state,data.clues.find(c=>c.id===corroboration));
        choose(state,data,report(data,clues.map(c=>c.id),corroboration));
      }
    }
  }
  assert.equal(settings.size,8); assert.equal(types.size,6); assert.ok(casts.size>8500);
  for(const motives of plots.values()) assert.equal(motives.size,4);
});

test('all 27 mixed evidence paths, both interview choices and optional branch evidence can close a case', () => {
  const data=generateCase(4294967295,'expert');
  for(const a of Object.keys(channels)) for(const b of Object.keys(channels)) for(const c of Object.keys(channels)) {
    for(const mode of ['private','formal']) {
      const ids=['route-'+a,'access-'+b,'interest-'+c], state=emptyState();
      choose(state,data,{type:'depart',channel:b});
      discover(data,state,data.clues.find(clue=>clue.id==='expert'),mode);
      for(const id of ids) discover(data,state,data.clues.find(clue=>clue.id===id),mode);
      choose(state,data,report(data,ids));
      assert.ok(state.outcome); assert.equal(advance(data,state,{type:'open',id:'return'}),false);
    }
  }
  for (const choice of [0,1]) {
    const state=emptyState();
    assert.equal(advance(data,state,{type:'decide',choice}),false);
    choose(state,data,{type:'depart',channel:'archive'});
    discover(data,state,data.clues.find(c=>c.id==='expert'));
    choose(state,data,{type:'decide',choice});
    assert.equal(advance(data,state,{type:'decide',choice:1-choice}),false);
    assert.equal(advance(data,state,{type:'open',id:'attachment-'+(1-choice)}),false);
    const attachment=data.clues.find(c=>c.id==='attachment-'+choice);
    const rest=data.clues.filter(c=>c.axis&&c.axis!==attachment.axis&&!c.priority&&c.id.endsWith('-archive'));
    rest.forEach(c=>discover(data,state,c));
    choose(state,data,report(data,[attachment.id,...rest.map(c=>c.id)]));
    assert.ok(page(data,state,{view:'outcome'}).includes(data.dilemma.choices[choice][2]));
  }
});

test('proof is selected from the players file, each independent fact is necessary, no hidden answer on failure', () => {
  const data=generateCase(84), state=emptyState(), proof=axes.map(a=>a+'-archive');
  assert.equal(advance(data,state,report(data,proof)),false);
  choose(state,data,{type:'depart',channel:'field'});
  discover(data,state,data.clues.find(c=>c.id==='expert'));
  assert.equal(advance(data,state,{type:'open',id:'route-witness'}),false);
  const decoy=data.clues.find(c=>c.subject);
  [...proof,decoy.id,'route-field'].forEach(id=>discover(data,state,data.clues.find(c=>c.id===id)));
  for(const invalid of [[proof[0],proof[1],decoy.id],[proof[0],'route-field',proof[1]],[...proof,'fake'],[...proof,proof[0]],13,null]) {
    assert.equal(advance(data,state,report(data,invalid)),false);
  }
  const wrong={...report(data,proof),person:data.suspects.find(p=>p.id!==data.culpritId).id};
  assert.ok(!evaluateReport(data,state,wrong).includes(data.suspects.find(p=>p.id===data.culpritId).name));
  assert.equal(advance(data,state,wrong),false);
  assert.equal(advance(data,state,{...report(data,proof),motive:data.motives.find(m=>m!==data.crime.motive)}),false);
  choose(state,data,{type:'link',a:proof[0],b:proof[1],label:'Связь'});
  assert.equal(advance(data,state,{type:'link',a:proof[1],b:proof[0],label:'Связь'}),false);
  choose(state,data,report(data,proof));
});

test('privacy changes the available questions and the register corroborates only the earlier stop', () => {
  const data=generateCase(55), culprit=data.suspects.find(p=>p.id===data.culpritId);
  for(const mode of ['formal','private']){
    const state=emptyState(), person=culprit.id;
    choose(state,data,{type:'depart',channel:'witness'});
    choose(state,data,{type:'meet',person,mode});
    assert.equal(advance(data,state,{type:'ask',person,topic:'secret'}),mode==='private');
    assert.equal(advance(data,state,{type:'ask',person,topic:'check'}),false);
    choose(state,data,{type:'ask',person,topic:'alibi'});
    choose(state,data,{type:'ask',person,topic:'check'});
    if(mode==='formal') {
      choose(state,data,{type:'ask',person,topic:'relationship'});
      choose(state,data,{type:'ask',person,topic:'secret'});
    }
    assert.ok(page(data,state,{view:'interviews',who:person}).includes('именных отметок нет'));
  }
});

test('invalid worlds fail validation and seeds include both unsigned boundaries', () => {
  for(const seed of [0,4294967295,'0000012']) assert.equal(generateCase(seed).seed,Number(seed));
  for(const seed of ['',-1,1.5,NaN,4294967296,'1e3','__proto__']) assert.throws(()=>parseSeed(seed));
  assert.throws(()=>generateCase(1,'__proto__'));
  for(const corrupt of [
    d=>d.timeline.push(d.timeline[0]),
    d=>{ d.timeline.find(e=>e.person===d.culpritId&&e.time===d.crime.time).location='office'; },
    d=>{d.clues=d.clues.filter(c=>c.id!=='access-witness');},
    d=>{d.suspects.find(p=>p.id===d.culpritId).interest='error';},
    d=>{d.suspects[0].contact=d.suspects[0].id;},
  ]) { const data=generateCase(77); corrupt(data); assert.equal(validateCase(data).valid,false); }
});

test('case switching and reload preserve separate evidence, decisions and reports; random seeds skip history', () => {
  const db=storage(), seed=0, level='expert';
  const {data,state}=openFile(db,seed,level);
  const ids=axes.map(a=>a+'-archive');
  choose(state,data,{type:'depart',channel:'field'});
  discover(data,state,data.clues.find(c=>c.id==='expert'));
  for(const id of ids) discover(data,state,data.clues.find(c=>c.id===id));
  choose(state,data,{type:'decide',choice:1});
  choose(state,data,report(data,ids)); saveFile(db,data,state);
  const second=openFile(db,seed,'reader');
  saveFile(db,second.data,second.state);
  assert.deepEqual(readCurrent(db),[0,'reader']); assert.equal(listFiles(db).length,2);
  assert.deepEqual(openFile(db,seed,level).state,state);
  assert.equal(second.state.found.length,0);
  assert.equal(freshSeed([{seed:4294967295},{seed:0}],()=>4294967295),1);
  db.setItem('quiet-department.desk.v1.current','{'); assert.equal(readCurrent(db),null);
  db.setItem('quiet-department.desk.v1.case.0.expert','{"moves":[null,{},{"type":"report","proof":4}]}');
  assert.deepEqual(openFile(db,0,level).state,emptyState());
});

test('first response is exclusive, witness exhibits use discovered evidence and old reports still replay', () => {
  const data = generateCase(220,'expert');
  const person = data.suspects[0].id;
  for (const channel of Object.keys(channels)) {
    const state = emptyState();
    choose(state,data,{type:'depart',channel});
    assert.deepEqual(state.found,['first-'+channel]);
    for (const other of Object.keys(channels)) {
      assert.equal(advance(data,state,{type:'depart',channel:other}),false);
      assert.equal(advance(data,state,{type:'open',id:'first-'+other}),false);
    }
    choose(state,data,{type:'meet',person,mode:'private'});
    assert.equal(advance(data,state,{type:'present',person,id:'method-archive'}),false);
    choose(state,data,{type:'present',person,id:'first-'+channel});
    assert.equal(advance(data,state,{type:'present',person,id:'first-'+channel}),false);
  }
  const db = storage(), classic = generateCase(220,'expert',1), old = emptyState();
  const ids = axes.map(axis=>axis+'-archive');
  ids.forEach(id=>choose(old,classic,{type:'open',id}));
  choose(old,classic,{type:'report',person:classic.culpritId,motive:classic.crime.motive,proof:ids,filing:'sealed'});
  db.setItem('quiet-department.desk.v1.case.220.expert',JSON.stringify({moves:old.moves}));
  const resumed = openFile(db,220,'expert');
  assert.deepEqual(resumed.state,old);
  assert.equal(resumed.data.edition,undefined);
  assert.ok(page(resumed.data,resumed.state,{view:'outcome'}).includes('Дело закрыто'));
});

test('method and cited observation are checked independently and contradictions corrupt a case', () => {
  const data = generateCase(1), state = emptyState();
  choose(state,data,{type:'depart',channel:'archive'});
  const proof = axes.map(axis=>axis+'-field');
  proof.forEach(id=>choose(state,data,{type:'open',id}));
  assert.equal(advance(data,state,report(data,proof)),false);
  choose(state,data,{type:'open',id:'expert'});
  assert.equal(advance(data,state,{...report(data,proof),method:data.methods.find(x=>x!==data.crime.method)}),false);
  assert.equal(advance(data,state,report(data,proof,'route-field')),false);
  choose(state,data,report(data,proof));
  data.crime.method = data.methods.find(x=>x!==data.crime.method);
  assert.equal(validateCase(data).valid,false);
});
