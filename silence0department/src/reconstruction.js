import { sceneFiles, victimConfidences } from './scene-files.js';
import { stories } from './stories.js';

const channels = ['field', 'witness', 'archive'];
const leads = {
  field: { axis: 'route', record: 'Акт первого осмотра', result: 'Место оставили в вашем распоряжении. Дежурный успел снять отметку с прохода.', ending: 'К решению подшит подписанный на месте акт осмотра.' },
  witness: { axis: 'interest', record: 'Записка до опроса', result: 'До начала опроса вам передали записку о споре. Автор согласился оставить её в деле.', ending: 'Первую записку свидетеля сохранили вместе с окончательным заключением.' },
  archive: { axis: 'access', record: 'Первый экземпляр описи', result: 'Регистратор отдал оригинал описи до пересменки. В нём сохранилась отметка выдачи.', ending: 'Подлинник описи вернули владельцу. В решении остался заверенный оттиск.' },
};

export const dispatches = leads;
export const methodSources = ['expert', 'method-witness', 'method-archive'];

export function prepareScene(data, truth, rng) {
  const scene = sceneFiles[truth.index];
  const { story, passage, tickets } = truth;
  const get = id => data.clues.find(clue => clue.id === id);
  const gate = data.locations.find(l => l.id === passage[0]).name;
  const otherGate = data.locations.find(l => l.id === passage[1]).name;
  const shift = data.difficulty === 'expert';
  const gateLabel = shift ? data.key.find(([, v]) => v === gate)[0] : gate;
  const mark = shift ? data.key.find(([, v]) => v === tickets[0])[0] : tickets[0];
  const otherMark = shift ? data.key.find(([, v]) => v === tickets[1])[0] : tickets[1];
  const object = '«' + scene.object + '»';
  const methodIndex = story.methods.indexOf(data.crime.method);
  const reading = scene.readings[methodIndex];
  const methodClues = [
    { id: 'expert', title: 'Акт осмотра', prompt: 'Изучить следы на месте', channel: 'field', location: 'scene', description: reading[0] },
    { id: 'method-witness', title: 'Независимое показание', prompt: 'Уточнить, что заметил очевидец', channel: 'witness', source: 'Внештатный очевидец', description: reading[2] },
    { id: 'method-archive', title: 'Контрольная выписка', prompt: 'Запросить контрольную выписку', channel: 'archive', location: 'office', description: reading[1] },
  ];
  data.edition = 2;
  data.plate = truth.index;
  data.subject = scene.object;
  data.observer = { id: 'observer', source: 'Очевидец после происшествия', arrival: data.crime.time + 10 };
  data.timeline.push(
    {person:'observer', time:data.crime.time-120, location:'office', action:'начало дежурства'},
    {person:'observer', time:data.crime.time-30, location:'office', action:'приём вызовов'},
    {person:'observer', time:data.crime.time, location:'office', action:'получение вызова'},
    {person:'observer', time:data.observer.arrival, location:'scene', action:'первичный осмотр'},
    {person:'observer', time:data.crime.time+120, location:'office', action:'запись наблюдения'},
  );
  data.timeline.sort((a,b)=>a.time-b.time);
  methodClues[1].source = data.observer.source;
  data.mark = scene.mark;
  data.arrival = scene.call;
  data.photo = scene.photo;
  data.leads = Object.fromEntries(channels.map((channel, i) => [channel, scene.leads[i]]));
  data.methods = rng() < 0.5 ? [...story.methods].reverse() : [...story.methods];
  data.victim.secret = victimConfidences[truth.index][rng() < 0.5 ? 0 : 1];
  const atIncident = data.timeline.filter(event => event.time === data.crime.time && event.person !== 'victim');
  const cover = atIncident.find(event => event.person !== data.culpritId).location;
  for (const person of data.suspects) {
    person.claim = person.route;
    person.alibi = person.id === data.culpritId ? cover : atIncident.find(event => event.person === person.id).location;
  }
  data.sceneNote = 'В центре дела предмет ' + object + '. Дежурный подтвердил по описи, что в день происшествия за ним приходил один человек. Передавать его другим в смене не разрешалось. Свидетель на месте опознал этот предмет у того, кто совершил преступление.';
  const routeTexts = [
    ['След на контрольной полоске', 'Сопоставить следы у порога', 'У предмета ' + object + ' зацепилась контрольная полоска проходной. Полчаса до происшествия. На отрывном конце читается «' + gateLabel + '».'],
    ['Журнал двух проходов', 'Сверить записи обоих постов', 'Один из двух проходов не принимал выдачу в тот получас. В книге поста «' + otherGate + '» стоит «закрыто для передачи». На втором посту зафиксирован предмет ' + object + '.'],
    ['Встреча в проходе', 'Восстановить встречу у поста', '«За полчаса до случившегося я стою у таблички „' + gate + '“. Мимо проносят ' + object + '. Мы на секунду сталкиваемся в дверях».'],
  ];
  const accessTexts = [
    ['След выдачи', 'Рассмотреть отметку на предмете', scene.imprint + ' В боковом свете читается «' + mark + '».'],
    ['Вторая половина талона', 'Сравнить два талона', 'На выдаче были ровно две группы. Талон «' + otherMark + '» так и остался на неиспользованном листе. Вторая группа приняла предмет ' + object + '.'],
    ['Слова на выдаче', 'Спросить про выдачу', '«При мне получали ' + object + '. Помню знак получателя — ' + tickets[0] + '. Один знак полагался всей группе».'],
  ];
  data.samples = [];
  if (rng() < 0.5) {
    const strips = rng() < 0.5 ? ['косая насечка', 'двойная дуга'] : ['двойная дуга', 'косая насечка'];
    data.samples.push([strips[0], gate], [strips[1], otherGate]);
    routeTexts[0] = ['Рисунок перфоратора', 'Сличить насечки на талоне', 'К предмету ' + object + ' прикрепили талон проходной за полчаса до происшествия. На его краю — ' + strips[0] + '. У каждого из двух постов свой перфоратор. Образцы приложены к делу.'];
  }
  if (rng() < 0.5) {
    const marks = rng() < 0.5 ? ['три точки', 'ломаная линия'] : ['ломаная линия', 'три точки'];
    data.samples.push([marks[0], tickets[0]], [marks[1], tickets[1]]);
    accessTexts[0] = ['Пробный оттиск', 'Сличить повреждение штемпеля', scene.imprint + ' Буквы смазались. Остался дефект штемпеля: ' + marks[0] + '. Сличите его с пробными оттисками двух групп.'];
  }
  for (const [i, channel] of ['field', 'archive', 'witness'].entries()) {
    for (const [axis, texts] of [['route', routeTexts], ['access', accessTexts]]) {
      const [title, prompt, description] = texts[i];
      Object.assign(get(axis + '-' + channel), { title, prompt, description });
    }
  }
  const extra = axis => ({
    route: 'За полчаса до происшествия предмет ' + object + ' пронесли через пост «' + gate + '».',
    access: 'В описи выдачи предмета значится «' + scene.mark + ' — ' + tickets[0] + '».',
    interest: 'Человек, получивший предмет, участвовал в споре «' + story.involved + '». Цель изложена в записке: «' + truth.motive + '»',
  })[axis];
  for (const clue of data.clues.filter(c => c.decision !== undefined)) {
    clue.description = data.dilemma.choices[clue.decision][1] + ' ' + extra(clue.axis);
  }
  Object.assign(get('expert'), methodClues[0]);
  data.clues.push(...methodClues.slice(1));
  for (const channel of channels) {
    const { axis, result, record } = leads[channel];
    data.clues.push({ id: 'first-' + channel, priority: channel, axis, value: get(axis + '-field').value, channel,
      source: record, title: record, description: result + ' ' + extra(axis) });
  }
  const follow = get('return');
  follow.description = 'В книге за этой сменой числится ещё одна операция: ' + truth.after + '. Подпись в копию не попала.';
  return data;
}

