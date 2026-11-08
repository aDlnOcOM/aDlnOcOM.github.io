/** Память беседы, реакции на тон и проверка связи источника с конкретным ответом. */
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
  const observation = delta > 0 ? person.firstName + ' отвечает свободнее: выбранный тон помогает удержать разговор.'
    : delta < 0 ? person.firstName + ' замыкается и тщательнее выбирает слова.'
      : person.firstName + ' сохраняет прежнюю дистанцию.';
  const preface = tone.id === 'pressure' ? 'Я отвечу, но не превращайте вопрос в готовое обвинение. '
    : tone.id === 'provocative' ? 'Уточните, что именно вы утверждаете. '
      : tone.id === 'precise' && factual ? 'Так вопрос понятнее. ' : '';
  return { ...tone, delta, observation, preface };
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
    if (line.speaker === 'Детектив') pending = questions.find(question => question.question === line.text) || null;
    else if (line.speaker === person.name && line.kind !== 'clarification') {
      const topic = line.topic || pending?.id;
      if (topic && !result.has(topic)) result.set(topic, {
        id: topic, topic, quote: line.text, question: questions.find(question => question.id === topic)?.question || 'Ранее данный ответ',
      });
      pending = null;
    }
  }
  return [...result.values()];
}

export function comparisonKey(personId, claimId, evidenceId, angle) {
  return JSON.stringify([personId, claimId, evidenceId, angle]);
}

// Правила называют границы открытого источника. Не читают скрытую истину, relevant или ответ отчёта.
const SOURCE_RULES = {
  'field-corroboration': { angles: ['time', 'access'], topics: ['where', 'timeline', 'method', 'field-account', 'independent'],
    reply: 'Это оригинал записи. Мой первый рассказ был неполным: нельзя было подменять мой маршрут маршрутом телефона. Сохраните обе формулировки. Конкретные действия в эти минуты и их причина — отдельные вопросы.' },
  'field-identity': { angles: ['access'], topics: ['method', 'field-account'],
    reply: 'Получение предмета подтверждаю. Раньше речь шла об общем доступе, без уточнения моего собственного получения. Но между выдачей и событием есть промежуток — проверьте, у кого предмет был тогда.' },
  'field-motive': { angles: ['motive'], topics: ['relation', 'private'],
    reply: 'В переписке действительно есть мой личный интерес. Первый ответ не объяснял его целиком. Сам интерес не подтверждает ни присутствие, ни способ действия; эти части нужно проверить отдельно.' },
  'field-exclusion': { angles: ['time'], topics: ['where', 'timeline', 'independent'],
    reply: 'Эта запись позволяет проверить мой маршрут в критическое окно. В первом ответе остался за кадром другой проступок. Не прошу принимать мой рассказ без проверки: сохраните исходную запись и уточнение вместе.' },
  'ev-routine-gap': { angles: ['time'], topics: ['where', 'timeline'],
    reply: 'Запись помогает уточнить маршрут. В памяти привычный распорядок смешался с этим вечером. Не заменяйте отдельную отметку непрерывным алиби: оставшийся интервал всё ещё требует проверки.' },
  'ev-ledger-chain': { angles: ['motive', 'access'], topics: ['relation', 'private', 'method'],
    reply: 'Эту финансовую связь стоит записать отдельно от нашего конфликта. Сумма и дата описывают операцию; цель и фактического распорядителя нужно установить по другому источнику.' },
};

export function evaluateComparison(person, claim, evidence, angle) {
  if (evidence.id === 'field-decoy') return {
    status: 'unverified', label: 'Обвинение требует проверки',
    explanation: 'У анонимного пакета ещё не установлены происхождение и связь даты с событием.',
    reply: 'Сначала проверьте, кто составил этот пакет и к какому времени относится подпись. Я не могу отвечать за чужое толкование старой бумаги.',
  };
  const rule = SOURCE_RULES[evidence.id];
  const named = evidence.content.toLocaleLowerCase('ru').includes(person.name.toLocaleLowerCase('ru'));
  if (!rule || angle === 'limits') return {
    status: 'context', label: 'Границы источника обсуждены',
    explanation: 'Документ сохранён рядом с ответом. Для противоречия нужна точная связь человека, времени и утверждения.',
    reply: named ? 'Имя в документе есть. Уточните, какой именно мой ответ он проверяет и что источник действительно устанавливает.'
      : 'В этом источнике пока нет прямой привязки ко мне. Проверьте, относится ли он к человеку, общему устройству или другой истории.',
  };
  if (!rule.angles.includes(angle) || !rule.topics.includes(claim.topic)) return {
    status: 'different-question', label: 'Источник проверяет другой вопрос',
    explanation: 'Выбранная цитата, сторона проверки и документ относятся к разным утверждениям. ' +
      (rule.angles.includes('motive') ? 'Этот материал помогает обсуждать личный интерес или финансовую связь.' : rule.angles.includes('access') && !rule.angles.includes('time') ? 'Этот материал устанавливает получение предмета, а не непрерывный маршрут.' : 'Эта запись проверяет время и маршрут; она не устанавливает мотив.'),
    reply: 'Вопрос был об одном, а запись касается другого. Сохраните её, но сначала отделите время, доступ и личный интерес.',
  };
  if (!named) return {
    status: 'unlinked', label: 'Не хватает личной привязки',
    explanation: 'Совпадение темы ещё не связывает этот источник с выбранным собеседником.',
    reply: 'Сама запись может быть важна. Покажите, что связывает её именно со мной, прежде чем менять мой рассказ.',
  };
  return {
    status: 'clarified', label: 'Уточнение рассказа записано',
    explanation: 'Первый ответ, документ и новая формулировка сохранены вместе. Это уточнение показаний; механизм и мотив проверяются самостоятельно.',
    reply: rule.reply,
  };
}

// Блеф отмечен как заявление игрока; реакция не зависит от виновности и не раскрывает скрытых фактов.
export function bluffReply(person) {
  const voice = person.voiceId || person.personalityId;
  if (voice === 'anxious') return 'Свидетель? Я боюсь, что вы уже всё решили. Могу повторить то, что поддаётся проверке: ' + person.routine + '. Начните с этого, а не с моей реакции.';
  if (voice === 'performer') return 'Вы ждёте, что я вздрогну? Покажите, что человек видел лично. Описание чужого телефона или куртки — ещё не описание меня.';
  if (voice === 'controller' || voice === 'analytic') return 'Назовите источник и время наблюдения. Пока это ваше утверждение, а не предъявленное свидетельство. Оригинал можно обсудить по пунктам.';
  return 'Я отвечу на конкретный источник. Слова о свидетеле без его рассказа не позволяют ни подтвердить, ни опровергнуть визит.';
}
