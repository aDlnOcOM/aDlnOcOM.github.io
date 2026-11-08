/** Проверки источников, памяти разговора, реального срока и помощи без утечки ответа. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createApplication } from '../src/app.js';
import { generateCase } from '../src/domain/generator.js';
import engine from '../src/domain/engine.js';
import { bluffReply, collectTestimony, evaluateComparison, toneReaction } from '../src/domain/conversations.js';
import { investigationHint } from '../src/domain/guidance.js';
import { outcomeRecord } from '../src/domain/bureau.js';

function game(kind = 'mercenary') {
  const nodes = new Map();
  const storage = new Map();
  globalThis.document = { querySelector(selector) {
    if (!nodes.has(selector)) nodes.set(selector, { textContent: '', innerHTML: '', scrollHeight: 0, scrollIntoView() {}, focus() {} });
    return nodes.get(selector);
  }, querySelectorAll() { return []; } };
  globalThis.localStorage = { getItem(key) { return storage.get(key) || null; }, setItem(key, value) { storage.set(key, value); } };
  const app = createApplication();
  app.caseData = generateCase('DIALOGUE-QA', 'detective', kind);
  app.state = app.createInitialState(app.caseData);
  app.renderInterviews = () => {};
  app.renderCurrentView = () => {};
  app.renderAnalysis = () => {};
  app.updateChrome = () => {};
  app.toast = () => {};
  return app;
}

function openField(data, state, id) {
  const scene = data.scenes.find(item => item.spots.some(spot => spot.evidenceId === id));
  const spot = scene.spots.find(item => item.evidenceId === id);
  assert.equal(engine.examine(data, state, scene.id, spot.id, spot.tool).ok, true);
}

test('tone and bluff depend on the way someone talks, never on the hidden culprit flag', () => {
  const person = new Proxy({ name: 'Мария Тихова', firstName: 'Мария', voiceId: 'analytic', routine: 'ходит пешком' }, {
    get(target, key) { assert.notEqual(key, 'isCulprit'); return target[key]; },
  });
  assert.equal(toneReaction(person, 'precise').delta, 1);
  assert.equal(toneReaction(person, 'calm').delta, 0);
  assert.equal(toneReaction({ ...person, voiceId: 'anxious' }, 'calm').delta, 1);
  assert.equal(toneReaction({ ...person, voiceId: 'anxious' }, 'pressure').delta, -2);
  assert.ok(bluffReply(person));
});

test('comparison distinguishes an unsupported allegation, another topic and missing personal attribution', () => {
  const person = new Proxy({ id: 'p', name: 'Мария Тихова' }, { get(target, key) {
    assert.notEqual(key, 'isCulprit'); return target[key];
  } });
  const source = new Proxy({ id: 'field-identity', content: 'Получатель: Мария Тихова.' }, { get(target, key) {
    assert.ok(!['relevant', 'answer', 'isCulprit'].includes(key)); return target[key];
  } });
  assert.equal(evaluateComparison(person, { topic: 'method' }, source, 'access').status, 'clarified');
  assert.equal(evaluateComparison(person, { topic: 'where' }, source, 'time').status, 'different-question');
  assert.equal(evaluateComparison(person, { topic: 'method' }, { ...source, content: 'Получатель: другой человек.' }, 'access').status, 'unlinked');
  assert.equal(evaluateComparison(person, { topic: 'method' }, { id: 'field-decoy', content: 'Мария Тихова.' }, 'access').status, 'unverified');
  assert.equal(evaluateComparison(person, { topic: 'method' }, source, 'limits').status, 'context');
});

test('legacy transcripts recover original quotes and never replace them with later clarifications', () => {
  const person = { id: 'p', name: 'Мария Тихова' };
  const questions = [{ id: 'where', question: 'Где вы были?' }];
  const state = { transcripts: { p: [
    { speaker: 'Детектив', text: 'Где вы были?' }, { speaker: 'Наблюдение', text: 'Пауза.' },
    { speaker: person.name, text: 'Первый рассказ.' },
    { speaker: 'Детектив', text: 'А эта запись?' }, { speaker: person.name, kind: 'clarification', text: 'Новое уточнение.' },
  ] } };
  assert.deepEqual(collectTestimony(person, state, questions), [{ id: 'where', topic: 'where', question: 'Где вы были?', quote: 'Первый рассказ.' }]);
});

test('a locked document cannot enter a comparison and repeated pairs cannot farm time or trust', () => {
  const app = game();
  const data = app.caseData;
  const person = data.suspects.find(item => item.isCulprit);
  app.state.activeSuspect = person.id;
  app.state.approach = 'precise';
  app.askQuestion('method');
  const quote = collectTestimony(person, app.state, app.interviewQuestions(person))[0].quote;
  const spent = app.state.pressure.spentMs;
  app.compareTestimony('method', 'field-identity', 'access');
  assert.equal(app.state.comparisons.length, 0);
  assert.equal(app.state.pressure.spentMs, spent);
  openField(data, app.state, 'field-trace');
  openField(data, app.state, 'field-identity');
  app.compareTestimony('method', 'field-identity', 'access', 'Отделим доступ от получения.');
  assert.equal(app.state.comparisons[0].status, 'clarified');
  assert.equal(app.state.comparisons[0].quote, quote);
  const after = { spent: app.state.pressure.spentMs, rapport: app.state.rapport[person.id], lines: app.state.transcripts[person.id].length };
  app.compareTestimony('method', 'field-identity', 'access', 'Другая запись не создаёт новый бонус.');
  assert.equal(app.state.comparisons.length, 1);
  assert.equal(app.state.pressure.spentMs, after.spent);
  assert.equal(app.state.rapport[person.id], after.rapport);
  assert.equal(app.state.transcripts[person.id].length, after.lines);
  assert.equal(collectTestimony(person, app.state, app.interviewQuestions(person))[0].quote, quote);
  assert.deepEqual(app.state.field.found, ['field-trace', 'field-identity']);
  app.compareTestimony('method', 'field-identity', 'time', 'Сохранить формулировку для уточнения источника.');
  assert.equal(app.state.comparisons.at(-1).status, 'different-question');
  assert.equal(app.state.comparisonDrafts[person.id].note, 'Сохранить формулировку для уточнения источника.');
  assert.equal(app.state.rapport[person.id], after.rapport);
  const report = app.evaluateReport({
    get(key) { return { suspect: data.culpritId, motive: data.motive, method: data.method, reasoning: 'Уточнение само по себе не заменяет отсутствующий независимый источник.' }[key]; },
    getAll() { return [...data.fieldStrongIds, ...data.requiredEvidenceIds]; },
  });
  assert.equal(report.proven, false, 'a clarified statement must not unlock a report proof');
  const record = outcomeRecord(data, { ...app.state, outcome: { kind: 'solved', at: Date.now() } });
  assert.equal(record.comparisons, 1, 'unsupported pairs must not count as resolved testimony');
  assert.ok(record.distinctions.includes('interviewer'));
  const restored = app.restoreCaseState(data, app.state);
  assert.deepEqual(restored.comparisons, app.state.comparisons);
  assert.deepEqual(restored.comparisonDrafts, app.state.comparisonDrafts);
  assert.notEqual(restored.comparisons, app.state.comparisons);
});

test('bluff is marked as an unsupported player statement and contact can be repaired once', () => {
  const app = game('theft');
  const person = app.caseData.suspects[0];
  app.state.activeSuspect = person.id;
  app.conversationAction('bluff');
  assert.match(app.state.transcripts[person.id].find(line => line.kind === 'bluff').text, /без предъявленного источника/);
  assert.equal(app.state.rapport[person.id], -1);
  const lines = app.state.transcripts[person.id].length;
  app.conversationAction('bluff');
  assert.equal(app.state.transcripts[person.id].length, lines);
  app.conversationAction('repair');
  assert.equal(app.state.rapport[person.id], 1);
  assert.equal(app.livingQuestions(person).find(item => item.id === 'private').locked, false);
  app.state.rapport[person.id] = -2;
  app.conversationAction('repair');
  assert.equal(app.state.rapport[person.id], -2);
});

test('an action that reaches the mercenary deadline cannot append an answer after death', () => {
  const app = game();
  const person = app.caseData.suspects[0];
  app.state.activeSuspect = person.id;
  app.state.pressure.deadlineAt = Date.now() + 5000;
  app.conversationAction('bluff');
  assert.equal(app.state.outcome.kind, 'dead');
  assert.equal((app.state.transcripts[person.id] || []).length, 0);
  assert.equal(app.state.conversationMemory[person.id].bluffed, false);
});

test('three hint depths use progress and scene tools without reading the hidden answer', () => {
  const app = game('serial');
  const data = new Proxy(app.caseData, { get(target, key) {
    assert.ok(!['culpritId', 'motive', 'method', 'story', 'routeReconstruction'].includes(key), String(key));
    return target[key];
  } });
  for (const id of ['field-trace', 'field-identity', 'field-corroboration', 'field-motive', 'field-series', null]) {
    for (const level of [1, 2, 3]) {
      const hint = investigationHint(data, app.state, level);
      assert.ok(hint.text && hint.view && hint.stage);
      assert.equal(hint.level, level);
      assert.ok(!hint.text.includes(app.caseData.suspects.find(person => person.isCulprit).name));
    }
    if (id) app.state.field.found.push(id);
  }
  app.state.field.found = [];
  app.state.solvedPuzzles = ['one', 'two'];
  assert.equal(investigationHint(data, app.state, 1).view, 'board');
});

test('repeated guidance reuses the saved message, never spends time or penalizes help', () => {
  const app = game();
  const spent = app.state.pressure.spentMs;
  const initialMessages = app.state.chat.length;
  app.requestGuidance(1);
  app.requestGuidance(1);
  assert.equal(app.state.chat.length, initialMessages + 1);
  app.requestGuidance(3);
  assert.equal(app.state.chat.length, initialMessages + 2);
  assert.equal(app.state.pressure.spentMs, spent);
  assert.equal(app.state.pressure.noise, 0);
  assert.deepEqual(app.state.hintsUsed, []);
});
