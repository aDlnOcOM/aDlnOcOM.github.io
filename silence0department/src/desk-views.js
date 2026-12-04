import { caseNumber, channels, clock, difficulties } from './casebook.js';
import { clueBy, personBy, roomName, statement, testimonyOn } from './investigation.js';
import { floorPlan, icon } from './desk-art.js';
import { dispatches, methodSources } from './reconstruction.js';

export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const button = (action, label, cls = 'btn') => `<button type="button" class="${cls}" data-action="${esc(action)}">${label}</button>`;
const count = n => String(n).padStart(2, '0');
const options = (items, selected) => items.map(([value, label]) => `<option value="${esc(value)}"${value === selected ? ' selected' : ''}>${esc(label)}</option>`).join('');
const select = (name, text, choices, selected, required = true) => `<label class="control"><span>${text}</span><select name="${name}" ${required ? 'required' : ''}>${options(choices, selected)}</select></label>`;
const notice = text => `<p class="notice">${text}</p>`;
const item = (action, symbol, name, detail, meta = '') => button(action, `<span class="item-symbol">${icon(symbol, 25)}</span><span class="item-body"><strong>${esc(name)}</strong><small>${esc(detail)}</small></span>${meta ? '<span class="item-meta">' + esc(meta) + '</span>' : ''}${icon('chevron', 15)}`, 'item');
const cardInfo = (label, value) => `<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`;
const status = state => state.outcome ? 'Дело закрыто' : 'Дело открыто';
export const views = { desk: 'Рабочий стол', field: 'Осмотр места', interviews: 'Опрос фигурантов', archive: 'Запрос в архив', board: 'Доска связей', timeline: 'Хронология', evidence: 'Собранные улики', report: 'Следственная версия', outcome: 'Заключение' };

