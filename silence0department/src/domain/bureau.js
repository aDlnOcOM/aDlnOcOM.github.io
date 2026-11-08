/** Карьера бюро: завершённые истории, отложенные дела и разнообразные поручения. Без DOM и хранилища. */
import { generateCase } from './generator.js';
import detective from './engine.js';
import { hashSeed } from '../core/utils.js';

export const BUREAU_STORAGE = 'quiet-department.bureau.v1';
export const SHELF_LIMIT = 8;

// Идентичный повтор не становится новым достижением; сложность входит в код самой истории.
export function caseIdentity(data) {
  return JSON.stringify([data.seed.toUpperCase(), data.difficultyKey, data.requestedKind || 'auto', 'v5']);
}

export function emptyBureau() {
  return { version: 1, history: [], suspended: [], offerNonce: 0, difficulty: 'detective', includeTimed: false };
}

// Повреждённая запись не ломает текущую игру; неизвестные версии не переинтерпретируются.
export function parseBureau(raw) {
  try {
    const value = JSON.parse(raw);
    if (value?.version !== 1) return emptyBureau();
    const kinds = new Set(['auto', ...detective.PROFILES.map(item => item.id)]);
    const valid = item => item && typeof item.key === 'string' && typeof item.seed === 'string' && item.seed.length > 0 &&
      ['tutorial', 'observer', 'detective', 'inspector'].includes(item.difficultyKey) && kinds.has(item.caseKind);
    const number = value => Number.isFinite(value) && value >= 0 ? value : 0;
    const text = (value, fallback) => typeof value === 'string' ? value : fallback;
    const clean = item => ({
      ...item, key: caseIdentity({ seed: item.seed, difficultyKey: item.difficultyKey, requestedKind: item.caseKind }),
      title: text(item.title, 'Частное расследование'), label: text(item.label, 'Дело бюро'),
    });
    return {
      ...emptyBureau(),
      history: Array.isArray(value.history) ? value.history.filter(item => valid(item) && ['solved', 'dead'].includes(item.outcome)).map(item => ({
        ...clean(item), at: number(item.at), findings: number(item.findings), analysis: number(item.analysis), people: number(item.people), comparisons: number(item.comparisons),
        distinctions: Array.isArray(item.distinctions) ? item.distinctions.filter(id => ['fairness', 'guardian', 'discretion', 'analyst', 'interviewer'].includes(id)) : [],
        reflection: text(item.reflection, 'Материалы расследования сохранены в практике бюро.'),
      })) : [],
      suspended: Array.isArray(value.suspended) ? value.suspended.filter(item => valid(item) && item.state && !item.state.outcome &&
        Array.isArray(item.state.field?.found) && Array.isArray(item.state.solvedPuzzles) &&
        (!item.timed || Number.isFinite(item.state.pressure?.deadlineAt))).map(clean) : [],
      offerNonce: Number.isSafeInteger(value.offerNonce) && value.offerNonce >= 0 ? value.offerNonce : 0,
      difficulty: ['observer', 'detective', 'inspector'].includes(value.difficulty) ? value.difficulty : 'detective',
      includeTimed: value.includeTimed === true,
    };
  } catch {
    return emptyBureau();
  }
}

// Снимок хранит исходные абсолютные сроки. Полка не даёт отсрочку в охоте наёмника.
export function snapshotCase(data, state, now = Date.now()) {
  return {
    key: caseIdentity(data), seed: data.seed, difficultyKey: data.difficultyKey,
    caseKind: data.requestedKind || 'auto', title: data.title, label: data.profile.label,
    timed: Boolean(data.profile.timed), savedAt: now,
    state: JSON.parse(JSON.stringify(state)),
  };
}

// Итог описывает сделанную работу, не поощряет ожидание, скорость или повторное накопление очков.
export function outcomeRecord(data, state, now = Date.now()) {
  if (!state.outcome) return null;
  const solved = state.outcome.kind === 'solved';
  return {
    key: caseIdentity(data), seed: data.seed, difficultyKey: data.difficultyKey,
    caseKind: data.requestedKind || 'auto', title: data.title, number: data.number,
    profile: data.profile.id, label: data.profile.label, setting: data.setting?.label || data.sector,
    outcome: solved ? 'solved' : 'dead', at: state.outcome.at || now,
    findings: state.field.found.length, analysis: state.solvedPuzzles.length,
    people: Object.values(state.askedQuestions).filter(questions => questions.length).length,
    comparisons: (state.comparisons || []).filter(item => item.status === 'clarified').length,
    distinctions: solved ? [
      ...(state.decisions.leads.anonymous === 'excluded' ? ['fairness'] : []),
      ...(state.decisions.witness === 'protected' ? ['guardian'] : []),
      ...(state.decisions.client !== 'disclosed' ? ['discretion'] : []),
      ...(state.solvedPuzzles.length >= 3 ? ['analyst'] : []),
      ...((state.comparisons || []).some(item => item.status === 'clarified') ? ['interviewer'] : []),
    ] : [],
    reflection: solved
      ? 'Независимые источники связали исполнителя, механизм и время. ' + (state.decisions.leads.anonymous === 'excluded' ? 'Анонимное обвинение проверено и снято.' : 'У анонимной линии осталось отдельное объяснение.')
      : 'Расследование оборвалось во время встречной охоты. Собранные находки остались в истории бюро.',
  };
}

