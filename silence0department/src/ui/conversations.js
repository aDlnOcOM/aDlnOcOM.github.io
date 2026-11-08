/** Проверка конкретных цитат по источнику, память беседы и обратимые ошибки общения. */
import { escapeHtml } from '../core/utils.js';
import detective from '../domain/engine.js';
import { COMPARISON_ANGLES, CONVERSATION_TONES, bluffReply, collectTestimony, comparisonKey, conversationMemory, evaluateComparison, toneReaction } from '../domain/conversations.js';
import { acknowledgedSources, ensureConversationStarted, rememberAcknowledgements } from '../domain/dialogue.js';
import { conversationAffect, repairSpeech } from '../domain/character.js';

// Недавно открытые документы удобнее выбирать; порядок не зависит от их истинности или relevant.
function recentSources(_app) {
  const read = _app.state.readEvidenceIds || [];
  return [..._app.availableEvidence()].sort((a, b) => read.lastIndexOf(b.id) - read.lastIndexOf(a.id));
}

// Для каждого голоса есть понятный ориентир; он описывает разговор, не оценивает виновность.
export function conversationControlsMarkup(_app, person) {
  const { state, caseData } = _app;
  const trust = state.rapport[person.id] || 0;
  const strained = conversationAffect(person, state).guarded;
  const memory = state.conversationMemory?.[person.id] || {};
  const closed = Boolean(state.outcome);
  const factual = ['analytic', 'controller', 'reserved'].includes(person.voiceId || person.personalityId);
  return `<div class="conversation-controls"><span>Контакт: <b>${strained ? 'напряжённый' : trust >= 2 ? 'готов обсуждать личное' : trust < 0 ? 'защищается' : 'осторожный'}</b></span>
    <div class="conversation-tones" role="group" aria-label="Тон беседы">${CONVERSATION_TONES.map(tone => `<button class="button button-ghost button-small ${state.approach === tone.id ? 'is-active' : ''}" type="button" data-approach="${tone.id}" aria-pressed="${state.approach === tone.id}" ${closed ? 'disabled' : ''}>${tone.label}${caseData.profile.timed ? `<small>${tone.seconds} с${tone.noise ? ' · +' + tone.noise + ' заметность' : ''}</small>` : ''}</button>`).join('')}</div>
    <small>${strained ? 'После нажима человеку нужно время. Обсудите другую тему, ответьте на его просьбу или восстановите контакт.' : factual ? 'Задавайте по одному точному вопросу и дайте человеку закончить ответ.' : 'Не торопите собеседника и дайте закончить мысль.'} Нажим может закрыть личные темы.</small>
    ${closed ? '<p class="fine-print">Дело завершено. Разговор и все уточнения доступны для чтения.</p>' : `<details class="conversation-methods"><summary>Другие приёмы разговора</summary><div class="view-actions"><button class="button button-ghost button-small" type="button" data-conversation-action="bluff" ${memory.bluffed ? 'disabled' : ''}>Блеф: заявить о свидетеле</button><button class="button button-ghost button-small" type="button" data-conversation-action="repair" ${memory.repaired || trust >= 0 ? 'disabled' : ''}>Восстановить контакт</button></div><p>Блеф — утверждение без предъявленного источника. Реакция человека сама по себе ничего не доказывает. Восстановить контакт после нажима можно один раз.${caseData.profile.timed ? ' Блеф: 15 с и +4 заметность. Восстановление: 10 с.' : ''}</p></details>`}
    <details><summary>Обсудить материал без сопоставления</summary><form id="present-evidence-form" class="present-evidence"><label for="present-evidence">Предъявить материал</label><select id="present-evidence" name="evidence" required ${closed ? 'disabled' : ''}><option value="">Выберите найденный источник…</option>${recentSources(_app).map(item => `<option value="${item.id}">${escapeHtml(item.code + ' · ' + item.title)}</option>`).join('')}</select><button type="submit" class="button button-ghost button-small" ${closed ? 'disabled' : ''}>Обсудить</button></form></details></div>`;
}

