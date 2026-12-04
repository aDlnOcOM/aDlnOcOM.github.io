import { difficulties, names, relations, secrets, stories, traits } from './stories.js';
import { sideStories } from './side-stories.js';
import { prepareScene, validateScene } from './reconstruction.js';

export { difficulties };
export const axes = ['route', 'access', 'interest'];
export const axisNames = { route: 'Маршрут', access: 'Доступ', interest: 'Мотив' };
export const channels = { field: 'Осмотр', archive: 'Документ', witness: 'Показание' };

// Each alternative changes the actual dispute, its documentary trace and the ending.
const disputes = [
  ['Защитить наборщика, передавшего копию накладных редакции.', 'В копии накладной сохранилась записка с обещанием уберечь источник.'],
  ['Добиться возвращения имени соавтора в программку до премьеры.', 'В неопубликованном распределении гонораров доля соавтора перечёркнута.'],
  ['Сохранить переправу, которой грозило закрытие из-за недобора рейсов.', 'К сводке подшито распоряжение закрыть переправу при ещё одном пропуске.'],
  ['Помешать продаже серии вопреки воле её первого владельца.', 'В паспорте серии лежит подписанный владельцем запрет на продажу.'],
  ['Уберечь от огласки имя ребёнка, упомянутого в семейном письме.', 'В приложении к дарственной есть просьба скрыть одно имя до совершеннолетия.'],
  ['Спасти заявку на новый телескоп, для которой не хватало одной ночи наблюдений.', 'В смете телескопа красным обведена последняя незачтённая ночь.'],
  ['Укрыть адрес клиентки, которую разыскивали по книге заказов.', 'На обороте квитанции сохранилась просьба не выдавать домашний адрес.'],
  ['Скрыть собственное участие в подложной публикации.', 'К списку приложена корректура с признанием в подмене источника.'],
];
const competingMotives = [
  'Добиться перевода в другую смену.', 'Сорвать назначение нового руководителя.',
  'Вернуть деньги по личной расписке.', 'Отомстить за публичный выговор.',
  'Отсрочить передачу должности.', 'Добиться восстановления уволенного коллеги.',
];
// Further disputes tied to the same institution, each with its own corroboration.
const localDisputes = [
  [
    ['Задержать номер до исправления ложного обвинения в статье.', 'На гранке осталась просьба об исправлении с подписью героя статьи.'],
    ['Вернуть издателю неоплаченный тираж в счёт долга.', 'В конверте сохранился счёт издателя с перечнем тех же пачек.'],
  ], [
    ['Добиться выплаты задолженности труппе до начала спектакля.', 'К условию о снятии требования приложен список невыплаченных гонораров.'],
    ['Вынудить дирекцию восстановить уволенного автора пьесы.', 'На обороте требования проступил оттиск распоряжения об увольнении автора.'],
  ], [
    ['Скрыть пропуск дежурства, за которое уже получена премия.', 'К спорному рейсу приколот талон о премии за полную смену.'],
    ['Сохранить место в училище, засчитав последний учебный рейс.', 'В записке из училища для аттестации недостаёт одного рейса.'],
  ], [
    ['Не допустить показа снимка вопреки отзыву согласия модели.', 'В дело поступила просьба модели снять спорную серию с выставки.'],
    ['Снять серию с конкурса в пользу другого участника.', 'На запасном списке жюри обведена работа, следующая сразу за серией.'],
  ], [
    ['Вернуть личное письмо адресату до передачи коллекции музею.', 'В старой описи сохранилась просьба адресата вернуть одно вложение.'],
    ['Скрыть обещание передать часть собрания другому наследнику.', 'В нотариальной копии перечислены условия обещания из седьмого письма.'],
  ], [
    ['Удержать за обсерваторией ночную смену после проверки.', 'В приказе о сокращении указано минимальное число результативных ночей.'],
    ['Получить премию за первую в сезоне запись наблюдения.', 'Положение о премии привязано к дате первой заполненной строки журнала.'],
  ], [
    ['Скрыть повторную оплату одного и того же заказа.', 'Второй экземпляр квитанции содержит ту же сумму и тот же номер.'],
    ['Помешать раскрытию списка клиентов конкурирующей мастерской.', 'В письме владельца упомянут адресный список, перенесённый в книгу заказов.'],
  ], [
    ['Скрыть авторство письма, на котором построено расследование.', 'Уцелела копия признания автора письма с просьбой вернуть рукопись.'],
    ['Не допустить раскрытия оплаченных отзывов в газете.', 'В кассовой книге выплаты рецензентам совпадают с датами из расследования.'],
  ],
];
const formats = ['Дежурная сводка', 'Телефонограмма', 'Запись в книге вызовов'];
const folderTitles = ['Вечерний выпуск', 'Режиссёрский лист', 'Расписание рейсов', 'Паспорт серии',
  'Опись собрания', 'Журнал наблюдений', 'Книга заказов', 'Редакционный оригинал'];
