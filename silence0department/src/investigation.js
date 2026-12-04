import { axes, candidates, clock, difficulties, generateCase, parseSeed } from './casebook.js';
import { dispatches, methodSources } from './reconstruction.js';

export const roomName = (data, id) => data.locations.find(room => room.id === id)?.name ?? '';
export const personBy = (data, id) => data.suspects.find(person => person.id === id);
export const clueBy = (data, id) => data.clues.find(clue => clue.id === id);
export const statement = (data, person) => data.edition === 2
  ? '«В ' + clock(data.crime.time) + ' у меня был пост „' + roomName(data, person.alibi) + '“. За полчаса до этого моя отметка стоит у поста „' + roomName(data, person.route) + '“».'
  : '«За полчаса до происшествия мой пост — ' + roomName(data, person.claim) + '. Посмотрите сменную ведомость».';

export function testimonyOn(data, person, clue) {
  if (clue.subject === person.id) return person.secret.quote + ' ' + person.secret.check;
  const colleague = personBy(data, person.contact).name;
  if (clue.subject) return '«Впервые вижу эту вещь. Спросите, чьё имя написано на обороте».';
  if (clue.axis === 'route') return '«Мой пост перед происшествием — ' + roomName(data, person.route) +
    '. ' + (person.route === clue.value ? 'Через него проходили и другие. В ведомости есть их имена».' : 'Другой проход с моего места даже не виден».');
  if (clue.axis === 'access') return '«Наш сменный знак — ' + person.access + '. ' +
    (person.access === clue.value ? 'Он общий для группы. Кто забрал предмет, по одному знаку я не скажу».' : 'На нашей выдаче был другой знак. Это можно сверить с карточкой».');
  if (clue.axis === 'interest') return '«Мой участок — ' + person.interest + '. Что меня тогда волновало? Вот моя запись: „' +
    person.concern + '“ Спросите ещё у коллеги по смене — ' + colleague + '».';
  return '«Эту запись лучше сверять с тем, кто её составил. Моя собственная отметка сохранилась в журнале смены».';
}

export function emptyState() {
  return { found: [], interviews: {}, links: [], moves: [], choice: null, first: null, outcome: null };
}

export function evaluateReport(data, state, report) {
  const ids = Array.isArray(report.proof) ? report.proof : [];
  const chosen = [...new Set(ids)].map(id => clueBy(data, id)).filter(Boolean);
  if (!report.person || !report.motive || !['sealed', 'public'].includes(report.filing)) return 'Укажите фигуранта, мотив и порядок передачи дела.';
  if (ids.length !== 3 || chosen.some(c => !state.found.includes(c.id)) || chosen.length !== 3 || !axes.every(axis => chosen.some(c => c.axis === axis))) {
    return 'Приложите три независимых основания. Одно устанавливает маршрут, второе — кто мог получить предмет, третье — причину поступка.';
  }
  const people = candidates(data, chosen);
  if (data.edition === 2 && (!methodSources.includes(report.methodProof) || !state.found.includes(report.methodProof))) {
    return 'Для реконструкции приложите осмотр, выписку или независимое показание о способе преступления.';
  }
  if (data.edition === 2 && report.method !== data.crime.method) {
    return 'Выбранный способ расходится с приложенным материалом. Перечитайте наблюдение и уточните реконструкцию.';
  }
  if (people.length !== 1 || people[0].id !== report.person || report.motive !== data.crime.motive) {
    return 'Версия возвращена. Сопоставьте отметки выбранного человека с приложениями и проверьте, чей интерес объясняет поступок.';
  }
  return '';
}

