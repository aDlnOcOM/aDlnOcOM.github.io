/** Реплики из личного опыта: известные факты, границы откровенности и память признаний. */
import { formatClock, pastTense } from '../core/utils.js';
import { characterVoice, conversationAffect, personalRefusal } from './character.js';

const voiceOf = person => person.voiceId || person.personalityId;
const said = (person, variants) => variants[voiceOf(person)] || variants.reserved;

// Показанный документ ещё не означает признание: неудачное сопоставление ничего не переписывает.
export function acknowledgedSources(state, personId) {
  return new Set([
    ...(state.conversationMemory?.[personId]?.acknowledged || []),
    ...(state.comparisons || []).filter(item => item.personId === personId && item.status === 'clarified').map(item => item.evidenceId),
  ]);
}

export function rememberAcknowledgements(state, personId, ids = []) {
  state.conversationMemory ||= {};
  state.conversationMemory[personId] ||= {};
  const known = acknowledgedSources(state, personId);
  ids.forEach(id => known.add(id));
  state.conversationMemory[personId].acknowledged = [...known];
}

// Приветствие видно до первого вопроса и остаётся в протоколе после любого первого действия.
export function conversationOpening(person) {
  return characterVoice(person).opening;
}

export function ensureConversationStarted(state, person) {
  state.transcripts[person.id] ||= [];
  if (!state.transcripts[person.id].length) {
    state.transcripts[person.id].push({ speaker: person.name, kind: 'opening', text: conversationOpening(person) });
  }
  return state.transcripts[person.id];
}

// Слова о времени строятся из тех же данных, что и досье; генерация новых фактов здесь запрещена.
function alibiSpeech(person, affect) {
  const claim = person.alibiClaim;
  if (!claim) return 'Я ' + person.alibi.replace(/;.*$/, '.').replace(/^(Находился|Находилась|Был|Была)/, word => word.toLowerCase());
  const was = pastTense(person, 'был', 'была');
  const interval = claim.from === null ? '' : ` С ${formatClock(claim.from)} до ${formatClock(claim.until)}.`;
  const fact = `Я ${was} ${claim.place}.`;
  if (affect.guarded) return fact + interval;
  const focus = characterVoice(person).focus;
  if (focus === 'associative') return `Вспоминаю тот вечер — я ${was} ${claim.place}.${interval} Остальное пока не очень складывается.`;
  if (focus === 'relational') return fact + interval + ' Только я не за каждой минутой следил' + (person.gender === 'female' ? 'а' : '') + '.';
  return fact + interval;
}

const RELATIONSHIPS = {
  'острый деловой конфликт': 'Мы поссорились из-за работы. Разговаривали уже через силу.',
  'давнее знакомство': 'Давно знакомы. Раньше могли просто так позвонить, а последнее время — всё по делу.',
  'скрытая взаимная зависимость': 'У нас было одно общее дело. Друг без друга его не закончить, а вместе уже тяжело.',
  'непрозрачная финансовая связь': 'Между нами были деньги. И разговоры про них никогда хорошо не заканчивались.',
  'личная обида': 'Есть одна старая история. Вы вроде живёте дальше, а при встрече опять всё вспоминается.',
  'контакт через посредника': 'Мы почти не общались напрямую. Обычно через другого человека.',
};