// Лучший итог заменяет прежний для того же кода. Неудачный повтор не стирает доказанное дело.
export function rememberOutcome(bureau, record) {
  if (!record) return bureau;
  const previous = bureau.history.find(item => item.key === record.key);
  if (previous?.outcome === 'solved' && record.outcome !== 'solved') return bureau;
  const next = previous?.outcome === 'solved' ? {
    ...previous,
    distinctions: [...new Set([...previous.distinctions, ...record.distinctions])],
    findings: Math.max(previous.findings, record.findings),
    analysis: Math.max(previous.analysis, record.analysis),
    people: Math.max(previous.people, record.people),
    comparisons: Math.max(previous.comparisons || 0, record.comparisons),
  } : record;
  if (previous && JSON.stringify(previous) === JSON.stringify(next)) return bureau;
  return { ...bureau, history: [next, ...bureau.history.filter(item => item.key !== record.key)].sort((a, b) => b.at - a.at) };
}

export function bureauSummary(bureau) {
  const solved = bureau.history.filter(item => item.outcome === 'solved');
  return {
    solved: solved.length,
    variety: new Set(solved.map(item => item.profile)).size,
    sources: solved.filter(item => item.distinctions.includes('guardian')).length,
    title: solved.length >= 10 ? 'Бюро с репутацией' : solved.length >= 3 ? 'Уверенная практика' : solved.length ? 'Первое имя в городе' : 'Начало частной практики',
  };
}

// Знаки мастерства объясняют, за какую работу получены; календарных серий и штрафов за перерыв нет.
export const DISTINCTIONS = [
  { id: 'first', title: 'Первое доказанное дело', description: 'Доведите одну историю до независимой доказательной цепи.' },
  { id: 'fairness', title: 'Чужое имя очищено', description: 'Проверьте и исключите анонимное обвинение в доказанном деле.' },
  { id: 'guardian', title: 'Источник в безопасности', description: 'Сохраните свидетеля и докажите основной эпизод.' },
  { id: 'discretion', title: 'Доверие бюро', description: 'Завершите дело, сохранив имена источников от заказчика.' },
  { id: 'analyst', title: 'Ручная проверка', description: 'Решите минимум три аналитические задачи в доказанном деле.' },
  { id: 'interviewer', title: 'Первая версия и уточнение', description: 'Сопоставьте реплику с подходящим источником и докажите дело.' },
  { id: 'range', title: 'Разные стороны города', description: 'Докажите дела трёх разных категорий.' },
];

export function earnedDistinctions(bureau) {
  const solved = bureau.history.filter(item => item.outcome === 'solved');
  return new Set([
    ...(solved.length ? ['first'] : []),
    ...solved.flatMap(item => item.distinctions),
    ...(new Set(solved.map(item => item.profile)).size >= 3 ? ['range'] : []),
  ]);
}

// Отбор использует публичную фабулу и прежние категории; скрытые виновник и мотив не читаются.
export function buildCaseOffers(bureau, current = null) {
  const recent = bureau.history.slice(0, 5);
  const token = hashSeed(JSON.stringify([bureau.offerNonce, bureau.difficulty, bureau.includeTimed, recent.map(item => item.key)]))().toString(36).toUpperCase();
  const kinds = detective.PROFILES.filter(profile => bureau.includeTimed || !profile.timed);
  const excluded = new Set([...bureau.history, ...bureau.suspended].map(item => item.key));
  if (current) excluded.add(caseIdentity(current));
  const candidates = Array.from({ length: 24 }, (_, index) => {
    const kind = kinds[index % kinds.length].id;
    const data = generateCase('БЮРО-' + token + '-' + index, bureau.difficulty, kind);
    return { data, score: hashSeed(token + index)() / 4294967296 + (recent.some(item => item.profile === data.profile.id) ? 0 : 8) +
      (recent.some(item => item.setting === data.setting.label) ? 0 : 3) +
      (current?.profile.id === data.profile.id ? 0 : 2) };
  }).filter(item => !excluded.has(caseIdentity(item.data)));
  const selected = [];
  while (selected.length < 3 && candidates.length) {
    candidates.sort((a, b) => {
      const score = item => item.score - selected.filter(data => data.profile.id === item.data.profile.id).length * 20 -
        selected.filter(data => data.archetype.id === item.data.archetype.id).length * 16 -
        selected.filter(data => data.scene.id === item.data.scene.id).length * 4;
      return score(b) - score(a);
    });
    selected.push(candidates.shift().data);
  }
  return selected;
}