// Цитаты берутся из сохранённого протокола, включая формулировку до уточнения.
export function renderComparisonPanel(_app, person, questions) {
  const { state } = _app;
  const claims = collectTestimony(person, state, questions);
  const draft = state.comparisonDrafts?.[person.id] || {};
  const entries = (state.comparisons || []).filter(item => item.personId === person.id);
  return `<section class="testimony-panel" aria-label="Проверка показаний"><details id="comparison-panel" ${draft.open ? 'open' : ''}><summary><span>Сопоставить ответ с уликой</span><small>Цитата → источник → уточнение</small></summary>
    ${claims.length ? `<form id="comparison-form"><fieldset ${state.outcome ? 'disabled' : ''}><label for="comparison-claim">Какой ответ проверяем</label><select id="comparison-claim" name="claim" required><option value="">Выберите сохранённую реплику…</option>${claims.map(claim => `<option value="${claim.id}">${escapeHtml(claim.question)}</option>`).join('')}</select><blockquote id="comparison-quote">Выберите реплику, чтобы увидеть её дословно.</blockquote>
      <label for="comparison-evidence">С каким источником сопоставим</label><div class="comparison-source-row"><select id="comparison-evidence" name="evidence" required><option value="">Выберите открытый материал…</option>${recentSources(_app).map(item => `<option value="${item.id}">${escapeHtml(item.code + ' · ' + item.title)}</option>`).join('')}</select><button class="button button-ghost button-small" id="comparison-read-source" type="button" disabled>Читать</button></div>
      <label for="comparison-angle">Что именно проверяем</label><select id="comparison-angle" name="angle">${COMPARISON_ANGLES.map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}</select>
      <label for="comparison-note">Ваша формулировка <span>необязательно</span></label><textarea id="comparison-note" name="note" maxlength="240" rows="2" placeholder="Какую часть ответа ставит под вопрос этот источник?"></textarea>
      <button class="button button-primary" id="comparison-submit" type="submit">Попросить объяснить</button><p class="fine-print">Уточнение сохраняется рядом с первым ответом. Оно не заменяет проверку источника. Свободная формулировка — ваша заметка.${_app.caseData.profile.timed ? ' Проверка: 10 с; выбранный нажим добавляет заметность.' : ''}</p></fieldset></form>` : '<p class="fine-print">Сначала задайте вопрос. Затем его точную формулировку можно будет сопоставить с материалом.</p>'}</details>
    ${entries.length ? `<div class="comparison-journal"><h4 id="comparison-feedback" tabindex="-1">Проверки рассказа · ${entries.length}</h4>${entries.slice(-3).reverse().map(item => `<details class="comparison-record" ${item.key === entries.at(-1).key ? 'open' : ''}><summary>${escapeHtml(item.label)}</summary><small class="comparison-caption">Первый ответ</small><blockquote>${escapeHtml(item.quote)}</blockquote><button class="comparison-source-link" type="button" data-evidence-id="${item.evidenceId}">${escapeHtml(item.evidenceCode + ' · ' + item.evidenceTitle)}</button><div class="comparison-reply"><small>Уточнение собеседника</small><p>${escapeHtml(item.reply)}</p></div><p>${escapeHtml(item.explanation)}</p></details>`).join('')}${entries.length > 3 ? '<p class="fine-print">Все предыдущие уточнения сохранены в разговоре выше.</p>' : ''}</div>` : ''}</section>`;
}

// Поля переживают смену тона, переход к документу и перезагрузку страницы.
export function setupComparisonPanel(_app, person, questions) {
  const data = _app.caseData;
  const details = document.querySelector('#comparison-panel');
  details?.addEventListener('toggle', () => {
    if (!details.isConnected || _app.caseData !== data || _app.state.activeSuspect !== person.id) return;
    _app.state.comparisonDrafts ||= {};
    _app.state.comparisonDrafts[person.id] = { ..._app.state.comparisonDrafts[person.id], open: details.open };
    _app.saveCase();
  });
  const form = document.querySelector('#comparison-form');
  if (!form) return;
  const draft = _app.state.comparisonDrafts?.[person.id] || {};
  for (const key of ['claim', 'evidence', 'angle', 'note']) if (draft[key] !== undefined) form.elements[key].value = draft[key];
  const claims = collectTestimony(person, _app.state, questions);
  const update = () => {
    document.querySelector('#comparison-quote').textContent = claims.find(claim => claim.id === form.elements.claim.value)?.quote || 'Выберите реплику, чтобы увидеть её дословно.';
    const button = document.querySelector('#comparison-read-source');
    button.disabled = !form.elements.evidence.value;
    if (form.elements.evidence.value) button.dataset.evidenceId = form.elements.evidence.value;
    else delete button.dataset.evidenceId;
    const key = comparisonKey(person.id, form.elements.claim.value, form.elements.evidence.value, form.elements.angle.value);
    const duplicate = (_app.state.comparisons || []).some(item => item.key === key);
    document.querySelector('#comparison-submit').disabled = Boolean(_app.state.outcome) || duplicate;
    document.querySelector('#comparison-submit').textContent = duplicate ? 'Уточнение уже записано' : 'Попросить объяснить';
  };
  form.addEventListener('input', update);
  form.addEventListener('change', update);
  update();
}