// Развёрнутый и сдержанный рассказ содержат одно наблюдение, а не разные подсказки к виновности.
const DETAILS = {
  'запах мокрой шерсти в коридоре': {
    plain: 'В коридоре пахло мокрой шерстью. Ещё подумалось: кто здесь так промок?',
    tight: 'Запах мокрой шерсти в коридоре. Больше про это не знаю.',
    wandering: 'Запах почему-то запомнился. Мокрая шерсть, как от пальто после дождя. Это в коридоре было.',
  },
  'дважды погасший индикатор камеры': {
    plain: 'Лампочка на камере два раза погасла. Я на неё смотрю обычно, когда прохожу.',
    tight: 'На камере дважды погасла лампочка.',
    wandering: 'Я всё смотрю на эту лампочку на камере. Светится, гаснет. В тот вечер два раза погасла.',
  },
  'несовпадение цвета папки и точно названного номера кабинета': {
    plain: 'Папку помню. Цвет не тот, хотя номер кабинета на ней был правильный.',
    tight: 'На папке правильный номер кабинета. А цвет другой.',
    wandering: 'Папка всё перед глазами. Вроде бы не та — цвет другой. Но номер кабинета на ней был правильный.',
  },
  'песня, которой не было в программе вечера': {
    plain: 'Заиграла песня, которой в программе не было. Вот она почему-то запомнилась.',
    tight: 'Песня играла не по программе.',
    wandering: 'Песня всё потом в голове крутилась. Её ведь в программе не было, а она почему-то заиграла.',
  },
  'короткий металлический удар за служебной стеной': {
    plain: 'За служебной стеной что-то коротко звякнуло. Один раз. Больше не слышно было.',
    tight: 'За служебной стеной был короткий металлический удар. Один.',
    wandering: 'Звякнуло за служебной стеной. Такой металлический звук, короткий. Я всё его вспоминаю. Но был он только раз.',
  },
  'фигура без верхней одежды у служебного входа': {
    plain: 'У служебного входа кто-то стоял без верхней одежды. Лица не было видно.',
    tight: 'Кто-то без верхней одежды у служебного входа. Лица не видно.',
    wandering: 'У входа стоял человек без верхней одежды. У служебного. Я всё пытаюсь вспомнить лицо, но не получается.',
  },
};

function detailSpeech(person, affect) {
  const variants = DETAILS[person.detail];
  if (affect.guarded) return variants.tight;
  return characterVoice(person).focus === 'associative' ? variants.wandering : variants.plain;
}

// Разные манеры меняют длину и фокус ответа, а не добавляют ко всем фразам один префикс.
function ordinaryAnswers(state, person, affect) {
  const known = acknowledgedSources(state, person.id);
  const relation = RELATIONSHIPS[person.relationship];
  const admittedVisit = known.has('field-corroboration');
  const admittedItem = known.has('field-identity');
  return {
    where: admittedVisit
      ? `Я ${pastTense(person, 'был', 'была')} у служебной двери. Вы видели запись, там я.`
      : alibiSpeech(person, affect),
    relation: known.has('field-motive')
      ? 'Вы читали переписку. Мне стыдно за то, что я там пишу. Но отношения были сложнее, чем одно письмо.'
      : affect.guarded ? relation + ' Остальное не сейчас.' : relation,
    detail: detailSpeech(person, affect),
    method: admittedItem
      ? `Я ${pastTense(person, 'получал', 'получала')} эту упаковку. Подпись моя, я её ${pastTense(person, 'признал', 'признала')}.`
      : !person.serviceAccess ? said(person, {
        controller: 'Нет, своего доступа у меня нет. Кто-то должен открыть.',
        performer: 'Нет. Меня туда так просто не пустят. Только если кто-то откроет.',
        anxious: 'Нет, мне нельзя туда просто так заходить. Нужно кого-нибудь попросить.',
        analytic: 'Своего доступа у меня нет. Нужен человек с пропуском.',
        adaptive: 'Нет, я прошу открыть, если нужно туда попасть.',
        reserved: 'Нет. Без чужого пропуска не могу.',
      }) : said(person, {
        controller: 'В служебную часть я могу заходить по работе. Про остальных спрашивайте у них.',
        performer: 'Там люди всё время ходят туда-сюда. По работе и я захожу.',
        anxious: `Я туда ${pastTense(person, 'заходил', 'заходила')} по работе. А что? Туда теперь нельзя было?`,
        analytic: 'По работе мне можно в служебную часть. Доступ есть и у других.',
        adaptive: 'По работе я туда захожу. Про остальных лучше у них спросить.',
        reserved: 'У меня есть доступ по работе.',
      }),
    timeline: admittedVisit
      ? 'Я не буду снова спорить про время. На записи видно, когда я там. Дальше пока не хочу говорить.'
      : said(person, {
        controller: 'Точнее сейчас не скажу. Без часов легко на десять минут ошибиться.',
        performer: 'У меня в голове вечер целиком, а вы про минуты. Боюсь, начну их придумывать.',
        anxious: 'Я теперь уже во времени путаюсь. Можно сначала посмотреть, что в телефоне осталось?',
        analytic: 'Нужно посмотреть время звонков. По памяти точнее не скажу.',
        adaptive: 'Давайте я сначала посмотрю историю звонков. Сейчас только запутаю вас.',
        reserved: 'По часам не следил' + (person.gender === 'female' ? 'а' : '') + '. Могу ошибаться.',
      }),
  };
}