const sceneNotes = [
  'На контрольной полосе отпечатался угол служебной папки. По журналу её забрал человек, распорядившийся тиражом.',
  'Лист с требованием и режиссёрский экземпляр доставили в служебной папке. Капельдинер видел, как её принёс автор требования.',
  'Старое расписание сохранилось на копирке. Последнюю правку внёс человек, которому на смену выдали папку с подлинником.',
  'Сторож заметил посетителя у оригиналов. Уходя, тот забрал служебную папку; её корешок сторож описал под запись.',
  'Хранитель видел, как человек, забравший письмо, унёс служебную папку. На ней остался ярлык семейного собрания.',
  'Подложную запись нашли и на копирке из служебной папки. На время спорной правки её выдавали только одному человеку.',
  'У двери закройной сторож заметил человека с рабочей папкой. На снимках с проходной именно этот человек оставил загоревшуюся книгу.',
  'На пропавшей странице был сгиб от служебной папки. Свидетель видел её в руках нападавшего, когда тот покидал редакцию.',
];
const ticketPairs = [['ласточка', 'лиса'], ['якорь', 'парус'], ['луна', 'солнце'], ['ключ', 'колокол']];
const colors = [['охра', 'кармин'], ['индиго', 'умбра'], ['киноварь', 'графит']];
const actions = ['приём смены', 'внутренняя сверка', 'отметка дежурного', 'возврат ведомости'];
const echo = [
  'В коридоре перестают разговаривать, как только вы открываете папку.',
  'Дежурный придвигает второй стул. За дверью ещё ждут люди со смены.',
  'Кто-то оставил вам настольную лампу. Под ней уже разложены бумаги.',
];