// Цена действия списывается до ответа; просроченная охота не порождает реплику после гибели.
export function compareTestimony(_app, claimId, evidenceId, angle, note = '') {
  const { state, caseData } = _app;
  if (state.outcome || detective.checkThreat(caseData, state)) { _app.saveCase(); _app.renderCurrentView(); return; }
  const person = _app.getSuspect(state.activeSuspect);
  const claim = person && collectTestimony(person, state, _app.interviewQuestions(person)).find(item => item.id === claimId);
  const evidence = _app.getEvidence(evidenceId);
  if (!claim || !evidence || !_app.isEvidenceUnlocked(evidence) || !COMPARISON_ANGLES.some(([id]) => id === angle)) return;
  const key = comparisonKey(person.id, claim.id, evidence.id, angle);
  state.comparisons ||= [];
  if (state.comparisons.some(item => item.key === key)) { _app.toast('Этот ответ и источник уже сопоставлены. Уточнение сохранено в разговоре.'); return; }
  const reaction = toneReaction(person, state.approach);
  detective.spend(caseData, state, 10, reaction.noise);
  if (state.outcome) { _app.saveCase(); _app.renderCurrentView(); return; }
  const result = evaluateComparison(person, claim, evidence, angle, {
    known: acknowledgedSources(state, person.id), affect: conversationAffect(person, state), hadAlibi: (state.askedQuestions[person.id] || []).includes('where'),
  });
  const memory = conversationMemory(state, person.id);
  const credit = result.status === 'clarified' && !memory.creditedSources.includes(evidence.id) ? 1 : 0;
  if (credit) memory.creditedSources.push(evidence.id);
  state.rapport[person.id] = Math.max(-3, Math.min(3, (state.rapport[person.id] || 0) + Math.min(0, reaction.delta) + credit));
  state.presented[person.id] ||= [];
  if (!state.presented[person.id].includes(evidence.id)) state.presented[person.id].push(evidence.id);
  rememberAcknowledgements(state, person.id, result.acknowledges);
  note = String(note).trim().slice(0, 240);
  state.comparisons.push({ ...result, key, personId: person.id, claimId: claim.id, quote: claim.quote,
    evidenceId: evidence.id, evidenceCode: evidence.code, evidenceTitle: evidence.title, angle, note, at: Date.now() });
  ensureConversationStarted(state, person).push(
    { speaker: 'Детектив', text: 'Сопоставим ваш ответ с материалом «' + evidence.title + '». ' + (note || 'Объясните, что эта запись меняет в вашем рассказе.') },
    { speaker: 'Наблюдение', kind: 'observation', text: person.firstName + ' перечитывает документ. Ответ звучит после паузы.' },
    { speaker: person.name, kind: 'clarification', text: result.reply, evidenceId: evidence.id, approach: state.approach },
  );
  state.comparisonDrafts ||= {};
  state.comparisonDrafts[person.id] = { claim: claim.id, evidence: evidence.id, angle, note: result.status === 'clarified' ? '' : note, open: result.status !== 'clarified' };
  _app.saveCase();
  _app.renderInterviews();
  _app.updateChrome();
  document.querySelector('#comparison-feedback')?.scrollIntoView({ block: 'nearest' });
  document.querySelector('#comparison-feedback')?.focus({ preventScroll: true });
}

// Каждый рискованный приём ограничен одной попыткой; повтор не увеличивает доверие или расход времени.
export function conversationAction(_app, action) {
  const { state, caseData } = _app;
  const person = _app.getSuspect(state.activeSuspect);
  if (!person || !['bluff', 'repair'].includes(action) || state.outcome || detective.checkThreat(caseData, state)) { _app.saveCase(); _app.renderCurrentView(); return; }
  const memory = conversationMemory(state, person.id);
  const used = action === 'bluff' ? memory.bluffed : memory.repaired;
  if (used || (action === 'repair' && (state.rapport[person.id] || 0) >= 0)) { _app.toast('Этот приём сейчас не нужен или уже использован.'); return; }
  detective.spend(caseData, state, action === 'bluff' ? 15 : 10, action === 'bluff' ? 4 : 0);
  if (state.outcome) { _app.saveCase(); _app.renderCurrentView(); return; }
  ensureConversationStarted(state, person);
  if (action === 'bluff') {
    memory.bluffed = true;
    state.rapport[person.id] = Math.max(-3, (state.rapport[person.id] || 0) - 1);
    state.transcripts[person.id].push(
      { speaker: 'Детектив', kind: 'bluff', text: 'Блеф · утверждение без предъявленного источника: «У меня есть свидетель вашего визита. Что вы скажете?»' },
      { speaker: person.name, kind: 'clarification', action: 'bluff', text: bluffReply(person, state) },
    );
  } else {
    memory.repaired = true;
    state.rapport[person.id] = 1;
    state.transcripts[person.id].push(
      { speaker: 'Детектив', text: 'Я слишком на вас давлю. Давайте начнём спокойнее. Что вам нужно, чтобы продолжить?' },
      { speaker: person.name, kind: 'clarification', action: 'repair', text: repairSpeech(person, state) },
    );
  }
  _app.saveCase();
  _app.renderInterviews();
  _app.updateChrome();
}