function hero(data, state) {
  const plan = `<figure class="plan"><span class="clip" aria-hidden="true"></span><figcaption><strong>План помещений</strong><small>Прил. А</small></figcaption>
    ${floorPlan(data)}<span class="sr-only">Четыре помещения выходят в общий коридор. Номер 1 обозначает место происшествия.</span><div class="plan-key">${data.locations.map((l,i)=>`<span><b>${i+1}</b>${esc(l.name)}</span>`).join('')}</div></figure>`;
  const photo = `<figure class="case-photo"><div class="print-frame"><div class="print-image plate-${data.plate}" aria-hidden="true"></div></div>
    <figcaption><span>Фототаблица · ${count(data.plate + 1)}</span><strong>${esc(data.photo)}</strong></figcaption></figure>`;
  return `<section class="dossier" aria-labelledby="case-title"><div class="file-tab">${icon('files', 15)} Дело № ${caseNumber(data.seed)}</div>
    <div class="jacket"><div class="brief"><div class="sheet-top"><span class="paper-kicker"><i></i> ${esc(data.crime.type)}</span><span class="stamp">${status(state)}</span></div>
    <h1 id="case-title" tabindex="-1">${esc(data.title)}</h1>
    <div class="case-meta"><span>${icon('pin', 15)}${esc(data.setting)}</span><span>${icon('calendar', 15)}${data.date}</span></div>
    <p class="opening">${esc(data.opening)}</p>
    <div class="victim">${icon('person', 17)}<div><small>Потерпевшая сторона</small><strong>${esc(data.victim.name)}</strong><span> · ${esc(data.victim.role)}</span></div></div></div>
    ${data.edition === 2 ? photo : plan}</div></section>`;
}
function toolbox(data, state, current) {
  const link = (view, symbol, text, number) => button('go:' + view, `${icon(symbol, 18)}<span>${text}</span>${number === undefined ? icon('chevron', 13) : '<b>' + count(number) + '</b>'}`, 'tool-link' + (view === current ? ' active' : ''));
  return `<aside class="tools"><div class="tools-top">${icon('files',23)}<h2>Папка следователя</h2></div>
    ${link('evidence', 'paper', 'Собранные улики', state.found.length)}
    ${link('board', 'board', 'Доска связей', state.links.length)}
    ${link('timeline', 'clock', 'Хронология')}
    <div class="tool-bottom">${button('go:' + (state.outcome ? 'outcome' : 'report'), icon('pen',17) + (state.outcome ? 'Читать заключение' : 'Выдвинуть версию'), 'report-btn')}</div>
    <p class="difficulty">Сложность <strong>${difficulties[data.difficulty].name}</strong></p></aside>`;
}
function desk(data, state) {
  if (data.edition === 2 && !state.outcome) {
    const actions = [
      ['field', 'search', 'Осмотреть место', 'Помещения, предметы и следы'],
      ['witness', 'talk', 'Поговорить со свидетелями', 'Личные дела и независимые показания'],
      ['archive', 'archive', 'Поднять документы', 'Подлинники, копии и записи смены'],
    ];
    const first = !state.first;
    return `${hero(data,state)}<div class="desk-grid"><section class="scene-intro">
      <div class="section-head"><h2>${first ? 'С чего начать?' : 'Продолжить расследование'}</h2></div>
      <p class="scene-voice">${esc(first ? data.arrival : dispatches[state.first].result)}</p>
      <div class="directions">${actions.map(([key, symbol, name, detail]) => item(
        first ? 'depart:'+key : 'go:'+(key === 'witness' ? 'interviews' : key), symbol,
        first ? data.leads[key] : name, first ? dispatches[key].record : detail)).join('')}</div>
      ${data.difficulty==='reader' ? notice('Сверяйте улики с карточками на доске связей. Ищите совпадение по трём признакам: пост, отметка выдачи и участие в споре. Способ преступления подтвердите отдельным наблюдением.') : ''}
      ${dilemma(data,state)}</section>${toolbox(data,state,'desk')}</div>`;
  }
  const left = state.outcome ? `<h2>Расследование завершено</h2><p>Коллегия приняла вашу версию. Материалы и протокол доступны для чтения.</p>${button('go:outcome', 'Открыть заключение')}` :
    `<div class="section-head"><h2>Направления расследования</h2><span>Выберите действие</span></div><div class="directions">
    ${item('go:field', 'search', 'Осмотреть место', 'Изучить помещения и предметы на месте происшествия.')}
    ${item('go:interviews', 'talk', 'Опросить фигурантов', 'Выслушать показания и проверить, кто меняет свою версию.', data.suspects.length + ' чел.')}
    ${item('go:archive', 'archive', 'Запросить документы', 'Поднять журналы, ведомости и протоколы смены.')}</div>
    ${data.difficulty==='reader'?notice('Начните с осмотра. Запишите, через какой пост прошла папка. Затем сравните клеймо и предмет спора с личными карточками фигурантов. Карточки доступны в беседах и на доске связей.'):''}`;
  return `${hero(data,state)}<div class="desk-grid"><section>${left}${dilemma(data,state)}</section>${toolbox(data,state,'desk')}</div>`;
}
function dilemma(data,state) {
  if (!state.found.length || state.outcome) return '';
  const d = data.dilemma;
  return `<section class="dispatch"><small>Входящая телефонограмма</small><h3>${esc(d.title)}</h3>
    ${state.choice===null ? `<p>${esc(d.scene)}</p><div class="pills">${d.choices.map(([label],i)=>button('decide:'+i,esc(label),'btn')).join('')}</div>` : '<p>'+esc(d.choices[state.choice][1])+'</p>'+button('go:evidence','Прочесть приложение','text-btn')}</section>`;
}
function shiftKey(data) {
  const entries = [...(data.difficulty === 'expert' ? data.key : []), ...(data.samples || [])];
  return entries.length ? `<details class="register"><summary>Образцы и обозначения смены</summary><dl class="facts">${entries.map(([code,name])=>cardInfo(esc(code),name)).join('')}</dl></details>` : '';
}
function clueEntry(data, state, c) {
  if (!state.found.includes(c.id)) return state.outcome ? '' : button('find:' + c.id, icon('plus',16) + esc(c.prompt), 'action-line');
  const author = c.source || (c.witness ? (state.interviews[c.witness]?.mode === 'private' ? 'Частная беседа' : personBy(data,c.witness).name) : roomName(data,c.location));
  return `<article class="document"><small>${channels[c.channel]} · ${esc(author)}</small><h3>${esc(c.title)}</h3><p>${esc(c.description)}</p></article>`;
}
function field(data, state, ui) {
  const place = data.locations.find(l => l.id === ui.room) ?? data.locations[0];
  const descriptions = { scene: data.texture, office: 'На столе дежурного лежат описи и сегодняшняя почта. Ключи от шкафов оставлены на гвозде.',
    west: 'Сюда выходят двери служебных помещений. У поста хранится контрольная копия за смену.',
    east: 'Возле прохода стоят ящики с возвращёнными вещами. На стене приколоты бумаги дежурного.' };
  const clues = data.clues.filter(c => c.channel === 'field' && c.location === place.id);
  return `<nav class="pills" aria-label="Помещения">${data.locations.map(l=>`<button type="button" data-action="room:${l.id}" aria-pressed="${l.id===place.id}" class="pill${l.id===place.id?' selected':''}">${esc(l.name)}</button>`).join('')}</nav>
    ${data.edition === 2 ? `<details class="register map-register"><summary>План помещений</summary>${floorPlan(data)}<ol>${data.locations.map(l=>'<li>'+esc(l.name)+'</li>').join('')}</ol><p>Все четыре помещения выходят в общий коридор.</p></details>` : ''}
    <h2>${esc(place.name)}</h2><p class="narration">${descriptions[place.id]}</p>
    ${place.id==='scene' ? `<div class="reply"><small>${esc(data.format)} · папка «${esc(data.folder)}»</small><p>${esc(data.sceneNote)}</p></div>
    <details class="register"><summary>Справка о потерпевшей стороне</summary><p>${esc(data.victim.name)} · ${esc(data.victim.role)}. В характеристике отмечено: ${esc(data.victim.trait)}. ${data.edition===2 ? esc(data.victim.secret) : 'Личный архив содержит '+esc(data.victim.secret)+'.'}</p></details>` : ''}${shiftKey(data)}
    ${clues.length ? clues.map(c=>clueEntry(data,state,c)).join('') : notice('Дежурный сверил опись помещения. Все предметы на своих местах. Осмотр можно продолжить в соседнем помещении.')}`;
}
function archive(data, state) {
  return `<p class="narration">Архивариус кладёт на стол опись смены. «Назовите запись — я принесу подлинник».</p>${shiftKey(data)}
    ${data.clues.filter(c=>c.channel==='archive' && !c.priority && (c.decision===undefined || c.decision===state.choice)).map(c=>clueEntry(data,state,c)).join('')}`;
}
function profile(data, p) {
  return `<dl class="facts">${cardInfo('Пост в ' + clock(data.crime.time-30),roomName(data,p.route))}${cardInfo(data.mark || 'Сменное клеймо', p.access)}${cardInfo('Участие в споре',p.interest)}</dl>`;
}
function reply(question, text) { return `<div class="reply"><small>${esc(question)}</small><p>${esc(text)}</p></div>`; }
function interviews(data, state, ui) {
  if (!ui.who) return `<p class="narration">${esc(data.ambient)} В списке смены ${data.suspects.length} человек. С кем поговорить первым?</p>
    ${data.suspects.map(p=>item('person:'+p.id, 'person',p.name,p.role,state.interviews[p.id]?'Есть протокол':'Личное дело')).join('')}
    ${data.edition === 2 ? '<h2>Независимый очевидец</h2>'+clueEntry(data,state,clueBy(data,'method-witness')) : ''}`;
  const p = personBy(data, ui.who), chat = state.interviews[p.id], topics = chat?.topics ?? [];
  const contact = personBy(data,p.contact);
  const ask = (key, text, answer) => topics.includes(key) ? reply(text,answer) : state.outcome ? '' : button('ask:'+key,icon('talk',16)+text,'action-line');
  const askSecret = p.secret.quote + ' ' + p.secret.check;
  const presented = chat?.presented || [];
  const remaining = state.found.filter(id => !presented.includes(id));
  const exhibits = data.edition === 2 && chat ? `<h3>Предъявить улику</h3>
    ${presented.map(id => { const c = clueBy(data,id); return reply(c.title, testimonyOn(data,p,c)); }).join('')}
    ${remaining.length && !state.outcome ? `<form id="exhibit-form" class="form-stack">${select('exhibit','Материал для беседы',[['','Выберите улику'],...remaining.map(id=>[id,clueBy(data,id).title])])}<button class="btn">Показать собеседнику</button></form>` : ''}` : '';
  const meeting = chat ? `<p class="narration">${chat.mode==='private'?'Собеседник отодвигает бланк протокола и придвигает стул ближе. «Можно своими словами?»':'Собеседник ставит инициалы в бланке. «Раз это под запись, давайте по порядку».'}</p>
    ${ask('alibi','Где вы были перед происшествием?',statement(data,p))}
    ${ask('relationship','Что связывает вас с другими участниками?',`«Для потерпевшей стороны я ${p.relationship}. Со мной работал ещё один человек — ${contact.name}. Нас обоих знают в смене». В личном деле указана цель: ${p.concern}`)}
    ${chat.mode==='private'||topics.includes('relationship')||state.found.includes('private-'+p.id) ? ask('secret','О чём вы предпочли умолчать?',askSecret) : notice('О личном собеседник заговорит после вопроса об отношениях или при предъявлении найденной вещи.')}
    ${topics.includes('alibi') ? ask('check','Сопоставить показание с именной ведомостью',data.edition===2
      ? `За полчаса до происшествия в ведомости действительно указан пост «${roomName(data,p.route)}». На ${clock(data.crime.time)} именных отметок нет. Сравните версию о втором посте с уликами.`
      : p.route===p.claim?'Пост в показании совпадает с личной отметкой смены. Время сверено.':`Расхождение подтверждено. В показании назван другой пост. Именная ведомость в ${clock(data.crime.time-30)}: ${roomName(data,p.route)}. «Да. Мне было страшно назвать проход, через который шла папка».`) : ''}
    ${topics.includes('alibi')?data.clues.filter(c=>c.witness===p.id).map(c=>clueEntry(data,state,c)).join(''):''}` :
    state.outcome ? notice('Показания этого человека не записаны.') : `<h3>Как начать беседу?</h3>
    ${item('meet:private','talk','Поговорить наедине','Собеседник готов сразу обсудить личное. В деле останется анонимная выписка.')}
    ${item('meet:formal','pen','Вести протокол','Подписанные показания войдут в дело. Для личных вопросов понадобится основание.')}`;
  return `${button('go:interviews',icon('back',14)+'Все фигуранты','text-btn')}<h2>${esc(p.name)}</h2><p class="sub">${esc(p.role)} · ${esc(p.trait)}</p>
    <details class="register"><summary>Личная карточка смены</summary>${profile(data,p)}</details>${meeting}${exhibits}`;
}
function timeline(data,state) {
  const events = data.timeline.filter(e => personBy(data,e.person) && (e.time===data.crime.time-120 || e.time===data.crime.time-30 || e.time===data.crime.time+120));
  const times = [data.crime.time-120,data.crime.time-30,data.crime.time,data.crime.time+40,data.crime.time+120];
  if (state.found.includes('method-witness')) {
    times.splice(3,0,data.observer.arrival);
    events.push(data.timeline.find(e=>e.person===data.observer.id && e.time===data.observer.arrival));
  }
  return `<p class="narration">Именные ведомости фиксируют посты до и после происшествия. В середине смены записи сохранились только о событиях.</p>
  ${times.map(time=>`<section class="time-row"><strong>${clock(time)}</strong><div>${time===data.crime.time ? '<h3>Время происшествия</h3><p>'+esc(roomName(data,'scene'))+' · '+esc(data.crime.type)+'</p>' : time===data.crime.time+40 ? '<h3>Книга возврата</h3><p>'+(state.found.includes('return')?esc(clueBy(data,'return').description):'В архиве есть запись за это время.')+'</p>' : events.filter(e=>e.time===time).map(e=>`<p>${esc(e.person==='observer' ? data.observer.source : personBy(data,e.person).name)} · ${esc(roomName(data,e.location))}</p>`).join('') }</div></section>`).join('')}`;
}
function evidence(data,state) {
  return state.found.length ? shiftKey(data)+state.found.map(id=>clueEntry(data,state,clueBy(data,id))).join('') : notice('Папка пока пуста. Осмотрите помещение, запросите документ или запишите показание свидетеля.');
}
function board(data,state,ui) {
  const choices = data.suspects.map(p=>[p.id,p.name]);
  const cards = [ui.compareA, ui.compareB].map((id,i)=>{
    const p = personBy(data,id) ?? data.suspects[i];
    const topics = state.interviews[p.id]?.topics ?? [];
    return `<div class="compare-card">${select('compare'+i,i?'Второй фигурант':'Первый фигурант',choices,p.id)}${profile(data,p)}<p>${topics.includes('alibi')?esc(statement(data,p)):'Показание ещё не получено.'}</p>
    ${topics.includes('check') ? '<strong>'+ (data.edition===2 ? 'Сверена ранняя отметка' : p.claim===p.route?'Отметка подтверждена':'Зафиксировано расхождение')+'</strong>' : ''}${button('person:'+p.id,'Открыть беседу','text-btn')}</div>`;
  }).join('');
  const materials = [['','Выберите материал'],...state.found.map(id=>[id,clueBy(data,id).title])];
  return `<h2>Сравнить показания</h2><div class="compare">${cards}</div><h2>Связи между уликами</h2>
    ${state.links.map(l=>`<p class="notice"><b>${esc(l.label)}</b> · ${esc(clueBy(data,l.a).title)} / ${esc(clueBy(data,l.b).title)}</p>`).join('')}
    ${state.found.length<2 ? notice('Для своей первой связи соберите два материала.') : state.outcome ? '' : `<form id="link-form" class="form-stack">${select('a','Первая улика',materials,ui.linkDraft?.a)}${select('b','Вторая улика',materials,ui.linkDraft?.b)}${select('label','Ваша пометка',[['Связь','Связь'],['Расхождение','Расхождение']],ui.linkDraft?.label)}<button class="btn">Записать связь</button></form>`}`;
}
function report(data,state,ui) {
  if (state.outcome) return outcome(data,state);
  const draft = ui.reportDraft ?? {};
  return `<p class="narration">Подтвердите маршрут, доступ к предмету и мотив тремя приложениями.${data.edition===2?' Отдельно восстановите способ преступления по наблюдению.':''} Коллегия вернёт неполную версию на уточнение.</p>
  ${shiftKey(data)}<details class="register"><summary>Именная ведомость для сверки</summary>${data.suspects.map(p=>`<h3>${esc(p.name)}</h3>${profile(data,p)}`).join('')}</details>
  <form id="report-form" class="form-stack">${select('person','Кто совершил преступление?',[['','Выберите фигуранта'],...data.suspects.map(p=>[p.id,p.name])],draft.person)}
  ${select('motive','Что стало мотивом?',[['','Выберите объяснение'],...data.motives.map(m=>[m,m])],draft.motive)}
  <fieldset><legend>Три приложения к версии</legend>${state.found.length ? state.found.filter(id=>data.edition!==2 || !methodSources.includes(id)).map(id=>`<label class="check"><input type="checkbox" name="proof" value="${id}" ${draft.proof?.includes(id)?'checked':''}> ${esc(clueBy(data,id).title)}</label>`).join(''):notice('Собранные материалы появятся здесь.')}</fieldset>
  ${data.edition === 2 ? `<fieldset class="method-form"><legend>Реконструкция</legend>
    ${select('method','Что произошло на месте?',[['','Выберите способ'],...data.methods.map(m=>[m,m])],draft.method)}
    ${select('methodProof','Какое наблюдение это подтверждает?',[['','Выберите материал'],...methodSources.filter(id=>state.found.includes(id)).map(id=>[id,clueBy(data,id).title])],draft.methodProof)}
    ${methodSources.filter(id=>state.found.includes(id)).map(id=>`<details class="register"><summary>${esc(clueBy(data,id).title)}</summary><p>${esc(clueBy(data,id).description)}</p></details>`).join('') || '<p class="sub">Наблюдение можно получить при осмотре, в архиве или у независимого очевидца.</p>'}</fieldset>` : ''}
  ${select('filing','Как передать дело?', [['','Выберите порядок'],['sealed','Запечатать сведения о свидетелях'],['public','Открыть подписанные показания для пересмотра']],draft.filing)}
  <button class="btn accent">Передать версию коллегии</button></form>`;
}
function outcome(data,state) {
  const p = personBy(data,data.culpritId);
  const signed = Object.values(state.interviews).filter(c=>c.mode==='formal'&&c.topics.includes('alibi')).length;
  return `<span class="closing-stamp">${icon('check',17)} Дело закрыто</span><h2>${esc(p.name)}</h2><p>${esc(data.crime.motive)}</p>
    <div class="document"><small>Реконструкция происшествия</small><h3>${esc(data.title)}</h3>
    <p>В ${clock(data.crime.time-30)} предмет «${esc(data.subject || 'служебная папка')}» пронесли через пост «${esc(roomName(data,p.route))}». По знаку «${esc(p.access)}» установлена группа выдачи. Из людей с таким маршрутом и знаком в споре «${esc(p.interest)}» участвовал только один человек — ${esc(p.name)}.</p>
    <p>В ${clock(data.crime.time)} ${esc(data.crime.method)}. Позднее ${esc(data.crime.after)}.</p></div>
    ${data.edition===2 ? `<div class="reply"><small>Основание реконструкции · ${esc(clueBy(data,state.outcome.methodProof).title)}</small><p>${esc(clueBy(data,state.outcome.methodProof).description)}</p></div>
    <p class="narration">В ${clock(data.crime.time)} фигурант указал пост «${esc(roomName(data,p.alibi))}». Совокупность доказательств помещает его на место происшествия — ${esc(roomName(data,'scene'))}.</p>` : ''}
    <h3>Принятые приложения</h3><ul>${state.outcome.proof.map(id=>`<li>${esc(clueBy(data,id).title)}</li>`).join('')}</ul>
    ${state.first?'<p>'+esc(dispatches[state.first].ending)+'</p>':''}
    ${state.choice!==null?'<h3>'+esc(data.dilemma.title)+'</h3><p>'+esc(data.dilemma.choices[state.choice][2])+'</p>':''}
    <p class="notice">${state.outcome.filing==='sealed'?'Коллегия запечатала имена свидетелей. Публичное заключение содержит только выводы и номера приложений.':`Заключение поступило в открытый архив. Подписанных протоколов для повторной проверки: ${signed}. Частные беседы остались анонимными.`}</p>
    ${button('cabinet',icon('archive',17)+'В картотеку','btn accent')}`;
}