const CONTACTS = {
  'совместная аренда кладовой': 'У нас совместная аренда кладовой. Больше из-за оплаты и связываемся.',
  'обмен сменами': 'В основном обмен сменами. Когда кому-то нужно уйти пораньше.',
  'заём на ремонт': 'Был заём на ремонт. Не хотелось бы обсуждать сумму при всех.',
  'знакомство через семью': 'Это знакомство через семью. Не по работе.',
};

// Наблюдение и опознание — разные вещи. Дополнительный вопрос уточняет пределы памяти.
function detailSource(person) {
  const saw = pastTense(person, 'видел', 'видела');
  return {
    'запах мокрой шерсти в коридоре': `Я ${pastTense(person, 'сам чувствовал', 'сама чувствовала')} этот запах. Только ведь по запаху не скажешь, кто там прошёл.`,
    'дважды погасший индикатор камеры': `Я ${pastTense(person, 'смотрел', 'смотрела')} на саму лампочку. Что камера в это время записывала — не знаю.`,
    'несовпадение цвета папки и точно названного номера кабинета': `Номер я ${pastTense(person, 'прочитал', 'прочитала')} на папке. Откуда она взялась, не ${saw}.`,
    'песня, которой не было в программе вечера': `Я её ${pastTense(person, 'слышал', 'слышала')}. Не кто-то рассказал. Кто её включил, я не ${saw}.`,
    'короткий металлический удар за служебной стеной': `Я ${pastTense(person, 'слышал', 'слышала')} звук. Самого предмета не ${saw}, за стену не ${pastTense(person, 'заглядывал', 'заглядывала')}.`,
    'фигура без верхней одежды у служебного входа': `Я ${saw} только силуэт. Лицо — нет. Поэтому сказать, кто это был, не могу.`,
  }[person.detail];
}

// Описание секрета в досье и разговорная речь используют один тип обстоятельства.
function privateSpeech(data, person) {
  const helped = pastTense(person, 'помогал', 'помогала');
  const them = data.victim.gender === 'female' ? 'ей' : 'ему';
  return [
    `Я ${pastTense(person, 'подрабатывал', 'подрабатывала')} на стороне. По договору нам нельзя. ${pastTense(person, 'Думал', 'Думала')}, никто не узнает.`,
    `Там чужая семейная история. Я ${pastTense(person, 'обещал', 'обещала')} молчать. Не знаю, как рассказать вам и не подвести человека.`,
    `Про наше знакомство я вообще не ${pastTense(person, 'хотел', 'хотела')} говорить. Узнают на работе — могу лишиться должности.`,
    `Я ${helped} ${them} обходить наши правила. Тогда казалось, ничего такого. А теперь будут спрашивать и с меня.`,
    'За мной долг. Бумаг нет. Если тот человек скажет, что сумма другая, мне даже спорить нечем.',
    `Я однажды на работе серьёзно ${pastTense(person, 'ошибся', 'ошиблась')}. И очень ${pastTense(person, 'боялся', 'боялась')}, что всё вскроется.`,
  ][person.privateStakeId];
}

