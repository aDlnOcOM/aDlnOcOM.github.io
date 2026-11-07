/** Регрессии сохранения нескольких дел, карьеры, разнообразия и честного реального срока. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createApplication } from '../src/app.js';
import { STORAGE } from '../src/data/catalog.js';
import { SCENE_LOCATIONS } from '../src/data/story-axes.js';
import { presentFieldScene } from '../src/data/field-scenes.js';
import { generateCase } from '../src/domain/generator.js';
import { BUREAU_STORAGE, buildCaseOffers, bureauSummary, caseIdentity, emptyBureau, earnedDistinctions, outcomeRecord, parseBureau, rememberOutcome } from '../src/domain/bureau.js';
import { investigationMilestones } from '../src/domain/investigation-progress.js';
import engine from '../src/domain/engine.js';

function game() {
  const storage = new Map();
  const messages = [];
  const nodes = new Map();
  globalThis.document = {
    querySelector(selector) {
      if (!nodes.has(selector)) nodes.set(selector, { textContent: '', innerHTML: '' });
      return nodes.get(selector);
    },
    querySelectorAll() { return []; },
  };
  globalThis.localStorage = {
    getItem(key) { return storage.get(key) || null; },
    setItem(key, value) { storage.set(key, value); },
  };
  const app = createApplication();
  app.toast = message => messages.push(message);
  return { app, storage, messages };
}

test('switching cases stores and restores findings, transcripts and report draft without sharing references', () => {
  const { app, storage } = game();
  assert.equal(app.activateInvestigation('SHELF-A', 'detective', 'theft'), true);
  const data = app.caseData;
  const state = app.state;
  const first = data.scenes[0].spots.find(spot => spot.evidenceId === 'field-trace');
  engine.examine(data, state, 'scene', first.id, first.tool);
  state.reportDraft = { suspect: '', motive: '', method: '', reasoning: 'Проверить независимый источник.', evidence: ['field-trace'] };
  state.transcripts[data.suspects[0].id] = [{ speaker: 'Детектив', text: 'Первый рассказ сохранён.' }];
  assert.equal(app.activateInvestigation('SHELF-B', 'observer', 'blackmail'), true);
  const snapshot = app.bureau.suspended.find(item => item.key === caseIdentity(data));
  assert.deepEqual(snapshot.state.field.found, ['field-trace']);
  state.reportDraft.reasoning = 'Этот текст не должен попасть в снимок.';
  assert.equal(app.activateInvestigation('SHELF-A', 'detective', 'theft'), true);
  assert.deepEqual(app.state.field.found, ['field-trace']);
  assert.equal(app.state.reportDraft.reasoning, 'Проверить независимый источник.');
  assert.equal(app.state.transcripts[data.suspects[0].id][0].text, 'Первый рассказ сохранён.');
  assert.equal(app.bureau.suspended.length, 1);
  assert.equal(app.bureau.suspended[0].seed, 'SHELF-B');
  assert.equal(JSON.parse(storage.get(STORAGE.activeCase)).seed, 'SHELF-A');
});

test('the mercenary deadline survives shelving and expiry is checked when the case resumes', () => {
  const { app } = game();
  app.activateInvestigation('SHELF-TIMER', 'detective', 'mercenary');
  const deadline = Date.now() - 1000;
  app.state.pressure.deadlineAt = deadline;
  app.state.pressure.spentMs = 4000;
  app.activateInvestigation('SHELF-SAFE', 'observer', 'theft');
  assert.equal(app.activateInvestigation('SHELF-TIMER', 'detective', 'mercenary'), true);
  assert.equal(app.state.pressure.deadlineAt, deadline);
  assert.equal(app.state.pressure.spentMs, 4000);
  assert.equal(app.state.outcome.kind, 'dead');
  app.saveCase();
  assert.equal(app.bureau.history[0].outcome, 'dead');
});

test('failed storage writes never replace the current case or discard either suspended snapshot', () => {
  for (const failingKey of [STORAGE.activeCase, BUREAU_STORAGE]) {
    const { app, storage } = game();
    app.activateInvestigation('WRITE-SAFE', 'detective', 'theft');
    const original = storage.get(STORAGE.activeCase);
    const data = app.caseData;
    globalThis.localStorage.setItem = (key, value) => {
      if (key === failingKey) throw new Error('quota');
      storage.set(key, value);
    };
    assert.equal(app.activateInvestigation('WRITE-NEXT', 'detective', 'death'), false);
    assert.equal(app.caseData, data);
    assert.equal(storage.get(STORAGE.activeCase), original);
    if (failingKey === STORAGE.activeCase) assert.equal(app.bureau.suspended[0].seed, 'WRITE-SAFE');
  }
});

test('case history is idempotent, a better replay adds craft, and a failed replay does not erase a solved case', () => {
  const { app } = game();
  app.activateInvestigation('CAREER', 'detective', 'serial');
  const data = app.caseData;
  const state = app.state;
  state.outcome = { kind: 'solved', at: 1234 };
  state.decisions.leads.anonymous = 'excluded';
  state.decisions.witness = 'protected';
  state.solvedPuzzles = ['a', 'b', 'c'];
  const record = outcomeRecord(data, state);
  const bureau = rememberOutcome(emptyBureau(), record);
  assert.equal(rememberOutcome(bureau, record), bureau);
  assert.equal(bureauSummary(bureau).solved, 1);
  assert.ok(earnedDistinctions(bureau).has('guardian'));
  assert.ok(earnedDistinctions(bureau).has('fairness'));
  const failed = outcomeRecord(data, { ...state, outcome: { kind: 'dead', at: 4000 } });
  assert.equal(rememberOutcome(bureau, failed), bureau);
  app.saveCase();
  app.saveCase();
  assert.equal(app.bureau.history.length, 1);
});

test('offers are stable, varied, refreshed explicitly and untimed unless the player opts in', () => {
  const bureau = emptyBureau();
  const first = buildCaseOffers(bureau);
  assert.equal(first.length, 3);
  assert.equal(new Set(first.map(data => data.profile.id)).size, 3);
  assert.equal(new Set(first.map(data => data.archetype.id)).size, 3);
  assert.ok(first.every(data => !data.profile.timed));
  assert.deepEqual(first.map(caseIdentity), buildCaseOffers(bureau).map(caseIdentity));
  assert.notDeepEqual(first.map(caseIdentity), buildCaseOffers({ ...bureau, offerNonce: 1 }).map(caseIdentity));
  const history = [{ key: caseIdentity(first[0]), profile: first[0].profile.id, setting: first[0].setting.label }];
  assert.ok(buildCaseOffers({ ...bureau, history }, first[0]).every(data => caseIdentity(data) !== history[0].key));
});

test('damaged bureau data falls back safely and history details are normalized', () => {
  assert.deepEqual(parseBureau('{broken'), emptyBureau());
  assert.deepEqual(parseBureau('{"version":2}'), emptyBureau());
  const record = { key: 'old', seed: 'NORMAL', caseKind: 'theft', difficultyKey: 'detective', outcome: 'solved', distinctions: null, findings: 'invalid' };
  const data = parseBureau(JSON.stringify({ version: 1, history: [record], suspended: [{ ...record, state: {} }] }));
  assert.equal(data.suspended.length, 0);
  assert.deepEqual(data.history[0].distinctions, []);
  assert.equal(data.history[0].findings, 0);
  assert.equal(bureauSummary(data).solved, 1);
});

test('eight field settings have different observations while tools and evidence remain invariant', () => {
  const data = generateCase('FIELD-CONTEXT', 'detective', 'death');
  const original = JSON.stringify(data.scenes[0]);
  const observations = new Set();
  for (const location of SCENE_LOCATIONS) {
    const presented = presentFieldScene({ ...data, scene: location }, data.scenes[0]);
    for (const spot of presented.spots) {
      const source = data.scenes[0].spots.find(item => item.id === spot.id);
      assert.equal(spot.tool, source.tool);
      assert.equal(spot.evidenceId, source.evidenceId);
      assert.ok(spot.finding && spot.description);
    }
    observations.add(presented.spots.find(item => item.id === 'cup').finding);
  }
  assert.equal(observations.size, 8);
  assert.equal(JSON.stringify(data.scenes[0]), original);
  assert.equal(presentFieldScene(data, data.scenes[1]), data.scenes[1]);
});

test('milestones follow meaningful actions and are announced once across save and reload', () => {
  const { app, messages } = game();
  app.activateInvestigation('MILESTONE', 'detective', 'theft');
  assert.deepEqual(investigationMilestones(app.state), []);
  app.state.field.found.push('field-trace');
  app.experienceReady = true;
  app.saveCase();
  assert.equal(messages.length, 1);
  app.saveCase();
  assert.equal(messages.length, 1);
  app.state = app.restoreCaseState(app.caseData, app.state);
  app.saveCase();
  assert.equal(messages.length, 1);
});

test('a full shelf permits resuming a case and never evicts progress to start a new one', () => {
  const { app } = game();
  for (let index = 0; index < 9; index++) assert.equal(app.activateInvestigation('CAP-' + index, 'observer', 'theft'), true);
  assert.equal(app.bureau.suspended.length, 8);
  assert.equal(app.activateInvestigation('CAP-NEW', 'observer', 'theft'), false);
  assert.equal(app.caseData.seed, 'CAP-8');
  assert.equal(app.activateInvestigation('CAP-0', 'observer', 'theft'), true);
  assert.equal(app.bureau.suspended.length, 8);
  assert.equal(app.caseData.seed, 'CAP-0');
});

test('history write errors are reported once and prevent losing the completed record on a switch', () => {
  const { app, storage, messages } = game();
  app.activateInvestigation('HISTORY-FAIL', 'detective', 'theft');
  app.state.outcome = { kind: 'solved', at: Date.now() };
  app.experienceReady = true;
  globalThis.localStorage.setItem = (key, value) => {
    if (key === BUREAU_STORAGE) throw new Error('quota');
    storage.set(key, value);
  };
  app.saveCase();
  app.saveCase();
  assert.equal(messages.length, 1);
  assert.equal(app.activateInvestigation('HISTORY-NEXT', 'detective', 'death'), false);
  assert.equal(app.caseData.seed, 'HISTORY-FAIL');
  assert.equal(messages.length, 1);
});

test('contextual scene clones keep the correct trip number in the interface', () => {
  const { app } = game();
  app.activateInvestigation('SCENE-NUMBER', 'detective', 'theft');
  app.renderField();
  assert.match(app.dom.workspace.innerHTML, /выезд 01/);
  assert.doesNotMatch(app.dom.workspace.innerHTML, /выезд 00/);
});
