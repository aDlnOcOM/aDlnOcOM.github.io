/** Память беседы, реакции на тон и проверка связи источника с конкретным ответом. */
import { documentSpeech } from './dialogue.js';
import { characterVoice, conversationAffect } from './character.js';
export const CONVERSATION_TONES = [
  { id: 'calm', label: 'Мягко', seconds: 5, noise: 0 },
  { id: 'precise', label: 'Профессионально', seconds: 5, noise: 0 },
  { id: 'pressure', label: 'Жёстко', seconds: 15, noise: 3 },
  { id: 'provocative', label: 'Провокационно', seconds: 15, noise: 4 },
];

export const COMPARISON_ANGLES = [['time', 'Время и маршрут'], ['access', 'Доступ и предмет'], ['motive', 'Личный интерес'], ['limits', 'Границы вывода']];

// Темперамент влияет на общение, но не используется как признак виновности.
export function toneReaction(person, approach) {
  const voice = person.voiceId || person.personalityId;
  const tone = CONVERSATION_TONES.find(item => item.id === approach) || CONVERSATION_TONES[1];
  const factual = ['analytic', 'controller', 'reserved'].includes(voice);
  const delta = tone.id === 'precise' ? (factual ? 1 : 0)
    : tone.id === 'calm' ? (factual ? 0 : 1)
      : tone.id === 'pressure' ? (voice === 'anxious' ? -2 : -1)
        : (voice === 'controller' || voice === 'performer' ? 0 : -1);
  const gestures = {
    analytic: ['откладывает телефон экраном вниз.', 'сдвигает телефон к себе и не поднимает глаз.'],
    controller: ['опускает скрещённые руки.', 'отодвигается от стола.'],
    performer: ['наклоняется вперёд и отвечает тише.', 'обрывает фразу и поджимает губы.'],
    anxious: ['разжимает пальцы.', 'теребит край рукава. Перед ответом — пауза.'],
    adaptive: ['смотрит на вас, не отводя глаз.', 'поправляет рукав, не глядя на вас.'],
    reserved: ['поднимает взгляд.', 'складывает руки под столом.'],
  };
  const observation = person.firstName + ' ' + (gestures[voice] || gestures.reserved)[delta < 0 ? 1 : 0];
  return { ...tone, delta, observation };
}

export function conversationMemory(state, personId) {
  state.conversationMemory ||= {};
  state.conversationMemory[personId] ||= { repaired: false, bluffed: false, creditedSources: [] };
  state.conversationMemory[personId].creditedSources ||= [];
  return state.conversationMemory[personId];
}

// Старые сохранения восстанавливают цитаты по тексту вопроса; новые содержат явный идентификатор темы.
export function collectTestimony(person, state, questions) {
  const lines = state.transcripts[person.id] || [];
  const result = new Map();
  let pending = null;
  for (const line of lines) {
    if (line.speaker === 'Детектив') pending = questions.find(question => question.id === line.topic || question.question === line.text || question.legacyQuestions?.includes(line.text)) || null;
    else if (line.speaker === person.name && !['clarification', 'opening', 'deferred', 'exchange'].includes(line.kind)) {
      const topic = line.topic || pending?.id;
      if (topic && !result.has(topic)) result.set(topic, {
        id: topic, topic, quote: line.text, question: questions.find(question => question.id === topic)?.question || 'Ранее данный ответ',
      });
      pending = null;
    } else if (line.speaker === person.name) pending = null;
  }
  return [...result.values()];
}

export function comparisonKey(personId, claimId, evidenceId, angle) {
  return JSON.stringify([personId, claimId, evidenceId, angle]);
}

// Правила называют границы открытого источника. Не читают скрытую истину, relevant или ответ отчёта.
const SOURCE_RULES = {
  'field-corroboration': { angles: ['time', 'access'], topics: ['where', 'timeline', 'method', 'field-account', 'independent'] },
  'field-identity': { angles: ['access'], topics: ['method', 'field-account'] },
  'field-motive': { angles: ['motive'], topics: ['relation', 'private'] },
  'field-exclusion': { angles: ['time'], topics: ['where', 'timeline', 'independent'] },
  'ev-routine-gap': { angles: ['time'], topics: ['where', 'timeline'] },
  'ev-ledger-chain': { angles: ['motive', 'access'], topics: ['relation', 'private', 'method'] },
};

function comparisonResult(person, claim, evidence, angle) {
  if (evidence.id === 'field-decoy') return {
    status: 'unverified', label: 'Обвинение требует проверки',
    explanation: 'У анонимного пакета ещё не установлены происхождение и связь даты с событием.',
  };
  const rule = SOURCE_RULES[evidence.id];
  const named = evidence.content.toLocaleLowerCase('ru').includes(person.name.toLocaleLowerCase('ru'));
  if (!rule || angle === 'limits') return {
    status: 'context', label: 'Границы источника обсуждены',
    explanation: 'Документ сохранён рядом с ответом. Для противоречия нужна точная связь человека, времени и утверждения.',
  };
  if (!rule.angles.includes(angle) || !rule.topics.includes(claim.topic)) return {
    status: 'different-question', label: 'Источник проверяет другой вопрос',
    explanation: 'Выбранная цитата, сторона проверки и документ относятся к разным утверждениям. ' +
      (rule.angles.includes('motive') ? 'Этот материал помогает обсуждать личный интерес или финансовую связь.' : rule.angles.includes('access') && !rule.angles.includes('time') ? 'Этот материал устанавливает получение предмета, а не непрерывный маршрут.' : 'Эта запись проверяет время и маршрут; она не устанавливает мотив.'),
  };
  if (!named) return {
    status: 'unlinked', label: 'Не хватает личной привязки',
    explanation: 'Совпадение темы ещё не связывает этот источник с выбранным собеседником.',
  };
  return {
    status: 'clarified', label: 'Уточнение рассказа записано',
    explanation: 'Первый ответ, документ и новая формулировка сохранены вместе. Это уточнение показаний; механизм и мотив проверяются самостоятельно.',
  };
}

export function evaluateComparison(person, claim, evidence, angle, context = {}) {
  const result = comparisonResult(person, claim, evidence, angle);
  const speech = documentSpeech(person, evidence, { ...context, topic: claim.topic, status: result.status });
  return { ...result, reply: speech.text, acknowledges: speech.acknowledges };
}

// Блеф отмечен как заявление игрока; реакция не зависит от виновности и не раскрывает скрытых фактов.
export function bluffReply(person, state = { transcripts: {} }) {
  if (conversationAffect(person, state).strain >= 3) return 'Теперь ещё и свидетель. Я уже не понимаю, вы хотите меня выслушать или только напугать.';
  const focus = characterVoice(person).focus;
  if (focus === 'ordered') return 'Где он стоял? В какое время? Я хочу понять, о чём речь.';
  if (focus === 'relational') return 'Кто вам это рассказал? Этот человек знает, что вы сейчас со мной говорите?';
  if (focus === 'associative') return (state.transcripts[person.id] || []).some(line => line.topic)
    ? 'И вы только теперь об этом говорите? Что он видел-то?'
    : 'Вы ещё меня ни о чём не спросили, а уже свидетель. Что он видел?';
  return 'Что именно он видел? Говорите прямо.';
}