// Игрок заранее видит формулировку выбранного тона; запись хранит устойчивую тему.
const TONE_QUESTIONS = {
  where: ['Помогите мне восстановить тот вечер. Где вы были?', 'Где вы были в тот вечер?', 'Давайте прямо: где вы были в тот вечер?', 'Если восстанавливать ваш вечер по чужим словам, что окажется иначе? Где вы были?'],
  relation: ['Расскажите, как вы ладили. Я не тороплю.', 'Какими были ваши отношения в последнее время?', 'Давайте без общих слов. Из-за чего вы ссорились?', 'Если спросить о ваших отношениях других, что они расскажут?'],
  detail: ['Можно не по порядку. Что вам тогда запомнилось?', 'Что необычного вы лично заметили?', 'Что именно вы видели или слышали? Без догадок.', 'Что вы решили не рассказывать, потому что это якобы мелочь?'],
  method: ['Давайте уточним обычные вещи. Вы могли зайти в служебную часть?', 'У вас был доступ в служебную часть?', 'Вы могли туда войти. Верно?', 'Кто удивился бы, увидев вас в служебной части?'],
  timeline: ['Не нужно угадывать минуты. По чему вы помните время?', 'На чём основано названное вами время?', 'Вы уверены во времени или подгоняете его под рассказ?', 'Что останется от этого времени, если убрать привычку и догадки?'],
  personal: ['Прежде чем продолжим: что вас сейчас беспокоит?', 'Что вам мешает сосредоточиться на разговоре?', 'Почему вы всё время отвлекаетесь?', 'Вы боитесь моих вопросов или того, кто узнает ответы?'],
  memory: ['Есть какой-нибудь обычный момент, который вспоминается?', 'Какой момент из ваших отношений вы хорошо помните?', 'Оставим общие слова. Что вы помните о человеке?', 'Вы всегда так говорили об этом человеке или только теперь?'],
  private: ['Если можете, расскажите, о чём вам тяжело говорить.', 'О чём вы пока умолчали и почему?', 'Хватит обходить вопрос. Что вы скрываете?', 'Что было бы страшнее: рассказать мне или если я узнаю от другого?'],
};
const TONE_ORDER = ['calm', 'precise', 'pressure', 'provocative'];

