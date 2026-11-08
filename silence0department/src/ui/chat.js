/** Переписка с ассистентом. Ответы строятся только по открытым источникам. */
import { escapeHtml } from '../core/utils.js';
import detective from '../domain/engine.js';
import { investigationHint } from '../domain/guidance.js';

// Формирует представление из актуального состояния; данные пользователя экранируются.
export function renderAssistantChat(_app) {
  const { state } = _app;
  return `<section class="assistant-chat" aria-label="Чат с Кирой">
    <div class="chat-heading"><i class="chat-presence"></i><b>Кира Руднева</b><span>внутренняя линия бюро</span></div>
    <div class="chat-messages" id="chat-messages" role="log" aria-live="polite">${state.chat.map(message => `<article class="chat-bubble ${message.role === 'user' ? 'is-user' : ''}" ${message.hintKey ? `data-guidance-key="${escapeHtml(message.hintKey)}"` : ''}><b>${message.role === 'user' ? 'Вы' : 'Кира'}${message.kind === 'guidance' ? ' · помощь ' + message.level + '/3' : ''}</b><p>${escapeHtml(message.text)}</p>${message.kind === 'guidance' && message.view ? `<button class="button button-ghost button-small" type="button" data-view="${escapeHtml(message.view)}">Перейти к проверке</button>` : ''}<time>${new Date(message.at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</time></article>`).join('')}</div>
    <details class="guidance-picker" ${_app.guidanceOpen ? 'open' : ''}><summary>Помощь с направлением · выберите глубину</summary><p>Можно начать с намёка или сразу узнать способ проверки. Помощь не снижает результат.</p><div class="view-actions">${[[1, 'Направление'], [2, 'Где искать'], [3, 'Как проверить']].map(([level, label]) => `<button class="button button-ghost button-small" type="button" data-hint-level="${level}" ${state.outcome ? 'disabled' : ''}>${level}. ${label}</button>`).join('')}</div></details>
    <div class="chat-prompts">${['Что проверить дальше?', 'Проверим ложную версию', 'Где искать мотив?', 'Мне нужна поддержка'].map(prompt => `<button class="button button-ghost button-small" data-chat-prompt="${escapeHtml(prompt)}" ${state.outcome ? 'disabled' : ''}>${prompt}</button>`).join('')}</div>
    <form id="assistant-form" class="chat-compose"><label class="sr-only" for="assistant-message">Сообщение Кире</label><input id="assistant-message" name="message" maxlength="700" autocomplete="off" placeholder="Имя, улика или вопрос по делу…" value="${escapeHtml(state.chatDraft)}" required ${state.outcome ? 'disabled' : ''}><button class="button button-primary" type="submit" ${state.outcome ? 'disabled' : ''}>Отправить</button></form>
    <p class="fine-print">Кира работает с открытыми источниками этого дела. Переписка и подсказки сохраняются.</p>
  </section>`;
}


// Обрабатывает отдельный шаг этого раздела через общий контекст приложения.
export function sendAssistantMessage(_app, text) {
  const { caseData, state } = _app;
  const { availableEvidence, saveCase, renderCurrentView, renderAnalysis } = _app;
  text = text.trim().slice(0, 700);
  if (!text || state.outcome || detective.checkThreat(caseData, state)) { renderCurrentView(); return; }
  if (text === 'Что проверить дальше?') { state.chatDraft = ''; _app.requestGuidance(1, text); return; }
  state.chat.push({ role: "user", text, at: Date.now() });
  const reply = detective.assistantReply(caseData, state, text, availableEvidence());
  state.chat.push({ role: "assistant", text: reply, at: Date.now() });
  state.chatDraft = "";
  saveCase();
  renderAnalysis();
  const log = document.querySelector("#chat-messages");
  if (log) log.scrollTop = log.scrollHeight;
  document.querySelector("#assistant-message")?.focus();
}

// Повтор той же подсказки возвращает к существующему сообщению и не засоряет переписку.
export function requestGuidance(_app, level, userText = '') {
  const { caseData, state } = _app;
  if (!state || state.outcome || detective.checkThreat(caseData, state)) { _app.saveCase(); _app.renderCurrentView(); return; }
  const hint = investigationHint(caseData, state, level);
  _app.guidanceOpen = true;
  const key = hint.stage + ':' + hint.level;
  if (state.chat.some(message => message.hintKey === key)) {
    _app.toast('Эта подсказка уже есть в переписке.');
    _app.saveCase();
    _app.renderAnalysis();
    document.querySelector('[data-guidance-key="' + key + '"]')?.scrollIntoView({ block: 'center' });
    return;
  }
  if (userText) state.chat.push({ role: 'user', text: userText, at: Date.now() });
  state.chat.push({ role: 'assistant', kind: 'guidance', text: hint.text, hintKey: key, view: hint.view, level: hint.level, at: Date.now() });
  _app.saveCase();
  _app.renderAnalysis();
  const log = document.querySelector('#chat-messages');
  if (log) log.scrollTop = log.scrollHeight;
}