export function advance(data, state, move) {
  if (!move || typeof move !== 'object' || state.outcome) return false;
  if (data.edition === 2 && !state.first && move.type !== 'depart') return false;
  const person = personBy(data, move.person);
  const interview = state.interviews[move.person];
  const clue = clueBy(data, move.id);
  switch (move.type) {
    case 'depart':
      if (data.edition !== 2 || state.first || !Object.hasOwn(dispatches, move.channel)) return false;
      state.first = move.channel;
      state.found.push('first-' + move.channel);
      break;
    case 'decide':
      if (!state.found.length || state.choice !== null || ![0, 1].includes(move.choice)) return false;
      state.choice = move.choice;
      state.found.push('attachment-' + move.choice);
      break;
    case 'open':
      if (!clue || clue.priority || clue.decision !== undefined || state.found.includes(clue.id)) return false;
      if (clue.witness && !state.interviews[clue.witness]?.topics.includes('alibi')) return false;
      state.found.push(clue.id);
      break;
    case 'meet':
      if (!person || interview || !['private', 'formal'].includes(move.mode)) return false;
      state.interviews[person.id] = { mode: move.mode, topics: [] };
      break;
    case 'ask':
      if (!person || !interview || interview.topics.includes(move.topic)) return false;
      if (!['alibi', 'secret', 'relationship', 'check'].includes(move.topic)) return false;
      if (move.topic === 'secret' && interview.mode === 'formal' && !interview.topics.includes('relationship')
        && !state.found.includes('private-' + person.id)) return false;
      if (move.topic === 'check' && !interview.topics.includes('alibi')) return false;
      interview.topics.push(move.topic);
      break;
    case 'present':
      if (data.edition !== 2 || !person || !interview || !clue || !state.found.includes(clue.id) ||
        interview.presented?.includes(clue.id)) return false;
      (interview.presented ??= []).push(clue.id);
      if (clue.subject === person.id && !interview.topics.includes('secret')) interview.topics.push('secret');
      break;
    case 'link': {
      if (!state.found.includes(move.a) || !state.found.includes(move.b) || move.a === move.b
        || !['Связь', 'Расхождение'].includes(move.label)) return false;
      const same = state.links.some(l => [l.a, l.b].includes(move.a) && [l.a, l.b].includes(move.b) && l.label === move.label);
      if (same) return false;
      state.links.push({ a: move.a, b: move.b, label: move.label });
      break;
    }
    case 'report':
      if (evaluateReport(data, state, move)) return false;
      state.outcome = { person: move.person, motive: move.motive, proof: move.proof, filing: move.filing };
      if (data.edition === 2) Object.assign(state.outcome, {method: move.method, methodProof: move.methodProof});
      break;
    default: return false;
  }
  state.moves.push(move);
  return true;
}

const prefix = 'quiet-department.desk.v1.';
const currentKey = prefix + 'current';
const fileKey = (seed, difficulty) => prefix + 'case.' + seed + '.' + difficulty;
export const notesKey = 'quiet-department.notes.v1';
export function saveFile(storage, data, state) {
  const record = { seed: data.seed, edition: data.edition ?? 1, difficulty: data.difficulty, title: data.title, closed: Boolean(state.outcome), updated: Date.now(), moves: state.moves };
  storage.setItem(fileKey(data.seed, data.difficulty), JSON.stringify(record));
  storage.setItem(currentKey, JSON.stringify([data.seed, data.difficulty]));
}
function readItem(storage, key) {
  try { return JSON.parse(storage.getItem(key)); } catch { return null; }
}
export function readCurrent(storage) {
  const ref = readItem(storage, currentKey);
  return Array.isArray(ref) && Number.isInteger(ref[0]) && ref[0] >= 0 && ref[0] <= 0xffffffff && Object.hasOwn(difficulties, ref[1]) ? ref : null;
}
export function openFile(storage, seed, difficulty) {
  const number = parseSeed(seed);
  const record = readItem(storage, fileKey(number, difficulty));
  const edition = record && Array.isArray(record.moves) && record.edition !== 2 ? 1 : 2;
  const data = generateCase(number, difficulty, edition);
  return { data, state: readProgress(storage, data) };
}
export function readProgress(storage, data) {
  const state = emptyState();
  const record = readItem(storage, fileKey(data.seed, data.difficulty));
  if (Array.isArray(record?.moves)) for (const move of record.moves) advance(data, state, move);
  return state;
}
export function listFiles(storage) {
  const entries = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key?.startsWith(prefix + 'case.')) continue;
    const entry = readItem(storage, key);
    if (entry && Number.isInteger(entry.seed) && Object.hasOwn(difficulties, entry.difficulty) && key === fileKey(entry.seed, entry.difficulty)) entries.push(entry);
  }
  return entries.sort((a, b) => b.updated - a.updated);
}
export function freshSeed(existing, random = () => crypto.getRandomValues(new Uint32Array(1))[0]) {
  const used = new Set(existing.map(file => file.seed));
  let seed = random() >>> 0;
  while (used.has(seed)) seed = (seed + 1) >>> 0;
  return seed;
}