// Отказ не расходует тему. Подтверждённую бумагу нельзя «забыть» при смене тона или темы.
export function buildInterviewQuestions(data, state, person) {
  const trust = state.rapport[person.id] || 0;
  const memory = state.conversationMemory?.[person.id] || {};
  const asked = state.askedQuestions[person.id] || [];
  const found = state.field.found;
  const known = acknowledgedSources(state, person.id);
  const affect = conversationAffect(person, state);
  const answers = ordinaryAnswers(state, person, affect);
  const harsh = ['pressure', 'provocative'].includes(state.approach);
  // Продолжение последней реплики предлагается первым, чтобы просьба не терялась среди новых тем.
  const lastLine = (state.transcripts[person.id] || []).at(-1);
  const continuation = lastLine?.kind === 'deferred' ? null
    : { personal: 'need-response', memory: 'memory-followup', detail: 'detail-source', private: 'private-boundary' }[lastLine?.topic];
  const refused = topic => (harsh || affect.guarded) && !(topic === 'private' && known.has('field-motive'));
  const privateReply = (affect.dismissed ? person.life.privateCaution : characterVoice(person).disclosure) + ' ' + privateSpeech(data, person);
  const sourceQuestion = (id, sourceId, question, locked, lockReason, legacyQuestions) => {
    const source = data.evidence.find(item => item.id === sourceId);
    const reply = documentSpeech(person, source, { known, affect, hadAlibi: asked.includes('where') });
    return { id, question, locked, lockReason, legacyQuestions, sourceId, answer: reply.text, acknowledges: reply.acknowledges };
  };
  return [
    { id: 'where', question: 'Где вы были в тот вечер?', legacyQuestions: ['Расскажите о вашем вечере после смены.'] },
    { id: 'relation', question: 'Как вы ладили в последнее время?', legacyQuestions: [`Расскажите о последнем разговоре. Имя собеседника: ${data.victim.name}.`] },
    { id: 'detail', question: 'Что вам тогда запомнилось?', legacyQuestions: ['Что в тот вечер показалось вам не на месте?'] },
    { id: 'method', question: 'У вас был доступ в служебную часть?', legacyQuestions: ['Как в ту смену был устроен доступ в служебную зону?'] },
    { id: 'timeline', question: 'А время вы по чему помните?', locked: !asked.includes('where'), lockReason: 'сначала спросите о вечере', legacyQuestions: ['Вернёмся к времени: чем можно подтвердить ваш маршрут?'] },
  ].map(question => ({ ...question, answer: answers[question.id] })).concat([
    { id: 'detail-source', question: 'Вы сами это заметили или узнали от кого-то?', locked: !asked.includes('detail'), lockReason: 'после рассказа о детали', answer: detailSource(person) },
    { id: 'personal', question: 'Что вас сейчас беспокоит?', legacyQuestions: ['Перед тем как продолжим: что вас сейчас тревожит?'], answer: person.life.need },
    { id: 'need-response', question: 'Ответить на просьбу собеседника', kind: 'exchange', locked: !asked.includes('personal'), lockReason: 'сначала спросите, что беспокоит человека',
      utterance: harsh ? state.approach === 'pressure' ? 'Это подождёт. Сейчас отвечайте на вопросы.' : 'Это повод прервать разговор? Давайте всё-таки по делу.'
        : person.life.response[state.approach === 'precise' ? 1 : 0],
      answer: harsh ? person.life.dismissed : person.life.heard, rapportDelta: harsh ? -1 : 1, emotion: harsh ? 'dismissed' : 'heard' },
    { id: 'memory', question: 'Какой обычный момент вспоминается?', legacyQuestions: ['Какой обычный момент с этим человеком вы вспоминаете?'], locked: trust < 1, lockReason: 'сначала установите контакт',
      deferred: refused('memory'), answer: refused('memory') ? personalRefusal(person, affect, 'memory', harsh) : person.life.memory },
    { id: 'memory-followup', question: 'Можете продолжить. Я слушаю.', kind: 'exchange', locked: !asked.includes('memory'), lockReason: 'после личного воспоминания',
      deferred: refused('memory-followup'), answer: refused('memory-followup') ? personalRefusal(person, affect, 'memory-followup', harsh) : person.life.memoryFollowup,
      emotion: refused('memory-followup') ? undefined : 'heard' },
    ...data.relationships.filter(edge => edge.people.includes(person.id)).map(edge => {
      const contact = data.suspects.find(item => item.id === edge.people.find(id => id !== person.id));
      return { id: `contact-${contact.id}`, question: `Откуда вы знаете: ${contact.name}?`,
        legacyQuestions: [`В списке контактов есть ${contact.name}. Что вас связывает?`], answer: CONTACTS[edge.reason] };
    }),
    { id: 'private', question: 'Вы о чём-то умалчиваете. Чего вы боитесь?', legacyQuestions: ['Можно говорить без клиента. Что осталось за пределами первого ответа?'],
      locked: trust < 0 || (trust < 2 && !memory.repaired && !known.has('field-motive')), lockReason: 'нужен контакт, восстановление разговора или признанный документ',
      deferred: refused('private'), answer: refused('private') ? personalRefusal(person, affect, 'private', harsh)
        : known.has('field-motive') ? 'Вы читали переписку. Я не могу взять эти слова обратно. Но про остальных пока говорить не буду.' : privateReply },
    { id: 'private-boundary', question: 'Как мне обойтись с этой информацией, чтобы вам не навредить?', locked: !asked.includes('private'), lockReason: 'после разговора о личном', answer: person.life.boundary },
    sourceQuestion('field-account', 'field-identity', 'Посмотрите на книгу выдачи. Это ваша подпись?', !found.includes('field-identity'), 'нужен оригинал книги выдачи', ['У нас есть оригинал выдачи. Объясните путь предмета.']),
    sourceQuestion('independent', 'field-corroboration', 'На записи у входа — вы?', !found.includes('field-corroboration') || !asked.includes('where'), 'нужны запись у входа и первый рассказ', ['Сопоставим ваш рассказ с записью соседнего помещения.']),
  ]).map(question => ({ ...question, utterance: question.utterance || TONE_QUESTIONS[question.id]?.[Math.max(0, TONE_ORDER.indexOf(state.approach))] || question.question }))
    .sort((a, b) => Number(b.id === continuation) - Number(a.id === continuation));
}