export function page(data,state,ui) {
  if (ui.view==='desk') return desk(data,state);
  const render = { field, interviews, archive, timeline, evidence, board, report, outcome }[ui.view];
  const firstPage = state.first === 'witness' ? 'interviews' : state.first;
  const arrival = ui.view === firstPage && !ui.who && state.moves.length===1
    ? clueEntry(data,state,clueBy(data,'first-'+state.first)) : '';
  return `<div class="inside-heading">${button('go:desk',icon('back',14) + 'Рабочий стол','text-btn')}<span>Дело № ${caseNumber(data.seed)} · ${esc(data.title)}</span></div>
    <h1 class="inside-title" id="case-title" tabindex="-1">${views[ui.view]}</h1><div class="desk-grid interior"><section class="reading">${arrival}${render(data,state,ui)}${['field','archive','interviews'].includes(ui.view)?dilemma(data,state):''}</section>${toolbox(data,state,ui.view)}</div>`;
}

export function cabinet(files, current) {
  return `<form id="new-file" class="form-stack"><h3>Открыть дело</h3>${select('difficulty','Сложность',Object.entries(difficulties).map(([key,d])=>[key,d.name+' · '+d.hint]),current.difficulty)}
    <label class="control"><span>Номер дела <small>· для повтора</small></span><input name="seed" inputmode="numeric" pattern="[0-9]{1,10}" maxlength="10" placeholder="Оставьте пустым для случайного дела"></label>
    <button class="btn accent">${icon('files',18)}Открыть папку</button></form>
    <h3>Ваши дела</h3><div class="case-list">${files.map(file=>item('load:'+file.seed+':'+file.difficulty,'files',file.title,'№ '+caseNumber(file.seed)+' · '+difficulties[file.difficulty].name,file.closed?'Закрыто':'В работе')).join('')}</div>`;
}