function randomSource(seed) {
  let value = seed;
  return () => {
    value = (value + 0x6D2B79F5) >>> 0;
    let n = Math.imul(value ^ value >>> 15, value | 1);
    n ^= n + Math.imul(n ^ n >>> 7, n | 61);
    return ((n ^ n >>> 14) >>> 0) / 4294967296;
  };
}
const pick = (rng, list) => list[Math.floor(rng() * list.length)];
function shuffled(rng, list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
export function parseSeed(input) {
  const value = String(input ?? '').trim();
  if (!/^\d{1,10}$/.test(value) || Number(value) > 0xffffffff) throw new RangeError('Введите число от 0 до 4294967295.');
  return Number(value);
}
export const clock = minutes => [Math.floor(minutes / 60), minutes % 60].map(x => String(x).padStart(2, '0')).join(':');
export const caseNumber = seed => String(seed).padStart(6, '0');
const room = (id, name) => ({ id, name });

function generateTruth(rng) {
  const index = Math.floor(rng() * stories.length);
  const story = stories[index];
  const people = shuffled(rng, names);
  const [tickets, ink] = [shuffled(rng, pick(rng, ticketPairs)), shuffled(rng, pick(rng, colors))];
  const passage = shuffled(rng, ['west', 'east']);
  const primary = rng() < 0.5;
  const otherMotive = disputes[index][0];
  const motives = shuffled(rng, [story.motive, otherMotive, ...shuffled(rng, competingMotives).slice(0, 2)]);
  const ids = shuffled(rng, ['p0', 'p1', 'p2', 'p3', 'p4', 'p5']);
  return {
    story, index, people, tickets, ink, passage, motives, ids,
    motive: primary ? story.motive : otherMotive,
    exhibit: primary ? 'К материалам подшит предмет: ' + story.property + '.' : disputes[index][1],
    culpritId: ids[Math.floor(rng() * 4)], time: pick(rng, [15, 16, 17, 18, 19, 20]) * 60 + pick(rng, [5, 15, 25, 35, 45, 55]),
    method: pick(rng, story.methods), after: pick(rng, story.after),
    title: pick(rng, story.titles), format: pick(rng, formats), ambient: pick(rng, echo),
    date: (1 + Math.floor(rng() * 28)) + ' ' + pick(rng, ['февраля', 'марта', 'мая', 'августа', 'октября', 'ноября']) + ' ' + (1971 + Math.floor(rng() * 19)),
    trait: pick(rng, traits), layout: Math.floor(rng() * 4),
  };
}

function generateSuspects(rng, truth, count) {
  const { story, people, culpritId, passage, tickets } = truth;
  const masks = [...shuffled(rng, [6, 5, 3]), ...shuffled(rng, [4, 2, 1])];
  const roles = shuffled(rng, story.roles), contacts = shuffled(rng, relations), privateLives = shuffled(rng, secrets);
  // Build six before selecting difficulty, so the first four people keep their identities and facts.
  const cast = roles.map((role, i) => {
    const id = truth.ids[i];
    const mask = id === culpritId ? 7 : masks.shift();
    const route = passage[mask & 4 ? 0 : 1];
    const access = tickets[mask & 2 ? 0 : 1];
    const interest = mask & 1 ? story.involved : story.other;
    return {
      id, name: people[i], role, relationship: contacts[i], secret: privateLives[i], trait: pick(rng, traits),
      route, access, interest, claim: id === culpritId ? passage[1] : route,
      concern: mask & 1 ? truth.motive : pick(rng, competingMotives),
    };
  }).slice(0, count);
  const circle = shuffled(rng, cast);
  circle.forEach((person, i) => { person.contact = circle[(i + 1) % count].id; });
  return shuffled(rng, cast);
}

function assignWitnesses(rng, truth, suspects) {
  const bystanders = shuffled(rng, suspects.filter(p => p.id !== truth.culpritId));
  const route = bystanders.find(p => p.route === truth.passage[0]).id;
  const [access, interest] = bystanders.filter(p => p.id !== route).map(p => p.id);
  return { route, access, interest };
}

function generateTimeline(rng, truth, suspects, witnesses) {
  const { time, culpritId } = truth;
  const elsewhere = ['west', 'east', 'office'];
  const timeline = [];
  for (const person of suspects) {
    const guilty = person.id === culpritId;
    const stops = [pick(rng, elsewhere), person.route, guilty ? 'scene' : pick(rng, elsewhere), guilty ? 'office' : pick(rng, elsewhere), pick(rng, elsewhere)];
    if (guilty || person.id === witnesses.access) stops[0] = 'office';
    if (person.id === witnesses.interest) stops[3] = 'office';
    [-120, -30, 0, 40, 120].forEach((offset, i) => {
      timeline.push({ person: person.id, time: time + offset, location: stops[i],
        action: guilty && i === 2 ? truth.method : guilty && i === 3 ? truth.after : actions[i % actions.length] });
    });
  }
  const victimStops = ['office', 'scene', 'scene', 'scene', 'scene'];
  victimStops.forEach((location, i) => timeline.push({ person: 'victim', time: time + [-120, -30, 0, 40, 120][i],
    location, action: i < 2 ? 'работа с документами' : 'место происшествия' }));
  return timeline.sort((a, b) => a.time - b.time);
}

function generateClues(rng, truth, suspects, rooms, difficulty, witnesses) {
  const { story, passage, tickets, ink, time, motive, exhibit } = truth;
  const gate = rooms.find(r => r.id === passage[0]).name;
  const docket = story.involved, ticket = tickets[0], at = clock(time - 30);
  const fieldRoom = { route: 'scene', access: passage[1], interest: 'office' };
  const scripts = {
    route: [
      ['След на пороге', 'Изучить след у порога', `От оставленной на месте папки тянется полоса свежего мела. В ${at} полы посыпали только на одном проходе — «${gate}». След непрерывный.`],
      ['Лента проходной', 'Развернуть ленту проходной', `В ${at} в сторону места происшествия пронесли ту самую папку. Диспетчерская лента сохранила название прохода: «${gate}». Графа имени пуста.`],
      ['Папка в проходе', 'Спросить о папке', `«Я держу дверь, чтобы человек с этой папкой прошёл. На часах ${at}. Помню табличку над дверью: „${gate}“. Лица за папкой не видно».`],
    ],
    access: [
      ['Оттиск на обложке', 'Снять оттиск с обложки', `На контрольной копии обложки читается личное сменное клеймо «${ticket}». Отметку поставил тот, кто забирал папку перед происшествием.`],
      ['Корешок выдачи', 'Сверить корешок выдачи', `Дежурный принял папку обратно с тем же клеймом, с каким её выдал. На обеих половинах корешка знак «${ticket}». Своё сменное клеймо предъявляет получатель.`],
      ['Жетон получателя', 'Уточнить знак на жетоне', `«Принимаю смену в ${clock(time-120)} и выдаю папку. На жетоне получателя — ${ticket}. Один знак носят несколько человек в смене, фамилию я не записываю».`],
    ],
    interest: [
      ['Вложение в конверте', 'Прочесть вложение', `${exhibit} На конверте помета «${docket}». В личном письме участник этого спора объясняет свой поступок словами: «${motive}» Подпись утрачена.`],
      ['Протокол разногласий', 'Запросить протокол разногласий', `Секретарь записал цель человека, заявившего о своём участии: «${motive}» Раздел протокола — «${docket}». Фамилия в сохранившуюся копию не попала.`],
      ['Слова за дверью', 'Расспросить о споре', `«Прихожу к дежурному в ${clock(time+40)}. Из-за приоткрытой двери слышу разговор о деле „${docket}“. Голос объясняет цель — я записываю дословно: „${motive}“ Лица не разглядеть».`],
    ],
  };
  const values = { route: passage[0], access: ticket, interest: docket };
  const clues = axes.flatMap((axis, i) => Object.keys(channels).map((channel, j) => {
    const [title, prompt, description] = scripts[axis][j];
    let text = description;
    if (difficulty === 'expert' && channel !== 'witness' && axis !== 'interest') {
      const literal = axis === 'route' ? gate : ticket;
      const registry = axis === 'route' ? story.gates : [...tickets].sort();
      const code = (axis === 'route' ? 'П-' : 'К-') + (registry.indexOf(literal) + 1);
      text = text.replace('«' + literal + '»', '«' + code + '»') + ' Расшифровка приведена в ключе смены.';
    }
    return { id: axis + '-' + channel, title, prompt, description: text, axis, value: values[axis], channel,
      location: channel === 'field' ? fieldRoom[axis] : channel === 'archive' ? 'office' : null,
      witness: channel === 'witness' ? witnesses[axis] : null };
  }));
  const diversions = shuffled(rng, suspects.filter(p => p.id !== truth.culpritId)).slice(0, difficulties[difficulty].distractions);
  for (const person of diversions) {
    clues.push({ id: 'private-' + person.id, channel: 'field', location: pick(rng, rooms).id,
      title: person.secret.item, prompt: 'Осмотреть предмет: ' + person.secret.item, subject: person.id,
      description: `В ящике лежит ${person.secret.item}. На обороте имя: ${person.name}. Можно спросить владельца, какое отношение это имеет к делу.` });
  }
  clues.push({ id: 'expert', channel: 'field', location: 'scene', title: 'Заключение эксперта', prompt: 'Прочитать заключение эксперта',
    description: `Время происшествия — ${clock(time)}. Вывод эксперта: ${truth.method}. К заключению приложена фотография папки; цвет корешка — ${ink[0]}.` });
  clues.push({ id: 'return', channel: 'archive', location: 'office', title: 'Последняя запись', prompt: 'Открыть книгу возврата',
    description: `В ${clock(time + 40)} ${truth.after}. В записи указан цвет корешка — ${ink[0]}. Имя сдатчика отсутствует.` });
  const choiceResults = sideStories[truth.index].choices;
  const extraAxes = shuffled(rng, ['route', 'access']);
  extraAxes.forEach((axis,i) => {
    const detail = axis === 'route' ? `Выписка дежурного на полях: папка прошла пост «${gate}» в ${clock(time-30)}.` :
      `На обороте заверена отметка выдачи этой папки: клеймо получателя — «${ticket}».`;
    clues.push({ id: 'attachment-' + i, channel: 'archive', location: 'office', axis, value: values[axis], decision: i,
      title: 'Приложение: ' + choiceResults[i][0], description: choiceResults[i][1] + ' ' + detail });
  });
  return shuffled(rng, clues);
}

export function candidates(data, clues) {
  return data.suspects.filter(person => clues.every(c => !c.axis || person[c.axis] === c.value));
}

export function validateCase(data) {
  const errors = validateScene(data);
  const people = new Set(data.suspects.map(p => p.id));
  const rooms = new Set(data.locations.map(l => l.id));
  const proof = data.clues.filter(c => c.axis);
  const solutions = candidates(data, proof);
  if (solutions.length !== 1 || solutions[0].id !== data.culpritId) errors.push('Решение неоднозначно');
  if (data.suspects.length !== difficulties[data.difficulty]?.count || people.size !== data.suspects.length ||
    !data.motives.includes(data.crime.motive) || new Set(data.motives).size !== data.motives.length) errors.push('Несогласованная версия');
  const slots = new Set();
  for (const stop of data.timeline) {
    const key = stop.person + '/' + stop.time;
    if (slots.has(key) || !rooms.has(stop.location) || !(people.has(stop.person) || stop.person === 'victim' || stop.person === data.observer?.id)) errors.push('Неверная отметка маршрута');
    slots.add(key);
  }
  for (const person of data.suspects) {
    const route = data.timeline.filter(e => e.person === person.id);
    const approach = route.find(e => e.time === data.crime.time - 30);
    const incident = route.find(e => e.time === data.crime.time);
    if (!approach || approach.location !== person.route || !incident || (incident.location === 'scene') !== (person.id === data.culpritId)
      || (person.route !== person.claim) !== (data.edition !== 2 && person.id === data.culpritId)) errors.push('Несогласованное алиби');
    if (!people.has(person.contact) || person.contact === person.id) errors.push('Неверная связь фигурантов');
    if (person.id === data.culpritId && (incident?.action !== data.crime.method ||
      !route.some(e => e.time === data.crime.time + 40 && e.action === data.crime.after && e.location === 'office'))) errors.push('Не подтверждена реконструкция');
    if (route.length !== 5 || route.some((e, i) => i && e.location !== route[i - 1].location && e.time - route[i - 1].time < 5)) errors.push('Невозможный переход');
  }
  for (const axis of axes) {
    const evidence = proof.filter(c => c.axis === axis && c.decision === undefined && !c.priority);
    if (!Object.keys(channels).every(channel => evidence.some(c => c.channel === channel && (channel === 'witness' ? people.has(c.witness) && c.witness !== data.culpritId : rooms.has(c.location))))) errors.push('Нет трёх путей к факту');
    if (candidates(data, proof.filter(c => c.axis !== axis)).length < 2) errors.push('Факт можно пропустить');
    const witness = evidence.find(c => c.channel === 'witness')?.witness;
    const time = data.crime.time + { route: -30, access: -120, interest: 40 }[axis];
    const observed = data.timeline.find(e => e.person === data.culpritId && e.time === time);
    if (!observed || !data.timeline.some(e => e.person === witness && e.time === time && e.location === observed.location)) errors.push('Свидетель не мог видеть событие');
  }
  if (!data.timeline.some(e => e.person === 'victim' && e.time === data.crime.time && e.location === data.crime.location)) errors.push('Не задано место потерпевшей стороны');
  if (new Set(data.clues.map(c => c.id)).size !== data.clues.length || !people.has(data.culpritId)) errors.push('Неверные идентификаторы');
  return { valid: errors.length === 0, errors };
}

export function generateCase(input, difficulty = 'detective', edition = 2) {
  const seed = parseSeed(input);
  if (!Object.hasOwn(difficulties, difficulty)) throw new RangeError('Неизвестная сложность.');
  for (let attempt = 0; attempt < 12; attempt++) {
    const rng = randomSource((seed + Math.imul(attempt, 0x9e3779b9)) >>> 0);
    const truth = generateTruth(rng), story = truth.story;
    const sceneRng = randomSource((seed ^ 0x31d4a879) >>> 0);
    if (edition === 2 && sceneRng() < 0.5) {
      const [motive, exhibit] = pick(sceneRng, localDisputes[truth.index]);
      truth.motives = truth.motives.map(m => m === truth.motive ? motive : m);
      truth.motive = motive;
      truth.exhibit = exhibit;
    }
    const locations = [room('scene', story.site), room('office', story.office), room('west', story.gates[0]), room('east', story.gates[1])];
    const suspects = generateSuspects(rng, truth, difficulties[difficulty].count);
    const witnesses = assignWitnesses(rng, truth, suspects);
    const data = {
      seed, difficulty, title: truth.title, date: truth.date, format: truth.format, ambient: truth.ambient, setting: story.setting,
      layout: truth.layout, texture: story.texture, opening: story.opening, culpritId: truth.culpritId, suspects, locations,
      victim: { name: truth.people[6], role: story.victimRole, trait: truth.trait, secret: story.property },
      crime: { type: story.type, time: truth.time, location: 'scene', method: truth.method, motive: truth.motive, after: truth.after },
      issue: story.issue, folder: folderTitles[truth.index], sceneNote: sceneNotes[truth.index],
      key: [...story.gates.map((name,i)=>['П-'+(i+1),name]), ...[...truth.tickets].sort().map((name,i)=>['К-'+(i+1),name])],
      motives: truth.motives, dilemma: sideStories[truth.index], timeline: generateTimeline(rng, truth, suspects, witnesses),
      clues: generateClues(rng, truth, suspects, locations, difficulty, witnesses),
    };
    if (edition === 2) prepareScene(data, truth, sceneRng);
    if (validateCase(data).valid) return data;
  }
  throw new Error('Не удалось согласовать материалы дела.');
}
