/** Индивидуальная речь, последствия общения и полноценный ответ на просьбу собеседника. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createApplication } from '../src/app.js';
import { generateCase } from '../src/domain/generator.js';
import { MBTI_PERSONALITIES } from '../src/data/story-axes.js';
import { conversationOpening, documentSpeech } from '../src/domain/dialogue.js';
import { collectTestimony } from '../src/domain/conversations.js';
import { conversationAffect } from '../src/domain/character.js';

function game() {
  const nodes = new Map();
  const storage = new Map();
  globalThis.document = { querySelector(selector) {
    if (!nodes.has(selector)) nodes.set(selector, { textContent: '', innerHTML: '', scrollHeight: 0, scrollIntoView() {}, focus() {} });
    return nodes.get(selector);
  }, querySelectorAll() { return []; } };
  globalThis.localStorage = { getItem(key) { return storage.get(key) || null; }, setItem(key, value) { storage.set(key, value); } };
  const app = createApplication();
  app.caseData = generateCase('CHARACTER-REALISM', 'detective', 'theft');
  app.state = app.createInitialState(app.caseData);
  app.renderInterviews = () => {};
  app.renderCurrentView = () => {};
  app.updateChrome = () => {};
  app.toast = () => {};
  return app;
}

test('sixteen authored temperaments have their own introductions without changing the known alibi', () => {
  const app = game();
  const base = app.caseData.suspects[0];
  const openings = new Set();
  for (const temperament of MBTI_PERSONALITIES) {
    const person = { ...base, mbti: temperament.mbti, voiceId: temperament.voiceId };
    openings.add(conversationOpening(person));
    const answer = app.interviewQuestions(person).find(item => item.id === 'where').answer;
    assert.ok(answer.includes(base.alibiClaim.place));
  }
  assert.equal(openings.size, 16, 'MBTI must affect actual speech, not only the profile label');
});

test('repeated pressure is not forgotten after a single polite question or a reload', () => {
  const app = game();
  const person = app.caseData.suspects[0];
  person.voiceId = 'analytic';
  person.mbti = 'ISTJ';
  app.state.rapport[person.id] = 3;
  app.state.approach = 'pressure';
  app.askQuestion('where');
  app.askQuestion('method');
  app.state.approach = 'precise';
  app.askQuestion('personal');
  app.state = app.restoreCaseState(app.caseData, app.state);
  app.askQuestion('private');
  assert.equal(app.state.transcripts[person.id].at(-1).kind, 'deferred');
  assert.ok(!app.state.askedQuestions[person.id].includes('private'));
  app.askQuestion('need-response');
  app.askQuestion('private');
  assert.equal(app.state.transcripts[person.id].at(-1).kind, 'answer');
  assert.ok(app.state.askedQuestions[person.id].includes('private'));
});

test('a request can be answered once; hearing or dismissing it has different consequences', () => {
  const replies = [];
  const moods = [];
  for (const approach of ['calm', 'pressure']) {
    const app = game();
    const person = app.caseData.suspects[0];
    person.mbti = 'ISFJ';
    person.voiceId = 'reserved';
    app.state.approach = 'precise';
    const before = app.interviewQuestions(person).find(item => item.id === 'need-response');
    assert.equal(before?.locked, true);
    app.askQuestion('personal');
    app.state.approach = approach;
    const response = app.interviewQuestions(person).find(item => item.id === 'need-response');
    assert.equal(response.locked, false);
    app.askQuestion('need-response');
    replies.push(app.state.transcripts[person.id].at(-1).text);
    moods.push(app.state.rapport[person.id]);
    const count = app.state.transcripts[person.id].length;
    app.askQuestion('need-response');
    assert.equal(app.state.transcripts[person.id].length, count);
    assert.ok(!collectTestimony(person, app.state, app.interviewQuestions(person)).some(item => item.topic === 'need-response'));
  }
  assert.notEqual(replies[0], replies[1]);
  assert.ok(moods[0] > moods[1]);
});

test('stress changes the delivery of a detail while its sensory fact and limits remain available', () => {
  const app = game();
  const person = app.caseData.suspects[0];
  person.voiceId = 'performer';
  person.mbti = 'ESFP';
  person.detail = 'короткий металлический удар за служебной стеной';
  const relaxed = app.interviewQuestions(person).find(item => item.id === 'detail').answer;
  app.state.approach = 'pressure';
  app.askQuestion('where');
  app.askQuestion('method');
  const strained = app.interviewQuestions(person).find(item => item.id === 'detail').answer;
  assert.notEqual(strained, relaxed);
  assert.match(strained, /звяк|металл|удар/i);
  app.state.approach = 'precise';
  app.askQuestion('detail');
  app.askQuestion('detail-source');
  assert.match(app.state.transcripts[person.id].at(-1).text, /не видел|не видела/);
});

test('a quiet memory has a follow-up instead of forcing an immediate return to the questionnaire', () => {
  const app = game();
  const person = app.caseData.suspects[0];
  app.state.rapport[person.id] = 2;
  app.state.approach = 'calm';
  const followup = () => app.interviewQuestions(person).find(item => item.id === 'memory-followup');
  assert.equal(followup()?.locked, true);
  app.askQuestion('memory');
  assert.equal(followup().locked, false);
  app.askQuestion('memory-followup');
  assert.ok(app.state.transcripts[person.id].at(-1).text);
  assert.ok(!app.state.transcripts[person.id].at(-1).text.includes(app.caseData.trace));
});

test('speech and emotional reactions do not consult the hidden culprit flag', () => {
  const app = game();
  const person = new Proxy(app.caseData.suspects[0], { get(target, key) {
    assert.notEqual(key, 'isCulprit');
    return target[key];
  } });
  for (const tone of ['calm', 'precise', 'pressure', 'provocative']) {
    app.state.approach = tone;
    const first = app.interviewQuestions(person);
    assert.equal(JSON.stringify(first), JSON.stringify(app.interviewQuestions(person)));
    assert.doesNotMatch(JSON.stringify(first), /undefined|NaN|\[object Object\]/);
  }
});

test('an apology eases the conversation without erasing repeated coercion and bluff', () => {
  const app = game();
  const person = app.caseData.suspects[0];
  person.voiceId = 'analytic';
  person.mbti = 'ISTJ';
  app.state.rapport[person.id] = 2;
  app.state.approach = 'pressure';
  app.askQuestion('where');
  app.askQuestion('method');
  app.conversationAction('bluff');
  assert.equal(conversationAffect(person, app.state).strain, 6);
  app.conversationAction('repair');
  assert.equal(conversationAffect(person, app.state).strain, 4);
  assert.match(app.state.transcripts[person.id].at(-1).text, /не могу.*забыть/i);
  app.state.approach = 'precise';
  app.askQuestion('private');
  assert.equal(app.state.transcripts[person.id].at(-1).kind, 'deferred');
  app.state = app.restoreCaseState(app.caseData, app.state);
  assert.equal(conversationAffect(person, app.state).strain, 3);
});

test('authored circumstances are copied per case and cannot change another character or the catalog', () => {
  const app = game();
  const first = app.caseData.suspects[0].life;
  const expected = structuredClone(first);
  first.need = 'Changed only in this case';
  first.response[0] = 'Changed only in this case';
  const next = generateCase('CHARACTER-REALISM', 'detective', 'theft').suspects[0].life;
  assert.deepEqual(next, expected);
});

test('people with different temperaments do not recover from the same pressure at the same instant', () => {
  const app = game();
  const person = app.caseData.suspects[0];
  app.state.rapport[person.id] = 2;
  app.state.approach = 'precise';
  app.state.transcripts[person.id] = [
    { speaker: person.name, kind: 'answer', topic: 'where', approach: 'pressure', text: 'Я была дома.' },
    { speaker: person.name, kind: 'answer', topic: 'method', approach: 'pressure', text: 'Доступ есть.' },
  ];
  const cautious = app.interviewQuestions({ ...person, mbti: 'ISFJ' }).find(item => item.id === 'private');
  const assertive = app.interviewQuestions({ ...person, mbti: 'ENTJ' }).find(item => item.id === 'private');
  assert.equal(cautious.deferred, true);
  assert.equal(assertive.deferred, false);
});

test('strain changes a response to a public receipt while the admitted fact remains the same', () => {
  const person = { id: 'p', name: 'Мария Тихова', gender: 'female', mbti: 'ESFP', voiceId: 'performer' };
  const source = { id: 'field-identity', content: 'Получатель: Мария Тихова. Подпись и запись выдачи.' };
  const calm = documentSpeech(person, source, { affect: { strain: 0 } });
  const guarded = documentSpeech(person, source, { affect: { strain: 4 } });
  assert.notEqual(calm.text, guarded.text);
  assert.deepEqual(calm.acknowledges, ['field-identity']);
  assert.deepEqual(guarded.acknowledges, calm.acknowledges);
  assert.match(guarded.text, /подпись|получала|забирала/i);
});

test('a pleasant memory does not erase a request the detective dismissed earlier', () => {
  const app = game();
  const person = app.caseData.suspects[0];
  person.voiceId = 'analytic';
  person.mbti = 'ISTJ';
  app.state.approach = 'precise';
  app.askQuestion('personal');
  app.state.approach = 'pressure';
  app.askQuestion('need-response');
  app.state.approach = 'precise';
  app.askQuestion('where');
  app.askQuestion('memory');
  app.askQuestion('memory-followup');
  app.askQuestion('private');
  assert.equal(app.state.transcripts[person.id].at(-1).kind, 'answer');
  assert.ok(app.state.transcripts[person.id].at(-1).text.startsWith(person.life.privateCaution));
});

test('the immediate response or follow-up is offered before switching to another subject', () => {
  const app = game();
  const person = app.caseData.suspects[0];
  app.state.approach = 'precise';
  app.state.rapport[person.id] = 2;
  const next = () => app.interviewQuestions(person).filter(item => !item.locked && !(app.state.askedQuestions[person.id] || []).includes(item.id))[0].id;
  app.askQuestion('personal');
  assert.equal(next(), 'need-response');
  app.askQuestion('need-response');
  app.askQuestion('memory');
  assert.equal(next(), 'memory-followup');
  app.askQuestion('detail');
  assert.equal(next(), 'detail-source');
});