export function validateScene(data) {
  if (data.edition !== 2) return [];
  const errors = [];
  const scene = sceneFiles[data.plate];
  if (!scene || data.methods.length !== 2 || new Set(data.methods).size !== 2 || !data.methods.includes(data.crime.method)) {
    return ['Нельзя реконструировать способ преступления'];
  }
  const records = methodSources.map(id => data.clues.find(c => c.id === id));
  if (new Set(records.map(c => c?.channel)).size !== 3 || records.some(c => !c?.description || c.decision !== undefined || c.priority)) {
    errors.push('Нет трёх независимых источников реконструкции');
  }
  const expected = scene.readings[stories[data.plate].methods.indexOf(data.crime.method)];
  if (!expected || !expected.every((reading, i) => reading === records[[0, 2, 1][i]]?.description)) {
    errors.push('Наблюдения расходятся между собой');
  }
  const observerRoute = data.timeline.filter(e => e.person === data.observer?.id);
  if (observerRoute.length !== 5 || !observerRoute.some(e => e.time === data.crime.time && e.location === 'office') ||
    !observerRoute.some(e => e.time === data.crime.time + 10 && e.location === 'scene')) {
    errors.push('Не подтверждено присутствие очевидца при первичном осмотре');
  }
  for (const p of data.suspects) {
    const stop = data.timeline.find(e => e.person === p.id && e.time === data.crime.time);
    if (!data.locations.some(room => room.id === p.alibi) || (stop?.location !== p.alibi) !== (p.id === data.culpritId)) {
      errors.push('Показание расходится с ролью в деле');
    }
  }
  for (const channel of channels) {
    const clue = data.clues.find(c => c.priority === channel);
    if (!data.leads[channel] || !clue || !clue.description || clue.axis !== leads[channel].axis) errors.push('Не завершена выездная сцена');
  }
  return errors;
}