// Только открытый текст документа и прежние слова: темперамент и испуг не превращаются в доказательство.
export function documentSpeech(person, evidence, { status, known = new Set(), hadAlibi = false, topic, affect } = {}) {
  const named = evidence.content.toLocaleLowerCase('ru').includes(person.name.toLocaleLowerCase('ru'));
  const result = text => ({ text, acknowledges: [] });
  if (evidence.id === 'field-decoy') return result('Откуда у вас это? Дайте прочитать целиком. Тут всё выглядит совсем не так, как было.');
  if (status === 'different-question') return result('Я не понимаю, как это отвечает на ваш вопрос. Спросите прямо, что вы хотите узнать.');
  if (!named || status === 'unlinked') return result('Я не вижу здесь своего имени. Скажите, почему вы показываете это мне?');
  if (status === 'context') return result('Да, тут моё имя. А о чём именно вы хотите спросить?');
  const before = known.has(evidence.id);
  const guarded = affect && affect.strain >= characterVoice(person).guardAt;
  const texts = {
    'field-identity': before ? `Подпись моя. Я уже ${pastTense(person, 'сказал', 'сказала')}, что ${pastTense(person, 'получал', 'получала')} упаковку.`
      : said(person, {
        controller: 'Да, моя подпись. Получение я отрицать не собираюсь.',
        performer: `Да, это я ${pastTense(person, 'забирал', 'забирала')}. Не думал${person.gender === 'female' ? 'а' : ''}, что вы найдёте эту книгу.`,
        anxious: `Да. Подпись моя… Эту упаковку я ${pastTense(person, 'получал', 'получала')}. Дайте мне собраться с мыслями.`,
        analytic: `Подпись моя. Эту упаковку я ${pastTense(person, 'получал', 'получала')}.`,
        adaptive: `Ладно. Это я ${pastTense(person, 'забирал', 'забирала')} упаковку. Не стоило вокруг этого ходить.`,
        reserved: `Моя. Я ${pastTense(person, 'получал', 'получала')} упаковку.`,
      }),
    'field-corroboration': before ? 'Да, на записи я. Мне больше нечего добавить про этот вечер.'
      : hadAlibi || ['where', 'timeline', 'independent'].includes(topic)
        ? said(person, {
          controller: `Да, это я. Про то, где я ${pastTense(person, 'был', 'была')}, я ${pastTense(person, 'солгал', 'солгала')}. Дальше — только с представителем.`,
          performer: `Остановите. Да, я вижу. Значит, вы знаете, что я ${pastTense(person, 'соврал', 'соврала')}. Сейчас я не готов${person.gender === 'female' ? 'а' : ''} объяснять.`,
          anxious: `Это я… Простите. Я ${pastTense(person, 'испугался', 'испугалась')} и ${pastTense(person, 'сказал', 'сказала')}, что меня там не было.`,
          analytic: `Да, я там. То, что я ${pastTense(person, 'сказал', 'сказала')} о своём маршруте, было неправдой. Остановимся пока.`,
          adaptive: `Я ${pastTense(person, 'надеялся', 'надеялась')}, что не придётся это обсуждать. Да, я там ${pastTense(person, 'был', 'была')}. В первый раз ${pastTense(person, 'соврал', 'соврала')}.`,
          reserved: `Да. Это я. Про тот вечер я ${pastTense(person, 'соврал', 'соврала')}.`,
        }) : `Да, у двери я. Упаковка у меня в руках. Пока больше не готов${person.gender === 'female' ? 'а' : ''} об этом говорить.`,
    'field-exclusion': `Вот, посмотрите на время. Я тогда ${pastTense(person, 'был', 'была')} на другом объекте. Наконец-то это видно не только с моих слов.`,
    'ev-routine-gap': 'Дайте посмотреть на время… Вспоминаю теперь и уже не уверен' + (person.gender === 'female' ? 'а' : '') + '. Могу посмотреть свои звонки, если это поможет.',
    'ev-ledger-chain': 'Вижу своё имя. У нас были рабочие расчёты, но эту сумму я сходу не вспомню.',
    'field-motive': before ? 'Я уже признал' + (person.gender === 'female' ? 'а' : '') + ', что это моя переписка. Повторять её вслух я не хочу.'
      : `Да, я это ${pastTense(person, 'писал', 'писала')}. ${motiveSpeech(person, evidence.content)}`,
  };
  // Под нажимом человек подтверждает предъявленный факт, но перестаёт добровольно объяснять личное.
  if (guarded && evidence.id === 'field-identity') return { text: `Моя подпись. Я ${pastTense(person, 'получал', 'получала')} упаковку. Больше пока не скажу.`, acknowledges: [evidence.id] };
  if (guarded && evidence.id === 'field-motive') return { text: `Да, я это ${pastTense(person, 'писал', 'писала')}. Сейчас я не готов${person.gender === 'female' ? 'а' : ''} объяснять это вслух.`, acknowledges: [evidence.id] };
  return texts[evidence.id] ? { text: texts[evidence.id], acknowledges: [evidence.id] }
    : result('Дайте дочитать. Я помню не всё из этого. Какой момент вас интересует?');
}

