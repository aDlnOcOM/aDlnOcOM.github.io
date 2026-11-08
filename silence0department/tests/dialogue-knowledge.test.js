/** Границы знания персонажа, память разговора и возможность вернуться после отказа. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createApplication } from '../src/app.js';
import { generateCase } from '../src/domain/generator.js';
import engine from '../src/domain/engine.js';
import { collectTestimony, evaluateComparison } from '../src/domain/conversations.js';
import { documentSpeech } from '../src/domain/dialogue.js';

function game(seed = 'HUMAN-DIALOGUE') {
  const nodes = new Map();
  const storage = new Map();
  globalThis.document = { querySelector(selector) {
    if (!nodes.has(selector)) nodes.set(selector, { textContent: '', innerHTML: '', scrollHeight: 0, scrollIntoView() {}, focus() {} });
    return nodes.get(selector);
  }, querySelectorAll() { return []; } };
  globalThis.localStorage = { getItem(key) { return storage.get(key) || null; }, setItem(key, value) { storage.set(key, value); } };
  const app = createApplication();
  app.caseData = generateCase(seed, 'detective', 'death');
  app.state = app.createInitialState(app.caseData);
  app.renderInterviews = () => {};
  app.renderCurrentView = () => {};
  app.updateChrome = () => {};
  app.toast = () => {};
  return app;
}

function discover(app, id) {
  const scene = app.caseData.scenes.find(item => item.spots.some(spot => spot.evidenceId === id));
  const spot = scene.spots.find(item => item.evidenceId === id);
  assert.equal(engine.examine(app.caseData, app.state, scene.id, spot.id, spot.tool).ok, true);
}

test('an ordinary first access question cannot disclose the unseen forensic trace', () => {
  for (let index = 0; index < 12; index++) {
    const app = game('KNOWLEDGE-' + index);
    for (const person of app.caseData.suspects) {
      const answer = app.interviewQuestions(person).find(item => item.id === 'method').answer;
      assert.ok(!answer.includes(app.caseData.trace), person.name + ' disclosed a trace the detective has not shown');
    }
  }
});

test('the first alibi answer cannot pretend that an earlier answer already happened', () => {
  const app = game();
  const person = app.caseData.suspects[0];
  person.voiceId = 'anxious';
  const answer = app.interviewQuestions(person).find(item => item.id === 'where').answer;
  assert.doesNotMatch(answer, /уже называл|как я говорил|повторю|снова объясн/i);
});

test('ordinary witnesses answer about their experience instead of teaching evidence methodology', () => {
  const app = game();
  const person = app.caseData.suspects.find(item => !item.isCulprit);
  person.role = 'бармен';
  for (const voiceId of ['controller', 'performer', 'anxious', 'analytic', 'adaptive', 'reserved']) {
    person.voiceId = voiceId;
    for (const question of app.interviewQuestions(person).filter(item => ['where', 'relation', 'detail', 'method'].includes(item.id))) {
      assert.doesNotMatch(question.answer, /причинност|подтверждается системой|не равно|границ[а-яё ]+уверенности|идентификац|не доказывает|трактовк|независим[а-яё ]{0,18}источник|профиль|точк[ау] на карте/i, voiceId + '/' + question.id);
    }
  }
});

test('a sensitive answer refused under pressure can be asked again after the conversation recovers', () => {
  const app = game();
  const person = app.caseData.suspects[0];
  person.voiceId = 'analytic';
  app.state.activeSuspect = person.id;
  app.state.rapport[person.id] = 2;
  app.state.approach = 'pressure';
  app.askQuestion('private');
  assert.ok(!app.state.askedQuestions[person.id].includes('private'), 'a refusal must not consume the answer');
  assert.equal(app.state.transcripts[person.id].at(-1).kind, 'deferred');
  assert.ok(!app.state.transcripts[person.id].at(-1).text.includes(person.privateStake));
  app.state.approach = 'precise';
  app.askQuestion('personal');
  assert.equal(app.interviewQuestions(person).find(item => item.id === 'private').locked, false);
  app.askQuestion('private');
  assert.ok(app.state.askedQuestions[person.id].includes('private'));
  const claim = collectTestimony(person, app.state, app.interviewQuestions(person)).find(item => item.id === 'private');
  assert.equal(claim.quote, app.state.transcripts[person.id].at(-1).text);
});

test('later answers remember an acknowledged receipt while preserving the first transcript', () => {
  const app = game();
  const person = app.caseData.suspects.find(item => item.isCulprit);
  app.state.activeSuspect = person.id;
  app.state.approach = 'precise';
  app.askQuestion('method');
  const first = collectTestimony(person, app.state, app.interviewQuestions(person))[0].quote;
  discover(app, 'field-trace');
  discover(app, 'field-identity');
  app.presentEvidence('field-identity');
  const later = app.interviewQuestions(person).find(item => item.id === 'method').answer;
  assert.notEqual(later, first, 'showing the receipt must change the conversation context');
  assert.match(later, /получ|забира|подпис/i);
  assert.equal(collectTestimony(person, app.state, app.interviewQuestions(person))[0].quote, first);
});

test('a witness confronted with an explicit alibi cannot rewrite it as a statement about a phone', () => {
  const person = { id: 'p', name: 'Мария Тихова', firstName: 'Мария', gender: 'female', voiceId: 'reserved' };
  const result = evaluateComparison(person, { topic: 'where', quote: 'Я весь вечер была дома.' },
    { id: 'field-corroboration', content: 'Мария Тихова находится у двери в критическое окно.' }, 'time');
  assert.equal(result.status, 'clarified');
  assert.doesNotMatch(result.reply, /маршрут[а-яё ]+телефон|механизм|отдельные вопросы|сохраните обе формулировки/i);
});

test('legacy question wording still identifies the original saved quote', () => {
  const app = game();
  const person = app.caseData.suspects[0];
  app.state.transcripts[person.id] = [
    { speaker: 'Детектив', text: 'Расскажите о вашем вечере после смены.' },
    { speaker: person.name, text: 'Я была дома. Больше пока ничего не скажу.' },
  ];
  const claims = collectTestimony(person, app.state, app.interviewQuestions(person));
  assert.equal(claims.find(item => item.id === 'where').quote, 'Я была дома. Больше пока ничего не скажу.');
});

test('the detective speaks in the selected tone and each phrasing keeps its topic after reload', () => {
  const utterances = new Set();
  for (const tone of ['calm', 'precise', 'pressure', 'provocative']) {
    const app = game();
    const person = app.caseData.suspects[0];
    app.state.approach = tone;
    app.askQuestion('where');
    const question = app.state.transcripts[person.id].find(line => line.speaker === 'Детектив');
    utterances.add(question.text);
    app.state = app.restoreCaseState(app.caseData, app.state);
    const claim = collectTestimony(person, app.state, app.interviewQuestions(person))[0];
    assert.equal(claim.topic, 'where');
    assert.ok(claim.quote);
  }
  assert.equal(utterances.size, 4);
});

test('a document shown before the first alibi does not create an imaginary previous denial', () => {
  const app = game();
  const person = app.caseData.suspects.find(item => item.isCulprit);
  app.state.activeSuspect = person.id;
  for (const id of ['field-trace', 'field-identity', 'field-corroboration']) discover(app, id);
  app.presentEvidence('field-corroboration');
  app.askQuestion('where');
  assert.doesNotMatch(app.state.transcripts[person.id].at(-1).text, /вначале|в первый раз|сначала|соврал|солгал|сказал[а]? другое/i);
});

test('seeing a document in an unsuitable comparison is not an admission and does not block a direct question', () => {
  const app = game();
  const person = app.caseData.suspects.find(item => item.isCulprit);
  app.state.activeSuspect = person.id;
  app.askQuestion('where');
  discover(app, 'field-trace');
  discover(app, 'field-identity');
  app.compareTestimony('where', 'field-identity', 'time');
  const before = app.interviewQuestions(person).find(item => item.id === 'method').answer;
  assert.doesNotMatch(before, /подпись моя|я её признал/i);
  app.presentEvidence('field-identity');
  const after = app.interviewQuestions(person).find(item => item.id === 'method').answer;
  assert.match(after, /подпис|получ/i);
  app.state = app.restoreCaseState(app.caseData, app.state);
  assert.equal(app.interviewQuestions(person).find(item => item.id === 'method').answer, after);
});

test('a sensory follow-up opens only after the detail and never invents an identification', () => {
  const app = game();
  const person = app.caseData.suspects[0];
  person.detail = 'фигура без верхней одежды у служебного входа';
  assert.equal(app.interviewQuestions(person).find(item => item.id === 'detail-source')?.locked, true);
  app.askQuestion('detail');
  const followup = app.interviewQuestions(person).find(item => item.id === 'detail-source');
  assert.equal(followup.locked, false);
  assert.match(followup.answer, /лиц|узна|кто/i);
  assert.ok(!app.caseData.suspects.some(other => followup.answer.includes(other.name)));
});

test('a woman speaks about the disclosed personal interest in her own grammatical voice', () => {
  const person = { name: 'Мария Тихова', gender: 'female', voiceId: 'reserved' };
  const source = { id: 'field-motive', content: 'Мария Тихова. Прямо описан интерес: защита профессиональной репутации.' };
  const answer = documentSpeech(person, source).text;
  assert.match(answer, /писала/);
  assert.doesNotMatch(answer, /я (боялся|был уверен|рассчитывал|хотел)[ .]/i);
});

test('an access answer agrees with the named access group rather than granting every witness a pass', () => {
  const app = game();
  const register = app.caseData.evidence.find(item => item.id === 'ev-access').content;
  for (const person of app.caseData.suspects) {
    if (register.includes(person.name)) continue;
    const answer = app.interviewQuestions(person).find(item => item.id === 'method').answer;
    assert.match(answer, /нет|нельзя|не могу|не захожу/i, person.name);
  }
});