// Личный интерес пересказывается человеческими словами лишь после предъявления самой переписки.
function motiveSpeech(person, source) {
  const content = source.split(/прямо описан интерес:\s*/i)[1]?.split(/\\n|\n/)[0] || source;
  if (/ревность/.test(content)) return 'Мне казалось, меня обманывают. От этого уже ни спать, ни работать не получалось.';
  if (/наследство/.test(content)) return `Я ${pastTense(person, 'рассчитывал', 'рассчитывала')} на эти деньги. Стыдно, но вот так.`;
  if (/месть/.test(content)) return 'Я всё ещё злюсь за ту историю. Думалось, со временем отпустит.';
  if (/репутации/.test(content)) return `Я ${pastTense(person, 'боялся', 'боялась')} потерять работу. Там на кону было всё, что у меня есть.`;
  if (/шантаж/.test(content)) return `Я не ${pastTense(person, 'хотел', 'хотела')} больше жить под этими угрозами.`;
  if (/идеологическ/.test(content)) return `У меня не было сомнений, что я поступаю правильно. Сейчас об этом трудно говорить.`;
  if (/паническ/.test(content)) return 'Мне было страшно. Я не могу сейчас ещё раз всё это рассказывать.';
  if (/свидетеля/.test(content)) return 'Об этом я дальше без представителя говорить не буду.';
  if (/контроль/.test(content)) return 'Мне казалось, всё разваливается, если я перестаю следить.';
  if (/третьего лица/.test(content)) return 'Это касалось ещё одного человека. Я не назову его здесь.';
  return `Я не ${pastTense(person, 'хотел', 'хотела')} говорить об этом вслух. В письме всё есть.`;
}
